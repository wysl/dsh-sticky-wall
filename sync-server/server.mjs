// dsh-sticky-sync — standalone sync center for @wysl/dsh-sticky-wall >= 0.4.0
//
// Contract (see docs in the plugin / plan):
//   GET  /healthz       no auth, 200 {"ok":true}
//   GET  /sync/ping     auth, role/version/rev/taskCount
//   GET  /sync/state    auth, full wall snapshot
//   GET  /sync/events   auth, SSE (ready immediately, ": ping" every 25s, change events)
//   POST /sync/op       auth + rw only, 1 MiB JSON, strict 16-op whitelist
//
// The business state machine is NOT reimplemented here: vendor/sticky-wall is the plugin's own
// index.js (v0.4.0) with a tiny factory export appended, so every validation / cascade /
// recurrence rule behaves exactly like the plugin. Only persistence moves to PostgreSQL.

import { createHash, timingSafeEqual } from 'node:crypto'
import { readFileSync } from 'node:fs'
import http from 'node:http'
import pg from 'pg'

import {
  PLUGIN_VERSION,
  createStickyOperations,
  normalizeLabelDefs,
} from './vendor/sticky-wall/index.js'

const { Pool, Client } = pg

const PORT = Number.isInteger(Number(process.env.PORT)) && Number(process.env.PORT) > 0 ? Number(process.env.PORT) : 17895
const HOST = process.env.HOST || '0.0.0.0'
const DATABASE_URL = process.env.DATABASE_URL || ''
const TRUST_PROXY = process.env.TRUST_PROXY === '1' || process.env.TRUST_PROXY === 'true'
const TRUST_PROXY_HOPS = Number.isInteger(Number(process.env.TRUST_PROXY_HOPS)) && Number(process.env.TRUST_PROXY_HOPS) > 0
  ? Number(process.env.TRUST_PROXY_HOPS)
  : 1

const AUTH_WINDOW_MS = 60_000
const AUTH_MAX_FAILS = 10
const VALID_TOKEN_CACHE_TTL_MS = 300_000
const INVALID_TOKEN_CACHE_TTL_MS = 30_000
const LAST_SEEN_THROTTLE_MS = 60_000
const DB_MISS_MAX_PER_IP = 20
const MAX_VALID_CACHE = 1000
const MAX_INVALID_CACHE = 2000
const MAX_FAIL_IP_BUCKETS = 5000
const MAX_SSE_PER_TOKEN = 10
const MAX_SSE_TOTAL = 200
const TOKEN_SHAPE_RE = /^dsw_sync_[A-Za-z0-9_-]{24,128}$/
const MAX_SYNC_BODY_BYTES = 1024 * 1024 // 1 MiB
const LISTEN_CHANGES = 'sticky_wall_changes'
const LISTEN_REVOKES = 'sticky_token_revoked'

/** Strict operation whitelist (exactly the 16 ops from the protocol). */
const SYNC_OPS = new Set([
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

if (!DATABASE_URL) {
  console.error('[dsh-sticky-sync] DATABASE_URL is required')
  process.exit(1)
}

// ---------------------------------------------------------------------------
// PostgreSQL
// ---------------------------------------------------------------------------
const pool = new Pool({
  connectionString: DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
})
pool.on('error', (err) => console.error('[pg] idle client error:', err.message))

// ---------------------------------------------------------------------------
// Plugin operations wired to an injected in-memory store (loaded per op inside a row-locked tx)
// ---------------------------------------------------------------------------
const store = {
  items: [],
  trash: [],
  load() {},
  /** Never reload from disk: state for each op is loaded from PostgreSQL explicitly. */
  refresh() { return false },
  read() { return JSON.parse(JSON.stringify(store.items)) },
  /** Persistence is the surrounding transaction's job; these are intentionally no-ops. */
  persist() {},
  persistTrash() {},
}

const configRef = {
  current: {
    llmTools: false,
    labelDefs: {},
    sync: {
      role: 'standalone',
      host: '0.0.0.0',
      port: 17895,
      token: '',
      serverUrl: '',
      readOnly: false,
      allowClientAutoRun: false,
    },
  },
}

const ctx = {
  logger: {
    info: (...args) => console.log('[sticky]', ...args),
    warn: (...args) => console.warn('[sticky]', ...args),
    error: (...args) => console.error('[sticky]', ...args),
  },
}

const operations = createStickyOperations({ ctx, store, configRef })
const syncHandlers = {}
for (const name of SYNC_OPS) {
  // updateLabelDefs is not an operations method upstream: it is handled specially in runOp().
  if (name === 'updateLabelDefs') continue
  syncHandlers[name] = operations[name].bind(operations)
}

/** Single-process serialization for /sync/op. Across pods, SELECT ... FOR UPDATE serializes too. */
let opChain = Promise.resolve()
function withOpLock(task) {
  const run = opChain.then(task, task)
  opChain = run.then(() => undefined, () => undefined)
  return run
}

// ---------------------------------------------------------------------------
// HTTP helpers
// ---------------------------------------------------------------------------
function httpError(status, message, code) {
  const err = new Error(message)
  err.status = status
  err.expose = true
  if (code) err.code = code
  return err
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function sendJson(res, status, payload) {
  if (res.headersSent || res.writableEnded || res.destroyed) return
  const body = JSON.stringify(payload)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
  })
  res.end(body)
}

async function readBodyJson(req) {
  const ct = String(req.headers?.['content-type'] || '').toLowerCase().split(';')[0].trim()
  if (ct !== 'application/json') {
    throw httpError(415, 'Content-Type must be application/json', 'UNSUPPORTED_MEDIA_TYPE')
  }
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_SYNC_BODY_BYTES) throw httpError(413, 'Request body too large', 'PAYLOAD_TOO_LARGE')
    chunks.push(chunk)
  }
  const text = Buffer.concat(chunks).toString('utf8').trim()
  if (!text) return {}
  let parsed
  try {
    parsed = JSON.parse(text)
  } catch {
    throw httpError(400, 'Invalid JSON body', 'INVALID_JSON')
  }
  if (!isPlainObject(parsed)) throw httpError(400, 'Request body must be a JSON object', 'INVALID_JSON')
  return parsed
}

// ---------------------------------------------------------------------------
// Auth + per-IP failure rate limit
// ---------------------------------------------------------------------------
const failedAuthByIp = new Map()
const dbMissByIp = new Map()
const validTokenCache = new Map() // tokenHashHex -> { row, expiresAt }
const invalidTokenCache = new Map() // tokenHashHex -> expiresAt
const lastSeenSentAt = new Map() // tokenId -> timestamp ms

function capMapSize(map, maxSize) {
  while (map.size > maxSize) {
    const oldest = map.keys().next().value
    if (oldest === undefined) break
    map.delete(oldest)
  }
}

function pruneWindow(map, key, now) {
  const list = (map.get(key) || []).filter((ts) => now - ts < AUTH_WINDOW_MS)
  if (list.length === 0) map.delete(key)
  else map.set(key, list)
  return list
}

function recordWindowHit(map, key, maxBuckets) {
  const now = Date.now()
  const list = pruneWindow(map, key, now)
  list.push(now)
  map.set(key, list)
  if (map.size > maxBuckets) capMapSize(map, maxBuckets)
  return list.length
}

function recordAuthFail(ip) {
  return recordWindowHit(failedAuthByIp, ip, MAX_FAIL_IP_BUCKETS)
}

setInterval(() => {
  const now = Date.now()
  for (const ip of [...failedAuthByIp.keys()]) pruneWindow(failedAuthByIp, ip, now)
  for (const ip of [...dbMissByIp.keys()]) pruneWindow(dbMissByIp, ip, now)
  for (const [hash, entry] of [...validTokenCache.entries()]) {
    if (!entry || entry.expiresAt <= now) validTokenCache.delete(hash)
  }
  for (const [hash, exp] of [...invalidTokenCache.entries()]) {
    if (!exp || exp <= now) invalidTokenCache.delete(hash)
  }
  for (const [id, ts] of [...lastSeenSentAt.entries()]) {
    if (now - ts > LAST_SEEN_THROTTLE_MS * 5) lastSeenSentAt.delete(id)
  }
}, 60_000).unref?.()

function clientIp(req) {
  if (TRUST_PROXY) {
    const raw = req.headers?.['x-forwarded-for']
    const value = Array.isArray(raw) ? raw.join(',') : raw
    if (value) {
      // Take the N-th hop from the RIGHT (appended by trusted reverse proxy),
      // never the leftmost client-spoofable entry.
      const parts = String(value).split(',').map((s) => s.trim()).filter(Boolean)
      if (parts.length > 0) {
        const idx = Math.max(0, parts.length - TRUST_PROXY_HOPS)
        return parts[idx].slice(0, 128)
      }
    }
  }
  return String(req.socket?.remoteAddress || 'unknown').slice(0, 128)
}

function authFail(res, ip, count) {
  if (count >= AUTH_MAX_FAILS) {
    sendJson(res, 429, { ok: false, error: 'Too many authentication failures', code: 'SYNC_RATE_LIMITED' })
  } else {
    sendJson(res, 401, { ok: false, error: 'Unauthorized: invalid sync token', code: 'SYNC_AUTH_FAILED' })
  }
}

/**
 * Returns { tokenId, ownerId, scope, tokenHash, ip } or null (response already sent).
 * Valid tokens (cached or freshly verified) are never blocked by per-IP failure rate limits,
 * while malformed/repeated invalid tokens are short-circuited before hitting PostgreSQL.
 */
async function authenticate(req, res) {
  const ip = clientIp(req)
  const match = /^Bearer\s+(.+)$/i.exec(String(req.headers?.authorization || ''))
  const rawToken = match ? match[1].trim() : ''
  if (!rawToken || !TOKEN_SHAPE_RE.test(rawToken)) {
    const failures = recordAuthFail(ip)
    authFail(res, ip, failures)
    return null
  }
  const digest = createHash('sha256').update(rawToken).digest()
  const tokenHash = digest.toString('hex')
  const now = Date.now()
  let row = null

  const cached = validTokenCache.get(tokenHash)
  if (cached && cached.expiresAt > now) {
    const stored = Buffer.from(String(cached.row.token_hash), 'hex')
    if (stored.length === digest.length && timingSafeEqual(stored, digest)) {
      cached.expiresAt = now + VALID_TOKEN_CACHE_TTL_MS
      row = cached.row
    }
  } else if (cached) {
    validTokenCache.delete(tokenHash)
  }

  if (!row) {
    const negExp = invalidTokenCache.get(tokenHash)
    if (negExp && negExp > now) {
      const failures = recordAuthFail(ip)
      authFail(res, ip, failures)
      return null
    }
    if (negExp) invalidTokenCache.delete(tokenHash)

    if (pruneWindow(dbMissByIp, ip, now).length >= DB_MISS_MAX_PER_IP) {
      recordAuthFail(ip)
      sendJson(res, 429, { ok: false, error: 'Too many authentication failures', code: 'SYNC_RATE_LIMITED' })
      return null
    }

    try {
      const result = await pool.query(
        'SELECT id, owner_id, device_name, scope, token_hash FROM sync_tokens WHERE token_hash = $1 AND revoked_at IS NULL',
        [tokenHash],
      )
      const candidate = result.rows[0]
      if (candidate) {
        const stored = Buffer.from(String(candidate.token_hash), 'hex')
        if (stored.length === digest.length && timingSafeEqual(stored, digest)) {
          row = candidate
          validTokenCache.set(tokenHash, { row: candidate, expiresAt: now + VALID_TOKEN_CACHE_TTL_MS })
          if (validTokenCache.size > MAX_VALID_CACHE) capMapSize(validTokenCache, MAX_VALID_CACHE)
        }
      }
    } catch (err) {
      console.error('[auth] database error:', err.message)
      sendJson(res, 500, { ok: false, error: 'Internal server error', code: 'SYNC_INTERNAL' })
      return null
    }
  }

  if (!row) {
    invalidTokenCache.set(tokenHash, now + INVALID_TOKEN_CACHE_TTL_MS)
    if (invalidTokenCache.size > MAX_INVALID_CACHE) capMapSize(invalidTokenCache, MAX_INVALID_CACHE)
    recordWindowHit(dbMissByIp, ip, MAX_FAIL_IP_BUCKETS)
    const failures = recordAuthFail(ip)
    authFail(res, ip, failures)
    return null
  }
  // Throttled fire-and-forget presence update (at most once per 60s per token).
  const prevSeen = lastSeenSentAt.get(row.id) || 0
  if (now - prevSeen >= LAST_SEEN_THROTTLE_MS) {
    lastSeenSentAt.set(row.id, now)
    pool.query('UPDATE sync_tokens SET last_seen_at = NOW() WHERE id = $1', [row.id])
      .catch((err) => console.error('[auth] last_seen update failed:', err.message))
  }
  return {
    tokenId: row.id,
    ownerId: row.owner_id,
    deviceName: row.device_name || null,
    scope: row.scope,
    tokenHash,
    ip,
  }
}

// ---------------------------------------------------------------------------
// Snapshot / operations
// ---------------------------------------------------------------------------
async function fetchSnapshot(ownerId) {
  const result = await pool.query(
    'SELECT rev, tasks, trash, label_defs, workspaces FROM sync_walls WHERE owner_id = $1',
    [ownerId],
  )
  const row = result.rows[0]
  if (!row) return { rev: 0, tasks: [], trash: [], labelDefs: {}, workspaces: [] }
  return {
    rev: Number(row.rev),
    tasks: Array.isArray(row.tasks) ? row.tasks : [],
    trash: Array.isArray(row.trash) ? row.trash : [],
    labelDefs: isPlainObject(row.label_defs) ? row.label_defs : {},
    workspaces: Array.isArray(row.workspaces) ? row.workspaces : [],
  }
}

async function runOp(op, payload, auth) {
  return withOpLock(async () => {
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      let result = await client.query(
        'SELECT rev, tasks, trash, label_defs FROM sync_walls WHERE owner_id = $1 FOR UPDATE',
        [auth.ownerId],
      )
      if (!result.rows[0]) {
        await client.query('INSERT INTO sync_walls (owner_id) VALUES ($1) ON CONFLICT (owner_id) DO NOTHING', [auth.ownerId])
        result = await client.query(
          'SELECT rev, tasks, trash, label_defs FROM sync_walls WHERE owner_id = $1 FOR UPDATE',
          [auth.ownerId],
        )
      }
      const row = result.rows[0]
      store.items = Array.isArray(row.tasks) ? row.tasks : []
      store.trash = Array.isArray(row.trash) ? row.trash : []
      configRef.current = { ...configRef.current, labelDefs: normalizeLabelDefs(row.label_defs) }

      let opResult
      if (op === 'updateLabelDefs') {
        const defs = normalizeLabelDefs(payload && payload.labelDefs)
        configRef.current = { ...configRef.current, labelDefs: defs }
        opResult = { labelDefs: defs }
      } else {
        const raw = syncHandlers[op](payload)
        opResult = raw && typeof raw.then === 'function' ? await raw : raw
      }
      if (opResult && typeof opResult.then === 'function') opResult = await opResult

      const labelDefs = normalizeLabelDefs(configRef.current.labelDefs)
      const updated = await client.query(
        `UPDATE sync_walls
            SET rev = rev + 1, tasks = $2::jsonb, trash = $3::jsonb, label_defs = $4::jsonb, updated_at = NOW()
          WHERE owner_id = $1
          RETURNING rev`,
        [auth.ownerId, JSON.stringify(store.items), JSON.stringify(store.trash), JSON.stringify(labelDefs)],
      )
      const rev = Number(updated.rows[0].rev)
      await client.query('SELECT pg_notify($1, $2)', [LISTEN_CHANGES, `${auth.ownerId}:${rev}`])
      await client.query(
        'INSERT INTO sync_audit_logs (owner_id, token_id, op, client_ip) VALUES ($1, $2, $3, $4)',
        [auth.ownerId, auth.tokenId, op, auth.ip],
      )
      await client.query('COMMIT')
      // Same-pod fast path: notify local SSE subscribers right after the commit is durable.
      // Other replicas receive the same revision through LISTEN/NOTIFY (and the 2s poller is
      // only a safety net), broadcastChange() dedupes by per-connection lastRev.
      broadcastChange(auth.ownerId, rev)
      return { result: opResult, rev }
    } catch (err) {
      try { await client.query('ROLLBACK') } catch { /* already aborted / not in tx */ }
      throw err
    } finally {
      client.release()
    }
  })
}

// ---------------------------------------------------------------------------
// SSE
// ---------------------------------------------------------------------------
const sseClients = new Set()

function writeSse(c, frame) {
  if (c.closed || c.res.writableEnded || c.res.destroyed) return
  try { c.res.write(frame) } catch { c.close() }
}

function broadcastChange(ownerId, rev) {
  const frame = `event: change\ndata: ${JSON.stringify({ rev, reason: 'sync' })}\n\n`
  for (const c of [...sseClients]) {
    if (c.ownerId !== ownerId) continue
    // Never emit a frame the client already has (local fast path + LISTEN + catch-up may all
    // report the same revision). A lower/equal rev cannot happen in normal operation.
    if (Number.isFinite(c.lastRev) && rev <= c.lastRev) continue
    c.lastRev = rev
    writeSse(c, frame)
  }
}

function revokeTokenClients(tokenHash) {
  if (tokenHash) validTokenCache.delete(tokenHash)
  for (const c of [...sseClients]) {
    if (c.tokenHash !== tokenHash) continue
    try { c.res.end() } catch { /* ignore */ }
    c.close()
  }
}

async function handleEvents(req, res, auth) {
  if (sseClients.size >= MAX_SSE_TOTAL) {
    sendJson(res, 429, { ok: false, error: 'Too many active sync streams', code: 'SYNC_RATE_LIMITED' })
    return
  }
  let tokenStreams = 0
  for (const c of sseClients) {
    if (c.tokenHash === auth.tokenHash) tokenStreams += 1
  }
  if (tokenStreams >= MAX_SSE_PER_TOKEN) {
    sendJson(res, 429, { ok: false, error: 'Too many active sync streams for this token', code: 'SYNC_RATE_LIMITED' })
    return
  }
  const snap = await fetchSnapshot(auth.ownerId)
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

  const client = {
    ownerId: auth.ownerId,
    tokenHash: auth.tokenHash,
    res,
    lastRev: snap.rev,
    closed: false,
    ping: null,
    close() {
      if (this.closed) return
      this.closed = true
      if (this.ping) clearInterval(this.ping)
      sseClients.delete(this)
    },
  }
  sseClients.add(client)
  // Only res close/error cleans up (never req.on('close') — that fires on request-body end).
  res.on('close', () => client.close())
  res.on('error', () => client.close())

  writeSse(client, `event: ready\ndata: ${JSON.stringify({ rev: snap.rev })}\n\n`)
  if (client.closed) return
  client.ping = setInterval(() => writeSse(client, ': ping\n\n'), 25_000)
  client.ping.unref?.()
}

// ---------------------------------------------------------------------------
// LISTEN/NOTIFY bridge (dedicated connection: TCP keepalive + SQL heartbeat + auto-reconnect)
// plus a 2s revision safety-net for connected SSE clients. Notifications normally arrive in
// milliseconds; the heartbeat keeps idle NAT/conntrack entries alive and detects half-open
// sockets that would otherwise silently swallow every future notification.
// ---------------------------------------------------------------------------
let listener = null
let listenerReconnectTimer = null
let shuttingDown = false
const LISTENER_HEARTBEAT_MS = 15_000
const LISTENER_STALE_MS = 45_000
const SSE_REV_POLL_MS = 2_000

async function syncClientsFromDb() {
  const owners = [...new Set([...sseClients].map((c) => c.ownerId))]
  if (owners.length === 0) return
  try {
    const result = await pool.query('SELECT owner_id, rev FROM sync_walls WHERE owner_id = ANY($1::text[])', [owners])
    for (const row of result.rows) {
      const rev = Number(row.rev)
      if (Number.isFinite(rev)) broadcastChange(row.owner_id, rev)
    }
  } catch (err) {
    console.error('[sse] revision catch-up query failed:', err.message)
  }
}

function scheduleListenerReconnect(delay = 2_000) {
  if (shuttingDown || listenerReconnectTimer) return
  listenerReconnectTimer = setTimeout(() => {
    listenerReconnectTimer = null
    void connectListener()
  }, delay)
  listenerReconnectTimer.unref?.()
}

function destroyListenerClient(client) {
  try {
    const stream = client.connection?.stream
    if (stream && typeof stream.destroy === 'function' && !stream.destroyed) stream.destroy()
  } catch { /* ignore */ }
  try {
    const pending = client.end()
    if (pending && typeof pending.catch === 'function') pending.catch(() => {})
  } catch { /* ignore */ }
}

async function connectListener() {
  if (shuttingDown || listener) return
  const client = new Client({
    connectionString: DATABASE_URL,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10_000,
    connectionTimeoutMillis: 10_000,
  })
  listener = client
  let down = false
  let heartbeat = null
  let lastAliveAt = Date.now()
  const onDown = (why) => {
    if (down) return
    down = true
    if (heartbeat) { clearInterval(heartbeat); heartbeat = null }
    if (listener === client) listener = null
    if (shuttingDown) return
    console.error(`[listen] connection lost (${why}); reconnecting in 2s`)
    destroyListenerClient(client)
    scheduleListenerReconnect(2_000)
  }
  client.on('error', (err) => onDown(err.message))
  client.on('end', () => onDown('end'))
  client.on('notification', (msg) => {
    lastAliveAt = Date.now()
    const payload = String(msg.payload || '')
    if (msg.channel === LISTEN_CHANGES) {
      const split = payload.lastIndexOf(':')
      if (split <= 0) return
      const ownerId = payload.slice(0, split)
      const rev = Number(payload.slice(split + 1))
      if (Number.isFinite(rev)) broadcastChange(ownerId, rev)
    } else if (msg.channel === LISTEN_REVOKES) {
      if (payload) revokeTokenClients(payload)
    }
  })
  try {
    await client.connect()
    await client.query(`LISTEN ${LISTEN_CHANGES}`)
    await client.query(`LISTEN ${LISTEN_REVOKES}`)
    lastAliveAt = Date.now()
    console.log(`[listen] LISTEN ${LISTEN_CHANGES}, ${LISTEN_REVOKES}`)
    // Application-level heartbeat: keeps the idle LISTEN TCP flow alive through NAT/conntrack
    // and detects half-open sockets (no error/end event) by both query failure and staleness.
    heartbeat = setInterval(() => {
      if (down) return
      if (Date.now() - lastAliveAt > LISTENER_STALE_MS) {
        onDown('heartbeat stale')
        return
      }
      Promise.resolve(client.query('SELECT 1')).then(
        () => { lastAliveAt = Date.now() },
        (err) => onDown(`heartbeat query failed: ${err.message}`),
      )
    }, LISTENER_HEARTBEAT_MS)
    heartbeat.unref?.()
    await syncClientsFromDb()
  } catch (err) {
    onDown(err.message)
  }
}

// Safety net (only while at least one SSE client is connected): if a NOTIFY was ever missed
// (e.g. another replica died between COMMIT and NOTIFY delivery), push the current rev from the
// database within 2s. It is a no-op when the LISTEN fast path / local broadcast already ran,
// because broadcastChange() dedupes by per-client lastRev.
let ssePollBusy = false
setInterval(() => {
  if (shuttingDown || ssePollBusy || sseClients.size === 0) return
  ssePollBusy = true
  void syncClientsFromDb().finally(() => { ssePollBusy = false })
}, SSE_REV_POLL_MS).unref?.()

// Watchdog: self-heal if the listener is ever null without a pending reconnect timer.
setInterval(() => {
  if (shuttingDown || listener || listenerReconnectTimer) return
  console.warn('[listen] listener missing; reconnecting now')
  void connectListener()
}, 10_000).unref?.()

// ---------------------------------------------------------------------------
// Routing
// ---------------------------------------------------------------------------
async function handleRequest(req, res) {
  const method = String(req.method || 'GET').toUpperCase()
  let path
  try {
    path = new URL(`http://local${req.url || '/'}`).pathname
  } catch {
    sendJson(res, 400, { ok: false, error: 'Bad request' })
    return
  }

  // Unauthenticated liveness/readiness endpoint for K8s probes.
  if (path === '/healthz') {
    if (method !== 'GET') { sendJson(res, 405, { ok: false, error: 'Method not allowed' }); return }
    sendJson(res, 200, { ok: true })
    return
  }

  const auth = await authenticate(req, res)
  if (!auth) return

  if (path === '/sync/ping') {
    if (method !== 'GET') { sendJson(res, 405, { ok: false, error: 'Method not allowed' }); return }
    try {
      const snap = await fetchSnapshot(auth.ownerId)
      sendJson(res, 200, {
        ok: true,
        data: {
          role: 'server',
          version: PLUGIN_VERSION,
          rev: snap.rev,
          taskCount: snap.tasks.length,
          scope: auth.scope,
          deviceName: auth.deviceName,
        },
      })
    } catch (err) {
      console.error('[ping] database error:', err.message)
      sendJson(res, 500, { ok: false, error: 'Internal server error', code: 'SYNC_INTERNAL' })
    }
    return
  }

  if (path === '/sync/state') {
    if (method !== 'GET') { sendJson(res, 405, { ok: false, error: 'Method not allowed' }); return }
    try {
      const snap = await fetchSnapshot(auth.ownerId)
      sendJson(res, 200, {
        ok: true,
        data: {
          tasks: snap.tasks,
          trash: snap.trash,
          labelDefs: snap.labelDefs,
          workspaces: snap.workspaces,
          rev: snap.rev,
          serverTime: new Date().toISOString(),
        },
      })
    } catch (err) {
      console.error('[state] database error:', err.message)
      sendJson(res, 500, { ok: false, error: 'Internal server error', code: 'SYNC_INTERNAL' })
    }
    return
  }

  if (path === '/sync/events') {
    if (method !== 'GET') { sendJson(res, 405, { ok: false, error: 'Method not allowed' }); return }
    try {
      await handleEvents(req, res, auth)
    } catch (err) {
      console.error('[events] failed to open stream:', err.message)
      sendJson(res, 500, { ok: false, error: 'Internal server error', code: 'SYNC_INTERNAL' })
    }
    return
  }

  if (path === '/sync/op') {
    if (method !== 'POST') { sendJson(res, 405, { ok: false, error: 'Method not allowed' }); return }
    if (auth.scope === 'ro') {
      sendJson(res, 403, { ok: false, error: 'Read-only token', code: 'SYNC_READ_ONLY' })
      return
    }
    let op = ''
    try {
      const body = await readBodyJson(req)
      op = typeof body.op === 'string' ? body.op.trim() : ''
      if (!SYNC_OPS.has(op)) {
        throw httpError(403, `Operation "${op}" is not allowed over sync`, 'SYNC_OP_FORBIDDEN')
      }
      const { result, rev } = await runOp(op, body.payload, auth)
      sendJson(res, 200, { ok: true, data: { result, rev } })
    } catch (err) {
      const status = typeof err?.status === 'number' ? err.status : 500
      if (status >= 500) console.error(`[op] ${op || '?'} failed:`, err)
      const extra = status < 500 && err?.extra && typeof err.extra === 'object' && !Array.isArray(err.extra)
        ? err.extra
        : {}
      sendJson(res, status, {
        ok: false,
        error: status >= 500 ? 'Internal server error' : String((err && err.message) || err),
        ...(typeof err?.code === 'string' ? { code: err.code } : {}),
        ...extra,
      })
    }
    return
  }

  sendJson(res, 404, { ok: false, error: 'Not found' })
}

// ---------------------------------------------------------------------------
// Server lifecycle
// ---------------------------------------------------------------------------
const server = http.createServer((req, res) => {
  handleRequest(req, res).catch((err) => {
    console.error('[http] unhandled error:', err)
    sendJson(res, 500, { ok: false, error: 'Internal server error', code: 'SYNC_INTERNAL' })
  })
})
// Long-lived SSE must never be cut by Node's default 5-minute request timeout.
server.requestTimeout = 0
server.headersTimeout = 60_000
server.timeout = 0

function shutdown(signal) {
  if (shuttingDown) return
  shuttingDown = true
  console.log(`[dsh-sticky-sync] ${signal} received; shutting down`)
  if (listenerReconnectTimer) { clearTimeout(listenerReconnectTimer); listenerReconnectTimer = null }
  for (const c of [...sseClients]) {
    try { c.res.end() } catch { /* ignore */ }
    c.close()
  }
  const current = listener
  listener = null
  if (current) Promise.resolve().then(() => current.end()).catch(() => {})
  server.close(() => {
    pool.end().then(() => process.exit(0), () => process.exit(0))
  })
  setTimeout(() => process.exit(0), 5_000).unref?.()
}
process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('SIGINT', () => shutdown('SIGINT'))

async function main() {
  const schema = readFileSync(new URL('./sql/001_init.sql', import.meta.url), 'utf8')
  // docker-compose / K8s may start the app before PostgreSQL is ready. Keep retrying the
  // idempotent schema bootstrap for up to 90s instead of crash-looping immediately.
  const deadline = Date.now() + 90_000
  for (let attempt = 1; ; attempt += 1) {
    try {
      await pool.query(schema)
      break
    } catch (err) {
      if (Date.now() >= deadline) throw err
      console.warn(`[dsh-sticky-sync] database not ready (attempt ${attempt}): ${err.message}; retrying in 2s`)
      await new Promise((resolve) => setTimeout(resolve, 2_000))
    }
  }
  // Preload active tokens into validTokenCache so existing clients never hit
  // dbMissByIp rate limits even right after a Pod restart under attack.
  try {
    const active = await pool.query(
      'SELECT id, owner_id, device_name, scope, token_hash FROM sync_tokens WHERE revoked_at IS NULL LIMIT $1',
      [MAX_VALID_CACHE],
    )
    const exp = Date.now() + VALID_TOKEN_CACHE_TTL_MS
    for (const r of active.rows) {
      if (r && typeof r.token_hash === 'string') {
        validTokenCache.set(r.token_hash, { row: r, expiresAt: exp })
      }
    }
  } catch (err) {
    console.warn('[auth] token preload skipped:', err.message)
  }
  await new Promise((resolve, reject) => {
    const onError = (err) => { server.off('listening', onListening); reject(err) }
    const onListening = () => { server.off('error', onError); resolve() }
    server.once('error', onError)
    server.once('listening', onListening)
    server.listen(PORT, HOST)
  })
  console.log(`[dsh-sticky-sync] listening on ${HOST}:${PORT}; protocol version ${PLUGIN_VERSION}`)
  void connectListener()
}

main().catch((err) => {
  console.error('[dsh-sticky-sync] fatal startup error:', err)
  process.exit(1)
})
