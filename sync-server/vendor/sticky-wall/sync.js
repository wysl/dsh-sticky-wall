// 多机同步模块（方案 1：独立轻量同步端口 + Bearer Token + Server 权威主从 + SSE 实时推送）。
//
// 零第三方依赖，仅使用 Node 20 内置 http / crypto / os / fs 与原生 fetch：
// - standalone（默认）：不监听端口、不发起外连，零开销；
// - server：起独立 HTTP 同步服务，仅暴露 /sync/ping、/sync/state、/sync/events、/sync/op，
//   严格隔离本机文件/打开程序/配置接口；强制 Bearer Token + 恒定时间比对 + IP 失败限流；
// - client：本地镜像缓存在 sync-cache.json（不覆盖本机 tasks.json），通过 SSE 实时跟进，
//   所有写操作透传到 Server 串行落盘，天然零冲突；断网时自动降级展示本地缓存并指数退避重连。

import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { createServer, request as httpRequest } from 'node:http'
import { request as httpsRequest } from 'node:https'
import { networkInterfaces } from 'node:os'
import { dirname } from 'node:path'

export const SYNC_ROLES = ['standalone', 'server', 'client']

export const SYNC_DEFAULT_PORT = 17895

export const SYNC_DEFAULT = Object.freeze({
  role: 'standalone',
  host: '0.0.0.0',
  port: SYNC_DEFAULT_PORT,
  token: '',
  serverUrl: '',
  readOnly: false,
  allowClientAutoRun: false,
})

const MAX_SYNC_BODY_BYTES = 1024 * 1024 // 1 MiB（兼容 merge 导入）
const AUTH_WINDOW_MS = 60_000
const AUTH_MAX_FAILS = 10

/** 严控白名单：同步端口只允许便签数据操作，绝不暴露 /open、/file、/pick-file、/config 等本机敏感能力。 */
export const ALLOWED_SYNC_OPS = new Set([
  'create',
  'update',
  'arrange',
  'remove',
  'split',
  'restore',
  'emptyTrash',
  'bulkUpdate',
  'arrangeGrid',
  'archive',
  'unarchive',
  'duplicate',
  'postpone',
  'triggerRecurrence',
  'importWall',
  'updateLabelDefs',
])

function syncError(message, status = 400, code = 'SYNC_ERROR') {
  const err = new Error(message)
  err.status = status
  err.code = code
  err.expose = true
  return err
}

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
}

export function generateSyncToken() {
  return `dsw_sync_${randomBytes(24).toString('hex')}`
}

export function validateServerUrl(raw) {
  if (typeof raw !== 'string') throw syncError('serverUrl must be a string', 400, 'SYNC_URL_INVALID')
  let trimmed = raw.trim().replace(/\/+$/, '')
  if (!trimmed) return ''
  // 允许用户直接填 IP/域名（如 192.168.1.10 或 http://192.168.1.10），自动补 http:// 与默认端口 17895
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed)) {
    trimmed = `http://${trimmed}`
  }
  let parsed
  try {
    parsed = new URL(trimmed)
  } catch {
    throw syncError('serverUrl is not a valid URL', 400, 'SYNC_URL_INVALID')
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw syncError('serverUrl must use http:// or https://', 400, 'SYNC_URL_INVALID')
  }
  if (!parsed.hostname) {
    throw syncError('serverUrl is missing a hostname', 400, 'SYNC_URL_INVALID')
  }
  if (parsed.protocol === 'http:' && !parsed.port) {
    parsed.port = String(SYNC_DEFAULT_PORT)
  }
  return parsed.toString().replace(/\/+$/, '')
}

export function normalizeSyncConfig(raw, prev = SYNC_DEFAULT, strict = false) {
  const base = isPlainObject(prev) ? { ...SYNC_DEFAULT, ...prev } : { ...SYNC_DEFAULT }
  const src = isPlainObject(raw) ? raw : {}

  let role = src.role !== undefined ? src.role : base.role
  if (typeof role !== 'string' || !SYNC_ROLES.includes(role)) {
    if (strict) throw syncError(`sync.role must be one of ${SYNC_ROLES.join(', ')}`, 400, 'CONFIG_INVALID')
    role = SYNC_DEFAULT.role
  }

  let host = src.host !== undefined ? String(src.host).trim() : base.host
  if (!host) host = SYNC_DEFAULT.host
  if (host.length > 120) {
    if (strict) throw syncError('sync.host is too long', 400, 'CONFIG_INVALID')
    host = SYNC_DEFAULT.host
  }

  let port = src.port !== undefined ? Number(src.port) : Number(base.port)
  // 允许 port === 0 供自动化测试分配随机端口；常规范围 1024..65535
  if (!Number.isInteger(port) || (port !== 0 && (port < 1024 || port > 65535))) {
    if (strict) throw syncError('sync.port must be an integer between 1024 and 65535', 400, 'CONFIG_INVALID')
    port = SYNC_DEFAULT.port
  }

  let token = src.token !== undefined ? String(src.token).trim() : String(base.token || '').trim()
  if (token.length > 200) {
    if (strict) throw syncError('sync.token is too long', 400, 'CONFIG_INVALID')
    token = token.slice(0, 200)
  }
  if (role === 'server' && !token) {
    token = generateSyncToken()
  }

  let serverUrl = base.serverUrl || ''
  if (src.serverUrl !== undefined) {
    try {
      serverUrl = validateServerUrl(String(src.serverUrl))
    } catch (err) {
      if (strict) throw err
      serverUrl = ''
    }
  }

  if (strict && role === 'client') {
    if (!serverUrl) throw syncError('serverUrl is required in client mode', 400, 'SYNC_URL_INVALID')
    if (!token) throw syncError('token is required in client mode', 400, 'SYNC_TOKEN_REQUIRED')
  }

  const readOnly = src.readOnly !== undefined ? src.readOnly === true : base.readOnly === true
  const allowClientAutoRun = src.allowClientAutoRun !== undefined ? src.allowClientAutoRun === true : base.allowClientAutoRun === true

  return { role, host, port, token, serverUrl, readOnly, allowClientAutoRun }
}

/** 列出本机可被局域网访问的候选同步地址，方便在 Server 设置页一键复制。 */
export function listLanUrls(port, bindHost = '0.0.0.0') {
  if (!port) return []
  const urls = []
  if (bindHost && bindHost !== '0.0.0.0' && bindHost !== '::') {
    urls.push(`http://${bindHost}:${port}`)
    return urls
  }
  try {
    const nets = networkInterfaces()
    for (const addrs of Object.values(nets)) {
      if (!Array.isArray(addrs)) continue
      for (const addr of addrs) {
        if (!addr || addr.internal) continue
        if (addr.family === 'IPv4' || addr.family === 4) {
          urls.push(`http://${addr.address}:${port}`)
        }
      }
    }
  } catch { /* ignore */ }
  if (urls.length === 0) urls.push(`http://127.0.0.1:${port}`)
  return urls
}

function tokenEquals(provided, expected) {
  if (typeof provided !== 'string' || typeof expected !== 'string' || !provided || !expected) return false
  const a = createHash('sha256').update(provided).digest()
  const b = createHash('sha256').update(expected).digest()
  return timingSafeEqual(a, b)
}

function writeJsonAtomic(filePath, data) {
  mkdirSync(dirname(filePath), { recursive: true })
  const tmp = `${filePath}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`
  writeFileSync(tmp, `${JSON.stringify(data, null, 2)}\n`, 'utf8')
  renameSync(tmp, filePath)
}

function sendJson(res, status, payload) {
  if (res.headersSent || res.writableEnded || res.destroyed) return
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  })
  res.end(JSON.stringify(payload))
}

async function readBodyJson(req) {
  const ct = String(req.headers?.['content-type'] || '').toLowerCase().split(';')[0].trim()
  if (ct !== 'application/json') {
    throw syncError('Content-Type must be application/json', 415, 'UNSUPPORTED_MEDIA_TYPE')
  }
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_SYNC_BODY_BYTES) throw syncError('Request body too large', 413, 'PAYLOAD_TOO_LARGE')
    chunks.push(chunk)
  }
  const text = Buffer.concat(chunks).toString('utf8').trim()
  if (!text) return {}
  let parsed
  try {
    parsed = JSON.parse(text)
  } catch {
    throw syncError('Invalid JSON body', 400, 'INVALID_JSON')
  }
  if (!isPlainObject(parsed)) throw syncError('Request body must be a JSON object', 400, 'INVALID_JSON')
  return parsed
}

/** 独立测试与远端 Server 的连通性与鉴权（供设置在保存前验证，经 Host 发出无浏览器 CORS 限制）。 */
export async function testSyncConnection({ serverUrl, token }) {
  const cleanUrl = validateServerUrl(serverUrl)
  if (!cleanUrl) throw syncError('serverUrl is required', 400, 'SYNC_URL_INVALID')
  const cleanToken = typeof token === 'string' ? token.trim() : ''
  if (!cleanToken) throw syncError('token is required', 400, 'SYNC_TOKEN_REQUIRED')

  const started = Date.now()
  const ac = new AbortController()
  const timer = setTimeout(() => ac.abort(), 5000)
  try {
    const res = await fetch(`${cleanUrl}/sync/ping`, {
      method: 'GET',
      headers: {
        authorization: `Bearer ${cleanToken}`,
        accept: 'application/json',
      },
      signal: ac.signal,
    })
    const text = await res.text()
    let body = null
    try { body = JSON.parse(text) } catch { /* ignore */ }
    if (res.status === 401 || res.status === 403) {
      throw syncError('Invalid sync token (authentication failed)', 401, 'SYNC_AUTH_FAILED')
    }
    if (res.status === 429) {
      throw syncError('Too many failed attempts; retry in 1 minute', 429, 'SYNC_RATE_LIMITED')
    }
    if (!res.ok || !body || body.ok !== true) {
      throw syncError((body && body.error) || `Server responded HTTP ${res.status}`, res.status || 502, 'SYNC_ERROR')
    }
    return {
      ok: true,
      latencyMs: Date.now() - started,
      ...(body.data || {}),
    }
  } catch (err) {
    if (err && err.expose === true) throw err
    if (err && err.name === 'AbortError') {
      throw syncError('Connection timed out (5s)', 504, 'SYNC_UNREACHABLE')
    }
    throw syncError(`Cannot reach sync server: ${String((err && err.message) || err)}`, 502, 'SYNC_UNREACHABLE')
  } finally {
    clearTimeout(timer)
  }
}

/**
 * 服务端同步监听（仅在 role === 'server' 时启动）。
 */
export function createSyncServer({ getConfig, getSnapshotData, executeOp, getRev, subscribe, version, log }) {
  let server = null
  let activeHost = null
  let activePort = null
  let lastError = null
  const sseClients = new Set()
  const failedAuthByIp = new Map()

  function closeAllClients() {
    for (const close of [...sseClients]) {
      try { close(true) } catch { /* ignore */ }
    }
    sseClients.clear()
  }

  function isRateLimited(ip) {
    const now = Date.now()
    const list = (failedAuthByIp.get(ip) || []).filter((ts) => now - ts < AUTH_WINDOW_MS)
    if (list.length === 0) failedAuthByIp.delete(ip)
    else failedAuthByIp.set(ip, list)
    return list.length >= AUTH_MAX_FAILS
  }

  function recordAuthFail(ip) {
    const now = Date.now()
    const list = (failedAuthByIp.get(ip) || []).filter((ts) => now - ts < AUTH_WINDOW_MS)
    list.push(now)
    failedAuthByIp.set(ip, list)
  }

  function checkAuth(req, res) {
    const ip = String(req.socket?.remoteAddress || 'unknown')
    if (isRateLimited(ip)) {
      sendJson(res, 429, { ok: false, error: 'Too many authentication failures', code: 'SYNC_RATE_LIMITED' })
      return false
    }
    const auth = String(req.headers?.authorization || '')
    const expected = (getConfig() || {}).token || ''
    const match = /^Bearer\s+(.+)$/i.exec(auth)
    if (!match || !tokenEquals(match[1].trim(), expected)) {
      recordAuthFail(ip)
      sendJson(res, 401, { ok: false, error: 'Unauthorized: invalid sync token', code: 'SYNC_AUTH_FAILED' })
      return false
    }
    return true
  }

  async function handleRequest(req, res) {
    const method = String(req.method || 'GET').toUpperCase()
    const url = new URL(`http://local${req.url || '/'}`)
    const path = url.pathname

    if (!checkAuth(req, res)) return

    if (path === '/sync/ping') {
      if (method !== 'GET') { sendJson(res, 405, { ok: false, error: 'Method not allowed' }); return }
      const snap = getSnapshotData()
      sendJson(res, 200, {
        ok: true,
        data: {
          role: 'server',
          version,
          rev: getRev(),
          taskCount: Array.isArray(snap.tasks) ? snap.tasks.length : 0,
        },
      })
      return
    }

    if (path === '/sync/state') {
      if (method !== 'GET') { sendJson(res, 405, { ok: false, error: 'Method not allowed' }); return }
      const snap = getSnapshotData()
      sendJson(res, 200, {
        ok: true,
        data: {
          tasks: snap.tasks,
          trash: snap.trash,
          labelDefs: snap.labelDefs,
          workspaces: Array.isArray(snap.workspaces) ? snap.workspaces : [],
          rev: getRev(),
          serverTime: new Date().toISOString(),
        },
      })
      return
    }

    if (path === '/sync/events') {
      if (method !== 'GET') { sendJson(res, 405, { ok: false, error: 'Method not allowed' }); return }
      if (typeof req.setTimeout === 'function') req.setTimeout(0)
      if (typeof res.setTimeout === 'function') res.setTimeout(0)
      if (req.socket) {
        if (typeof req.socket.setTimeout === 'function') req.socket.setTimeout(0)
        if (typeof req.socket.setKeepAlive === 'function') req.socket.setKeepAlive(true, 15_000)
        if (typeof req.socket.setNoDelay === 'function') req.socket.setNoDelay(true)
      }
      res.writeHead(200, {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-cache, no-transform',
        connection: 'keep-alive',
        'x-accel-buffering': 'no',
      })
      if (typeof res.flushHeaders === 'function') res.flushHeaders()
      let closed = false
      const writeFrame = (chunk) => {
        if (closed || res.writableEnded || res.destroyed) return
        try { res.write(chunk) } catch { cleanup(false) }
      }
      const unsub = subscribe((event) => {
        writeFrame(`event: change\ndata: ${JSON.stringify(event)}\n\n`)
      })
      const ping = setInterval(() => writeFrame(': ping\n\n'), 25_000)
      if (typeof ping.unref === 'function') ping.unref()
      const cleanup = (endRes = false) => {
        if (closed) return
        closed = true
        clearInterval(ping)
        try { unsub() } catch { /* ignore */ }
        sseClients.delete(cleanup)
        if (endRes && !res.writableEnded && !res.destroyed) {
          try { res.end() } catch { /* ignore */ }
        }
      }
      sseClients.add(cleanup)
      res.on('close', () => cleanup(false))
      res.on('error', () => cleanup(false))
      writeFrame(`event: ready\ndata: ${JSON.stringify({ rev: getRev() })}\n\n`)
      return
    }

    if (path === '/sync/op') {
      if (method !== 'POST') { sendJson(res, 405, { ok: false, error: 'Method not allowed' }); return }
      try {
        const body = await readBodyJson(req)
        const op = typeof body.op === 'string' ? body.op.trim() : ''
        if (!ALLOWED_SYNC_OPS.has(op)) {
          throw syncError(`Operation "${op}" is not allowed over sync`, 403, 'SYNC_OP_FORBIDDEN')
        }
        const result = await executeOp(op, body.payload)
        sendJson(res, 200, { ok: true, data: { result, rev: getRev() } })
      } catch (err) {
        const status = typeof err?.status === 'number' ? err.status : (err?.expose === true ? 400 : 500)
        sendJson(res, status, {
          ok: false,
          error: String((err && err.message) || err),
          ...(typeof err?.code === 'string' ? { code: err.code } : {}),
        })
      }
      return
    }

    sendJson(res, 404, { ok: false, error: 'Not found' })
  }

  function stop() {
    closeAllClients()
    if (!server) {
      activeHost = null
      activePort = null
      return Promise.resolve()
    }
    const current = server
    server = null
    activeHost = null
    activePort = null
    return new Promise((resolve) => {
      try {
        current.close(() => resolve())
      } catch {
        resolve()
      }
    })
  }

  function start(cfg) {
    return stop().then(() => new Promise((resolve) => {
      lastError = null
      const srv = createServer((req, res) => {
        void handleRequest(req, res)
      })
      // 禁用 Node 默认 5 分钟 requestTimeout，防止长连接 SSE 被定时断开
      srv.requestTimeout = 0
      srv.headersTimeout = 60_000
      srv.on('error', (err) => {
        lastError = String((err && err.message) || err)
        if (log) log(`sync server error: ${lastError}`)
        if (server === srv) {
          server = null
          activeHost = null
          activePort = null
        }
        resolve({ ok: false, error: lastError })
      })
      srv.listen(cfg.port, cfg.host, () => {
        server = srv
        const addr = srv.address()
        activeHost = cfg.host
        activePort = (addr && typeof addr === 'object') ? addr.port : cfg.port
        lastError = null
        if (log) log(`sync server listening on ${activeHost}:${activePort}`)
        resolve({ ok: true, host: activeHost, port: activePort })
      })
    }))
  }

  function status() {
    const listening = Boolean(server && activePort !== null)
    return {
      listening,
      host: activeHost || (getConfig() || {}).host || SYNC_DEFAULT.host,
      port: activePort ?? (getConfig() || {}).port ?? SYNC_DEFAULT.port,
      clients: sseClients.size,
      localUrls: listening ? listLanUrls(activePort, activeHost) : [],
      error: lastError,
    }
  }

  return { start, stop, status }
}

/**
 * 客户端同步器（仅在 role === 'client' 时运行）：
 * 本地镜像落在 sync-cache.json（不碰用户原本的 tasks.json），SSE 实时同步，写操作透传 Server。
 */
export function createSyncClient({ getConfig, cacheFile, onMirrorUpdate, log }) {
  let mirror = { tasks: [], trash: [], labelDefs: {}, workspaces: [], rev: 0, lastSyncAt: null }
  let active = false
  let connected = false
  let streamLive = false
  let lastError = null
  let lastDataAt = 0
  let activeServerUrl = ''
  let activeToken = ''
  let streamReq = null
  let reconnectTimer = null
  let watchdogTimer = null
  let retryDelayMs = 1000
  let pulling = null
  let pullQueued = false

  function loadCache() {
    if (!existsSync(cacheFile)) return
    try {
      const parsed = JSON.parse(readFileSync(cacheFile, 'utf8'))
      if (isPlainObject(parsed)) {
        mirror = {
          tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
          trash: Array.isArray(parsed.trash) ? parsed.trash : [],
          labelDefs: isPlainObject(parsed.labelDefs) ? parsed.labelDefs : {},
          workspaces: Array.isArray(parsed.workspaces) ? parsed.workspaces : [],
          rev: Number.isFinite(parsed.rev) ? parsed.rev : 0,
          lastSyncAt: typeof parsed.lastSyncAt === 'string' ? parsed.lastSyncAt : null,
        }
      }
    } catch { /* 损坏缓存忽略，拉取 Server 后覆盖 */ }
  }

  function persistCache() {
    try {
      writeJsonAtomic(cacheFile, mirror)
    } catch { /* 写缓存失败不阻塞运行 */ }
  }

  async function pull(reason = 'sync') {
    if (pulling) {
      pullQueued = true
      return pulling
    }
    pulling = (async () => {
      const cfg = getConfig() || {}
      if (!cfg.serverUrl || !cfg.token) {
        lastError = 'Sync serverUrl or token is missing'
        connected = false
        return { ok: false, error: lastError }
      }
      const ac = new AbortController()
      const timer = setTimeout(() => ac.abort(), 8000)
      try {
        const res = await fetch(`${cfg.serverUrl}/sync/state`, {
          method: 'GET',
          headers: {
            authorization: `Bearer ${cfg.token}`,
            accept: 'application/json',
          },
          signal: ac.signal,
        })
        const text = await res.text()
        if (!active) return { ok: false, error: 'Sync client stopped' }
        let body = null
        try { body = JSON.parse(text) } catch { /* ignore */ }
        if (res.status === 401 || res.status === 403) {
          lastError = 'Authentication failed: invalid sync token'
          connected = false
          return { ok: false, error: lastError, code: 'SYNC_AUTH_FAILED' }
        }
        if (!res.ok || !body || body.ok !== true || !isPlainObject(body.data)) {
          lastError = (body && body.error) || `HTTP ${res.status}`
          if (!streamLive) connected = false
          return { ok: false, error: lastError }
        }
        mirror = {
          tasks: Array.isArray(body.data.tasks) ? body.data.tasks : [],
          trash: Array.isArray(body.data.trash) ? body.data.trash : [],
          labelDefs: isPlainObject(body.data.labelDefs) ? body.data.labelDefs : {},
          workspaces: Array.isArray(body.data.workspaces) ? body.data.workspaces : [],
          rev: Number.isFinite(body.data.rev) ? body.data.rev : mirror.rev + 1,
          lastSyncAt: new Date().toISOString(),
        }
        connected = true
        lastError = null
        retryDelayMs = 1000
        persistCache()
        if (onMirrorUpdate) onMirrorUpdate(reason)
        if (active && !streamLive && !streamReq) {
          if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null }
          void connectStream()
        }
        return { ok: true, rev: mirror.rev, taskCount: mirror.tasks.length }
      } catch (err) {
        if (!active) return { ok: false, error: 'Sync client stopped' }
        lastError = err && err.name === 'AbortError'
          ? 'Sync server timed out'
          : String((err && err.message) || err)
        if (!streamLive) connected = false
        return { ok: false, error: lastError }
      } finally {
        clearTimeout(timer)
        pulling = null
        if (pullQueued && active) {
          pullQueued = false
          void pull('sync')
        }
      }
    })()
    return pulling
  }

  function scheduleReconnect() {
    if (!active) return
    if (reconnectTimer) clearTimeout(reconnectTimer)
    const wait = retryDelayMs
    retryDelayMs = Math.min(15_000, Math.round(retryDelayMs * 1.8))
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null
      if (active) void connectStream()
    }, wait)
    if (typeof reconnectTimer.unref === 'function') reconnectTimer.unref()
  }

  function connectStream() {
    if (!active) return
    const cfg = getConfig() || {}
    if (!cfg.serverUrl || !cfg.token) {
      connected = false
      streamLive = false
      lastError = 'Sync serverUrl or token is missing'
      return
    }
    if (streamReq) {
      try { streamReq.destroy() } catch { /* ignore */ }
      streamReq = null
    }
    streamLive = false
    let parsedUrl
    try {
      parsedUrl = new URL(`${cfg.serverUrl}/sync/events`)
    } catch {
      connected = false
      lastError = 'Invalid sync serverUrl'
      return
    }
    const requester = parsedUrl.protocol === 'https:' ? httpsRequest : httpRequest
    let settled = false
    const onDisconnect = (errMsg = null) => {
      if (settled) return
      settled = true
      if (streamReq !== req) return
      streamReq = null
      streamLive = false
      if (!active) return
      connected = false
      if (errMsg) {
        lastError = errMsg
        if (log) log(`sync client SSE error: ${lastError}`)
      }
      if (onMirrorUpdate) onMirrorUpdate('sync-status')
      scheduleReconnect()
    }
    const req = requester(parsedUrl, {
      method: 'GET',
      headers: {
        authorization: `Bearer ${cfg.token}`,
        accept: 'text/event-stream',
        'cache-control': 'no-cache',
        connection: 'keep-alive',
      },
    }, (res) => {
      if (!active || streamReq !== req) {
        try { res.destroy() } catch { /* ignore */ }
        return
      }
      const statusCode = res.statusCode || 0
      if (statusCode === 401 || statusCode === 403) {
        try { res.resume() } catch { /* ignore */ }
        onDisconnect('Authentication failed: invalid sync token')
        return
      }
      if (statusCode < 200 || statusCode >= 300) {
        try { res.resume() } catch { /* ignore */ }
        onDisconnect(`SSE HTTP ${statusCode}`)
        return
      }
      streamLive = true
      connected = true
      lastError = null
      lastDataAt = Date.now()
      retryDelayMs = 1000
      if (typeof res.setTimeout === 'function') res.setTimeout(0)
      if (res.socket) {
        if (typeof res.socket.setTimeout === 'function') res.socket.setTimeout(0)
        if (typeof res.socket.setKeepAlive === 'function') res.socket.setKeepAlive(true, 15_000)
      }
      // 连上 SSE 后立刻拉一次全量快照，补齐断线期间可能错过的变更
      void pull('sync')

      res.setEncoding('utf8')
      let buffer = ''
      let eventName = ''
      let dataLines = []
      res.on('data', (chunk) => {
        if (!active || streamReq !== req) return
        lastDataAt = Date.now()
        if (!connected) {
          connected = true
          lastError = null
          if (onMirrorUpdate) onMirrorUpdate('sync-status')
        }
        buffer += chunk
        const lines = buffer.split(/\r?\n/)
        buffer = lines.pop() || ''
        for (const line of lines) {
          if (line === '') {
            if (eventName === 'change' && dataLines.length > 0) {
              try {
                const ev = JSON.parse(dataLines.join('\n'))
                if (!ev || ev.rev !== mirror.rev) void pull('sync')
              } catch {
                void pull('sync')
              }
            }
            eventName = ''
            dataLines = []
          } else if (line.startsWith(':')) {
            // heartbeat
          } else if (line.startsWith('event:')) {
            eventName = line.slice(6).trim()
          } else if (line.startsWith('data:')) {
            dataLines.push(line.slice(5).trim())
          }
        }
      })
      res.on('end', () => onDisconnect(null))
      res.on('close', () => onDisconnect(null))
      res.on('error', (err) => onDisconnect(String((err && err.message) || err)))
    })
    streamReq = req
    if (typeof req.setTimeout === 'function') req.setTimeout(0)
    req.on('socket', (socket) => {
      if (typeof socket.setTimeout === 'function') socket.setTimeout(0)
      if (typeof socket.setKeepAlive === 'function') socket.setKeepAlive(true, 15_000)
    })
    req.on('error', (err) => onDisconnect(String((err && err.message) || err)))
    req.end()
  }

  async function forwardOp(op, payload) {
    const cfg = getConfig() || {}
    if (cfg.readOnly === true) {
      throw syncError('This client is in read-only sync mode', 403, 'SYNC_READ_ONLY')
    }
    if (!cfg.serverUrl || !cfg.token) {
      throw syncError('Sync server is not configured', 503, 'SYNC_OFFLINE')
    }
    const ac = new AbortController()
    const timer = setTimeout(() => ac.abort(), 10_000)
    try {
      const res = await fetch(`${cfg.serverUrl}/sync/op`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${cfg.token}`,
          'content-type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify({ op, payload }),
        signal: ac.signal,
      })
      const text = await res.text()
      let body = null
      try { body = JSON.parse(text) } catch { /* ignore */ }
      if (res.status === 401 || res.status === 403) {
        const code = (body && body.code) || 'SYNC_AUTH_FAILED'
        throw syncError((body && body.error) || 'Sync authentication failed', res.status, code)
      }
      if (!res.ok || !body || body.ok !== true) {
        throw syncError((body && body.error) || `Sync server error (HTTP ${res.status})`, res.status || 502, (body && body.code) || 'SYNC_ERROR')
      }
      await pull('sync')
      return body.data ? body.data.result : undefined
    } catch (err) {
      if (err && err.expose === true) throw err
      connected = false
      lastError = err && err.name === 'AbortError'
        ? 'Sync server request timed out'
        : String((err && err.message) || err)
      if (onMirrorUpdate) onMirrorUpdate('sync-status')
      throw syncError(`Sync server unreachable: ${lastError}`, 503, 'SYNC_OFFLINE')
    } finally {
      clearTimeout(timer)
    }
  }

  function start() {
    const cfg = getConfig() || {}
    const nextUrl = cfg.serverUrl || ''
    const nextTok = cfg.token || ''
    // 若仅改动 readOnly / allowClientAutoRun 且已连上同一服务端，保持现有长连接不断开
    if (active && streamLive && activeServerUrl === nextUrl && activeToken === nextTok) {
      if (onMirrorUpdate) onMirrorUpdate('sync-status')
      return
    }
    stop()
    active = true
    connected = false
    lastError = null
    activeServerUrl = nextUrl
    activeToken = nextTok
    retryDelayMs = 1000
    loadCache()
    watchdogTimer = setInterval(() => {
      if (!active || !streamLive || !streamReq) return
      // 服务端每 25s 发一次心跳；超过 65s 未收到任何字节说明半开连接已死，主动重建
      if (lastDataAt > 0 && Date.now() - lastDataAt > 65_000) {
        const dead = streamReq
        try { dead.destroy(new Error('Sync stream heartbeat timeout')) } catch { /* ignore */ }
      }
    }, 20_000)
    if (typeof watchdogTimer.unref === 'function') watchdogTimer.unref()
    void connectStream()
  }

  function stop() {
    active = false
    connected = false
    streamLive = false
    lastDataAt = 0
    activeServerUrl = ''
    activeToken = ''
    if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null }
    if (watchdogTimer) { clearInterval(watchdogTimer); watchdogTimer = null }
    if (streamReq) {
      try { streamReq.destroy() } catch { /* ignore */ }
      streamReq = null
    }
  }

  function getMirror() {
    return mirror
  }

  function status() {
    const cfg = getConfig() || {}
    return {
      connected,
      serverUrl: cfg.serverUrl || '',
      readOnly: cfg.readOnly === true,
      allowClientAutoRun: cfg.allowClientAutoRun === true,
      lastSyncAt: mirror.lastSyncAt,
      rev: mirror.rev,
      error: lastError,
    }
  }

  return { start, stop, pull, forwardOp, getMirror, status }
}
