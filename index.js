// TODO 便签墙 —— Host 半侧。
//
// 职责：
//  1. 拥有任务数据（%DSH_HOME%\dsh-todo\tasks.json）与插件设置（config.json）。
//  2. 把同一套 operations 交给两个调用方：便签墙面板的 HTTP 路由，以及 agent 工具。
//  3. agent 工具默认不注册；只有设置里 llmTools === true 时才注册，关闭时立即撤销。
//
// 字段约定（对应需求 1/2/3/4）：工作区、状态、计划开始时间、预计结束时间、
// 文档附件全部是可选的；只有便签正文（title）必填，因为它就是便签本身。
// 全部可选字段留空时，任务就是一张普通便签 —— 创建路径不做任何前置校验。

import { existsSync, mkdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { basename, extname, isAbsolute, join, resolve } from 'node:path'
import { homedir } from 'node:os'
import { randomUUID } from 'node:crypto'
import { registerRoutes } from './routes.js'

export const name = '@wysl/dsh-sticky-wall'
export const inject = ['tools']

let PLUGIN_VERSION = '0.3.2'
try {
  const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))
  if (pkg && typeof pkg.version === 'string' && pkg.version) PLUGIN_VERSION = pkg.version
} catch { /* 读取失败回落默认版本 */ }

const BLOCKED_OPEN_EXTS = new Set([
  '.exe', '.bat', '.cmd', '.com', '.msi', '.msp', '.ps1', '.psm1',
  '.vbs', '.vbe', '.js', '.jse', '.wsf', '.wsh', '.scr', '.pif',
  '.hta', '.cpl', '.msc', '.reg', '.lnk', '.sh', '.command', '.app',
])
const HOME = process.env.DSH_HOME || join(homedir(), '.dsh')
const DATA_DIR = join(HOME, 'dsh-todo')
const TASKS_FILE = join(DATA_DIR, 'tasks.json')
const CONFIG_FILE = join(DATA_DIR, 'config.json')
const TRASH_FILE = join(DATA_DIR, 'trash.json')
const STORE_VERSION = 1
const TRASH_MAX = 50

/** 状态只有这四种，不增不减。 */
const STATUSES = ['planned', 'active', 'done', 'cancelled']
/** “待完成” = 规划中 + 进行中。 */
const PENDING = ['planned', 'active']

/** 便签纸预选色；与原型一致，暖色板。 */
const NOTE_COLORS = ['cream', 'lemon', 'mint', 'sky', 'rose', 'lilac', 'peach', 'kraft', 'gray', 'tea', 'fog']
const DEFAULT_NOTE_COLOR = 'cream'
/** 没有摆放位置的旧便签按这个网格补齐。 */
const GRID_COLUMNS = 4
const GRID_STEP_X = 244
const GRID_STEP_Y = 284

const REMIND_DEFAULT = Object.freeze({ enabled: true, leadMinutes: 60, soonMin: 30, overdueMin: 10, reRemindHours: 1, checkMin: 5 })
const DEFAULT_CONFIG = Object.freeze({ llmTools: false, remind: REMIND_DEFAULT })

function normalizeRemind(value) {
  const src = isPlainObject(value) ? value : {}
  const num = (v, def, min, max) => (Number.isFinite(v) ? Math.max(min, Math.min(max, Math.round(v))) : def)
  return {
    enabled: src.enabled !== false,
    leadMinutes: num(src.leadMinutes, REMIND_DEFAULT.leadMinutes, 5, 1440),
    soonMin: num(src.soonMin, REMIND_DEFAULT.soonMin, 1, 240),
    overdueMin: num(src.overdueMin, REMIND_DEFAULT.overdueMin, 1, 240),
    reRemindHours: num(src.reRemindHours, REMIND_DEFAULT.reRemindHours, 1, 24),
    checkMin: num(src.checkMin, REMIND_DEFAULT.checkMin, 1, 60),
  }
}

const MAX_TASKS = 2000
const MAX_TITLE = 200
const MAX_NOTE = 4000
const MAX_ATTACHMENTS = 20
const MAX_SPLIT = 12

function log(ctx, message) {
  try {
    ctx.logger?.info?.(`dsh-todo: ${message}`)
  } catch { /* 日志不可用不影响业务 */ }
}

/** 调用方输入问题：以 4xx 返回，不当作 Host 故障；code 供面板本地化，message 供模型阅读。 */
function userError(message, status = 400, code = 'INVALID') {
  const error = new Error(message)
  error.status = status
  error.code = code
  error.expose = true
  return error
}

function nowIso() {
  return new Date().toISOString()
}

function has(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key)
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function textField(value, field, max, required = false) {  if (value === undefined || value === null) {
    if (required) throw userError(`${field} is required`)
    return undefined
  }
  if (typeof value !== 'string') throw userError(`${field} must be a string`)
  const trimmed = value.trim()
  if (trimmed === '') {
    if (required) throw userError(`${field} must not be empty`)
    return undefined
  }
  if (trimmed.length > max) throw userError(`${field} is longer than ${max} characters`)
  return trimmed
}

function isoField(value, field) {
  if (value === undefined || value === null) return null
  if (typeof value !== 'string') throw userError(`${field} must be an ISO date-time string`, 400, 'TIME_INVALID')
  const trimmed = value.trim()
  if (trimmed === '') return null
  const date = new Date(trimmed)
  if (Number.isNaN(date.getTime())) {
    throw userError(`${field} is not a valid date-time: ${trimmed}`, 400, 'TIME_INVALID')
  }
  return date.toISOString()
}

function statusField(value) {
  if (typeof value !== 'string' || STATUSES.indexOf(value) < 0) {
    throw userError(`status must be one of ${STATUSES.join(', ')}`, 400, 'STATUS_INVALID')
  }
  return value
}

function stringList(value, field) {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) throw userError(`${field} must be an array of strings`)
  return value.map((entry) => {
    if (typeof entry !== 'string') throw userError(`${field} must contain strings only`)
    return entry
  })
}

function lastSegment(path) {
  const parts = String(path).split(/[\\/]/).filter(Boolean)
  return parts.length > 0 ? parts[parts.length - 1] : ''
}

/** 便签纸色：只接受预选色。 */
function colorField(value) {
  if (value === undefined || value === null || value === '') return DEFAULT_NOTE_COLOR
  if (typeof value !== 'string' || NOTE_COLORS.indexOf(value) < 0) {
    throw userError(`color must be one of ${NOTE_COLORS.join(', ')}`, 400, 'COLOR_INVALID')
  }
  return value
}

/** 墙上的像素坐标：非负数字，缺省表示“还没摆”。 */
function positionField(value, field) {
  if (value === undefined || value === null || value === '') return null
  const number = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(number) || number < 0) {
    throw userError(`${field} must be a non-negative number`, 400, 'POSITION_INVALID')
  }
  return Math.round(number)
}

/** 旧数据没有位置时的落点，保证所有客户端看到同一面墙。 */
function defaultPosition(index) {
  return {
    x: 24 + (index % GRID_COLUMNS) * GRID_STEP_X,
    y: 24 + Math.floor(index / GRID_COLUMNS) * GRID_STEP_Y,
  }
}

/**
 * 把面板传来的对象或工具传来的字符串统一成附件记录。
 * 附件只是引用：路径不存在也照存，只是标一个 missing，避免把“文档还没写”当成错误。
 */
function normalizeAttachment(input) {
  let name = ''
  let path = ''
  if (typeof input === 'string') {
    const raw = input.trim()
    if (!raw) throw userError('attachment must not be empty')
    const separator = raw.indexOf('::')
    if (separator > 0) {
      name = raw.slice(0, separator).trim()
      path = raw.slice(separator + 2).trim()
    } else {
      path = raw
    }
  } else if (isPlainObject(input)) {
    path = typeof input.path === 'string' ? input.path.trim() : ''
    name = typeof input.name === 'string' ? input.name.trim() : ''
    if (!path && typeof input.url === 'string') path = input.url.trim()
  } else {
    throw userError('attachment must be a path string or an object with name and path')
  }
  if (!path) throw userError('attachment path must not be empty')
  if ((path.startsWith('"') && path.endsWith('"')) || (path.startsWith("'") && path.endsWith("'"))) {
    path = path.slice(1, -1).trim()
  }
  if (!path) throw userError('attachment path must not be empty')
  if (path.length > 1000) throw userError('attachment path is longer than 1000 characters')
  const kind = /^https?:\/\//i.test(path) ? 'link' : 'file'
  if (!name) name = kind === 'link' ? (lastSegment(path) || path) : basename(path)
  if (name.length > 200) name = name.slice(0, 200)
  const attachment = { id: `att_${randomUUID().replace(/-/g, '').slice(0, 8)}`, name, path, kind }
  if (kind === 'file' && isAbsolute(path)) {
    try {
      const stat = statSync(path)
      if (stat.isFile()) attachment.size = stat.size
      else attachment.missing = true
    } catch {
      attachment.missing = true
    }
  }
  return attachment
}

/** 标签键清洗：空格→_，剔除 = : , ，（避免搜索语法与 datalist id 歧义）。 */
function cleanLabelKey(k) {
  return String(k).trim().replace(/\s+/g, '_').replace(/[=:,，]/g, '').slice(0, 40)
}
function assertLabelKeys(value) {
  if (!isPlainObject(value)) return
  for (const k of Object.keys(value)) {
    if (/[\s=:,，]/.test(String(k))) throw userError(`label key must not contain spaces or = : , characters: ${k}`, 400, 'LABEL_KEY_INVALID')
  }
}

/** 标签 K/V：最多 12 组，键 ≤40 字符、值 ≤120 字符。 */
function normalizeLabels(value) {
  if (!isPlainObject(value)) return {}
  const out = {}
  let n = 0
  for (const [k, v] of Object.entries(value)) {
    if (n >= 12) break
    const key = cleanLabelKey(k)
    if (!key) continue
    out[key] = String(v ?? '').slice(0, 120)
    n += 1
  }
  return out
}

/** 标签注册表：键 → 可选值数组（≤20 键、每键 ≤20 值）。 */
function normalizeLabelDefs(value) {
  if (!isPlainObject(value)) return {}
  const out = {}
  let n = 0
  for (const [k, v] of Object.entries(value)) {
    if (n >= 20) break
    const key = String(k).trim().slice(0, 40)
    if (!key) continue
    const values = Array.isArray(v) ? v : []
    const seen = []
    for (const item of values) {
      const s = String(item ?? '').trim().slice(0, 120)
      if (s && seen.indexOf(s) < 0 && seen.length < 20) seen.push(s)
    }
    out[key] = seen
    n += 1
  }
  return out
}

function normalizeAttachments(value, field = 'attachments') {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) throw userError(`${field} must be an array`, 400, 'ATTACHMENT_INVALID')
  if (value.length > MAX_ATTACHMENTS) throw userError(`at most ${MAX_ATTACHMENTS} attachments per note`, 400, 'ATTACHMENTS_LIMIT')
  return value.map(normalizeAttachment)
}

/** 起止时间都在时给出软提示：不阻止保存，只在结果里说明。 */
function timeWarning(task) {
  if (!task.planStartAt || !task.planEndAt) return null
  const start = new Date(task.planStartAt).getTime()
  const end = new Date(task.planEndAt).getTime()
  if (Number.isNaN(start) || Number.isNaN(end)) return null
  return end < start ? 'planEndAt is earlier than planStartAt' : null
}

function clone(value) {
  return JSON.parse(JSON.stringify(value))
}

/** 文件不存在 / 为空 → undefined；内容读不出或非法 JSON 会抛错，由调用方决定怎么兜底。 */
function readJson(file) {
  if (!existsSync(file)) return undefined
  const text = readFileSync(file, 'utf8').trim()
  if (!text) return undefined
  return JSON.parse(text)
}

function writeJsonAtomic(file, value) {
  mkdirSync(DATA_DIR, { recursive: true })
  const temporary = `${file}.${process.pid}.${randomUUID().slice(0, 8)}.tmp`
  try {
    writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
    renameSync(temporary, file)
  } catch (error) {
    try { unlinkSync(temporary) } catch { /* 清理临时文件失败不掩盖原错 */ }
    throw error
  }
}

function shortWhen(iso) {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return String(iso)
  const pad = (value) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** 读工作区清单；没有 workspaceRegistry 时返回空清单，面板照样能用。 */
function workspaceOptions(ctx) {
  try {
    const registry = typeof ctx.get === 'function' ? ctx.get('workspaceRegistry') : ctx.workspaceRegistry
    const raw = registry && typeof registry.list === 'function' ? registry.list() : []
    return (Array.isArray(raw) ? raw : [])
      .map((item) => ({
        id: String(item?.id ?? item?.workspaceId ?? ''),
        title: String(item?.title ?? item?.path ?? ''),
        path: item?.path ? String(item.path) : '',
      }))
      .filter((item) => item.id !== '')
  } catch {
    return []
  }
}

function createStore(ctx) {
  // 每次载入 / 回写后记下文件的 mtime+size；发现外部改动（手改 tasks.json / trash.json、
  // 别的进程写入）就重新载入，避免内存旧数据盖掉或挡住外部改动。
  let tasksStamp = null
  let trashStamp = null
  function fileStamp(file) {
    try {
      const stat = statSync(file)
      return `${stat.mtimeMs}:${stat.size}`
    } catch {
      return null
    }
  }
  function loadFromDisk() {
      let payload
      try {
        payload = readJson(TASKS_FILE)
      } catch {
        // 非法 JSON / 读不出来：按损坏处理，走下面的改名留档分支，不静默覆盖。
        payload = null
      }
      if (payload === undefined) {
        store.items = []
        writeJsonAtomic(TASKS_FILE, { version: STORE_VERSION, tasks: [] })
        return
      }
      const raw = Array.isArray(payload) ? payload : (Array.isArray(payload?.tasks) ? payload.tasks : null)
      if (raw === null) {
        // 手改坏的文件不能悄悄覆盖：改名留档，再从空清单开始。
        const backup = `${TASKS_FILE}.corrupt-${Date.now()}.json`
        try { renameSync(TASKS_FILE, backup) } catch { /* 留档失败不阻塞 */ }
        log(ctx, `tasks.json was unreadable; moved it to ${backup}`)
        store.items = []
        writeJsonAtomic(TASKS_FILE, { version: STORE_VERSION, tasks: [] })
        return
      }
      store.items = raw
        .filter((task) => isPlainObject(task) && typeof task.id === 'string' && task.id !== '')
        .map((task) => ({
          id: String(task.id),
          title: typeof task.title === 'string' ? task.title : '',
          note: typeof task.note === 'string' ? task.note : '',
          status: STATUSES.indexOf(task.status) >= 0 ? task.status : 'planned',
          workspaceId: typeof task.workspaceId === 'string' ? task.workspaceId : null,
          sessionId: typeof task.sessionId === 'string' && task.sessionId !== '' ? task.sessionId : null,
          planStartAt: typeof task.planStartAt === 'string' ? task.planStartAt : null,
          planEndAt: typeof task.planEndAt === 'string' ? task.planEndAt : null,
          attachments: Array.isArray(task.attachments)
            ? task.attachments.filter((entry) => isPlainObject(entry) && typeof entry.path === 'string')
              .map((entry) => ({
                id: String(entry.id ?? `att_${randomUUID().replace(/-/g, '').slice(0, 8)}`),
                name: typeof entry.name === 'string' ? entry.name : lastSegment(entry.path),
                path: String(entry.path),
                kind: entry.kind === 'link' ? 'link' : 'file',
                ...(typeof entry.size === 'number' ? { size: entry.size } : {}),
                ...(entry.missing === true ? { missing: true } : {}),
              }))
            : [],
          parentId: typeof task.parentId === 'string' ? task.parentId : null,
          archived: task.archived === true,
          labels: normalizeLabels(task.labels),
          color: NOTE_COLORS.indexOf(task.color) >= 0 ? task.color : DEFAULT_NOTE_COLOR,
          x: typeof task.x === 'number' && Number.isFinite(task.x) && task.x >= 0 ? Math.round(task.x) : null,
          y: typeof task.y === 'number' && Number.isFinite(task.y) && task.y >= 0 ? Math.round(task.y) : null,
          createdAt: typeof task.createdAt === 'string' ? task.createdAt : nowIso(),
          updatedAt: typeof task.updatedAt === 'string' ? task.updatedAt : nowIso(),
        }))
      // 旧数据没有摆放位置：按网格补齐并回写，保证每台客户端看到同一面墙。
      let migrated = false
      let placed = 0
      for (const task of store.items) {
        if (task.x !== null && task.y !== null) continue
        const position = defaultPosition(placed)
        task.x = position.x
        task.y = position.y
        placed += 1
        migrated = true
      }
      if (migrated) writeJsonAtomic(TASKS_FILE, { version: STORE_VERSION, tasks: store.items })
  }
  function loadTrashFromDisk() {
    let payload
    try {
      payload = readJson(TRASH_FILE)
    } catch {
      payload = null
    }
    if (payload === undefined) {
      store.trash = []
      return
    }
    if (!isPlainObject(payload) || !Array.isArray(payload.items)) {
      const backup = `${TRASH_FILE}.corrupt-${Date.now()}.json`
      try { renameSync(TRASH_FILE, backup) } catch { /* 留档失败不阻塞 */ }
      log(ctx, `trash.json was unreadable; moved it to ${backup}`)
      store.trash = []
      writeJsonAtomic(TRASH_FILE, { version: STORE_VERSION, items: [] })
      return
    }
    store.trash = payload.items
      .filter((entry) => isPlainObject(entry) && isPlainObject(entry.task) && typeof entry.task.id === 'string')
      .map((entry) => ({ task: entry.task, deletedAt: typeof entry.deletedAt === 'string' ? entry.deletedAt : nowIso() }))
  }
  const store = {
    items: [],
    trash: [],
    load() {
      loadFromDisk()
      loadTrashFromDisk()
      tasksStamp = fileStamp(TASKS_FILE)
      trashStamp = fileStamp(TRASH_FILE)
    },
    /** 文件被外部改过才重载；没改就用内存数据，不反复读盘。返回是否发生了重载。 */
    refresh() {
      if (fileStamp(TASKS_FILE) !== tasksStamp || fileStamp(TRASH_FILE) !== trashStamp) {
        store.load()
        return true
      }
      return false
    },
    read() {
      return clone(store.items)
    },
    persist() {
      writeJsonAtomic(TASKS_FILE, { version: STORE_VERSION, tasks: store.items })
      tasksStamp = fileStamp(TASKS_FILE)
    },
    persistTrash() {
      writeJsonAtomic(TRASH_FILE, { version: STORE_VERSION, items: store.trash })
      trashStamp = fileStamp(TRASH_FILE)
    },
  }
  store.load()
  return store
}

/**
 * 生成一张便签。所有可选字段留空时就是普通便签：
 * workspaceId / planStartAt / planEndAt 为 null，attachments 为空数组。
 */
function buildTask(input = {}, overrides = {}) {
  const createdAt = overrides.createdAt ?? nowIso()
  return {
    id: overrides.id ?? `todo_${randomUUID().replace(/-/g, '').slice(0, 10)}`,
    title: textField(input.title, 'title', MAX_TITLE, true),
    note: textField(input.note, 'note', MAX_NOTE) ?? '',
    status: input.status === undefined || input.status === null ? 'planned' : statusField(input.status),
    workspaceId: textField(input.workspaceId, 'workspaceId', 200) ?? null,
    sessionId: textField(input.sessionId, 'sessionId', 200) ?? null,
    planStartAt: isoField(input.planStartAt, 'planStartAt'),
    planEndAt: isoField(input.planEndAt, 'planEndAt'),
    attachments: normalizeAttachments(input.attachments),
    labels: normalizeLabels(input.labels),
    parentId: textField(input.parentId, 'parentId', 80) ?? null,
    archived: input.archived === true,
    color: colorField(input.color),
    x: positionField(input.x, 'x'),
    y: positionField(input.y, 'y'),
    createdAt,
    updatedAt: nowIso(),
  }
}

function createOperations(ctx, store, configRef, syncTools, wdRef) {
  // 变更版本号与实时订阅：Agent / 面板写操作立刻广播，外部直写文件在有订阅者时自动检测并推送。
  let rev = 1
  let currentSource = 'panel'
  const changeListeners = new Set()
  let externalWatchTimer = null

  function emitChange(reason, ids = [], source = currentSource) {
    rev += 1
    const event = {
      rev,
      reason,
      source,
      ids: Array.isArray(ids) ? ids.filter((id) => typeof id === 'string' && id !== '') : [],
      at: nowIso(),
    }
    for (const listener of [...changeListeners]) {
      try { listener(event) } catch { /* 单个订阅者异常不影响其他订阅者 */ }
    }
  }

  function runWithSource(source, fn) {
    const prev = currentSource
    currentSource = source
    try {
      return fn()
    } finally {
      currentSource = prev
    }
  }

  function syncExternal() {
    if (store.refresh()) emitChange('external', [], 'external')
  }

  function subscribe(listener) {
    if (typeof listener !== 'function') return () => {}
    changeListeners.add(listener)
    if (changeListeners.size === 1 && externalWatchTimer === null) {
      externalWatchTimer = setInterval(() => {
        try { syncExternal() } catch { /* 外部探测失败不中断订阅 */ }
      }, 2000)
      if (typeof externalWatchTimer.unref === 'function') externalWatchTimer.unref()
    }
    let active = true
    return () => {
      if (!active) return
      active = false
      changeListeners.delete(listener)
      if (changeListeners.size === 0 && externalWatchTimer !== null) {
        clearInterval(externalWatchTimer)
        externalWatchTimer = null
      }
    }
  }

  /** 父→子级联：父状态改变时所有后代跟随同一状态（带环检测防死递归）。 */
  function cascadeStatus(task, now, visited = new Set()) {
    visited.add(task.id)
    for (const child of store.items) {
      if (child.parentId === task.id && !visited.has(child.id)) {
        if (child.status !== task.status) {
          child.status = task.status
          child.updatedAt = now
        }
        cascadeStatus(child, now, visited)
      }
    }
  }
  /** 子规划⇒父规划：向上回溯把祖先强制为规划中（子完成不推父完成；带环检测防死循环）。 */
  function floorParentPlanned(task, now) {
    const visited = new Set([task.id])
    let pid = task.parentId
    while (pid && !visited.has(pid)) {
      visited.add(pid)
      const parent = store.items.find((t) => t.id === pid)
      if (!parent) break
      if (parent.status !== 'planned') {
        parent.status = 'planned'
        parent.updatedAt = now
      }
      pid = parent.parentId
    }
  }

  function canonicalFilePath(filePath) {
    const resolved = resolve(filePath)
    return process.platform === 'win32' ? resolved.toLowerCase() : resolved
  }

  /** 校验路径/链接是否已登记在任意现有便签的附件中，阻断任意本地文件读取或启动。 */
  function isRegisteredAttachment(target, requiredKind) {
    const wantFile = requiredKind === 'file'
    const normalizedTarget = wantFile && isAbsolute(target) ? canonicalFilePath(target) : target
    for (const task of store.items) {
      if (!Array.isArray(task.attachments)) continue
      for (const att of task.attachments) {
        if (!att || typeof att.path !== 'string') continue
        const kind = att.kind === 'link' || /^https?:\/\//i.test(att.path) ? 'link' : 'file'
        if (requiredKind && kind !== requiredKind) continue
        if (kind === 'link') {
          if (att.path.trim() === target) return true
        } else if (isAbsolute(att.path) && isAbsolute(target)) {
          if (canonicalFilePath(att.path) === normalizedTarget) return true
        }
      }
    }
    return false
  }

  function resolveWorkspace(workspaceId) {
    if (!workspaceId) return null
    const found = workspaceOptions(ctx).find((item) => item.id === workspaceId)
    return found ? found.title : '(removed workspace)'
  }

  function describe(task, verbose = false) {
    const parts = [task.archived ? `${task.status} -> archived` : task.status]
    if (task.workspaceId) parts.push(`workspace ${resolveWorkspace(task.workspaceId)}`)
    if (task.sessionId) parts.push(`session ${task.sessionId}`)
    const start = task.planStartAt ? `start ${shortWhen(task.planStartAt)}` : ''
    const end = task.planEndAt ? `end ${shortWhen(task.planEndAt)}` : ''
    if (start || end) parts.push([start, end].filter(Boolean).join(' -> '))
    if (task.attachments.length > 0) parts.push(`${task.attachments.length} attachment(s)`)
    const labelEntries = Object.entries(task.labels || {})
    if (labelEntries.length > 0) parts.push(`labels ${labelEntries.slice(0, 4).map(([k, v]) => `${k}=${v}`).join(', ')}${labelEntries.length > 4 ? ', …' : ''}`)
    const children = store.items.filter((item) => item.parentId === task.id).length
    if (children > 0) parts.push(`${children} subtask(s)`)
    if (!task.workspaceId && !task.sessionId && !start && !end && task.attachments.length === 0 && children === 0) {
      parts.push('plain note, no optional fields')
    }
    if (task.note) parts.push('has body text')
    const line = `- [${task.id}] ${task.title} — ${parts.join(' · ')}`
    const warning = timeWarning(task)
    const lines = [warning ? `${line}\n  warning: ${warning}` : line]
    if (verbose) {
      if (task.note) lines.push(`  body: ${task.note.replace(/\n/g, '\n  ')}`)
      for (const att of task.attachments) {
        lines.push(`  attachment [${att.id}] ${att.name} :: ${att.path}${att.missing ? ' (missing)' : ''}`)
      }
    }
    return lines.join('\n')
  }

  function snapshotConfig() {
    return { llmTools: configRef.current.llmTools === true, remind: normalizeRemind(configRef.current.remind), labelDefs: normalizeLabelDefs(configRef.current.labelDefs) }
  }

  /** 新建便签没有位置时，按当前数量落一个网格位。 */
  function placeNewTask(task) {
    if (task.x !== null && task.y !== null) return
    const position = defaultPosition(store.items.length)
    task.x = position.x
    task.y = position.y
  }

  function filterTasks(options = {}) {
    const status = typeof options.status === 'string' ? options.status : 'pending'
    const wanted = status === 'pending'
      ? PENDING
      : status === 'all'
        ? STATUSES
        : [statusField(status)]
    const archivedMode = options.archived === 'only' ? 'only' : options.archived === 'include' ? 'include' : 'exclude'
    const labelFilter = typeof options.label === 'string' ? options.label.trim() : ''
    const labelEq = labelFilter.indexOf('=')
    const labelKey = labelEq >= 0 ? labelFilter.slice(0, labelEq).trim() : labelFilter
    const labelVal = labelEq >= 0 ? labelFilter.slice(labelEq + 1).trim() : null
    const matchLabel = (task) => {
      if (!labelKey) return true
      const labels = task.labels || {}
      if (!Object.prototype.hasOwnProperty.call(labels, labelKey)) return false
      if (labelVal === null) return true
      const actual = String(labels[labelKey])
      // 值以 / 结尾 = 前缀匹配（所属关系：平台/ 命中 平台/客户端api）
      if (labelVal.endsWith('/')) return actual.startsWith(labelVal)
      return actual === labelVal
    }
    const query = typeof options.query === 'string' ? options.query.trim().toLowerCase() : ''
    const workspace = typeof options.workspace === 'string' ? options.workspace.trim().toLowerCase() : ''
    const session = typeof options.session === 'string' ? options.session.trim().toLowerCase() : ''
    const workspaces = workspaceOptions(ctx)
    const matchWorkspace = (task) => {
      if (!workspace) return true
      if (!task.workspaceId) return false
      if (task.workspaceId.toLowerCase() === workspace) return true
      const found = workspaces.find((item) => item.id === task.workspaceId)
      return found ? found.title.toLowerCase().includes(workspace) : false
    }
    const matchSession = (task) => {
      if (!session) return true
      if (!task.sessionId) return false
      return task.sessionId.toLowerCase().includes(session)
    }
    const limit = Number.isFinite(options.limit) ? Math.max(1, Math.min(50, Math.floor(options.limit))) : 20
    const offset = Number.isFinite(options.offset) ? Math.max(0, Math.floor(options.offset)) : 0
    const filtered = store.items
      .filter((task) => wanted.indexOf(task.status) >= 0)
      .filter((task) => (archivedMode === 'include' ? true : archivedMode === 'only' ? task.archived === true : task.archived !== true))
      .filter(matchLabel)
      .filter(matchWorkspace)
      .filter(matchSession)
      .filter((task) => !query || task.title.toLowerCase().includes(query) || task.note.toLowerCase().includes(query))
      .sort((left, right) => {
        // 先按状态分组（规划中→进行中→已完成→已撤销），组内最近改过的在前。
        const leftRank = STATUSES.indexOf(left.status)
        const rightRank = STATUSES.indexOf(right.status)
        if (leftRank !== rightRank) return leftRank - rightRank
        return String(right.updatedAt).localeCompare(String(left.updatedAt))
      })
    return { tasks: filtered.slice(offset, offset + limit), matched: filtered.length }
  }

  const operations = {
    state() {
      const tasks = store.read()
      return {
        version: PLUGIN_VERSION,
        rev,
        tasks,
        config: snapshotConfig(),
        statuses: STATUSES.slice(),
        pending: tasks.filter((task) => PENDING.indexOf(task.status) >= 0 && task.archived !== true && !task.parentId).length,
        trashCount: store.trash.length,
        workspaces: workspaceOptions(ctx),
        storage: { dataDir: DATA_DIR, tasksFile: TASKS_FILE, configFile: CONFIG_FILE },
      }
    },

    config() {
      return { ...snapshotConfig(), configFile: CONFIG_FILE }
    },

    updateConfig(body = {}) {
      if (!isPlainObject(body)) throw userError('config payload must be an object', 400, 'CONFIG_INVALID')
      if (has(body, 'llmTools')) {
        if (typeof body.llmTools !== 'boolean') throw userError('llmTools must be a boolean', 400, 'CONFIG_INVALID')
        configRef.current = { ...configRef.current, llmTools: body.llmTools }
        writeJsonAtomic(CONFIG_FILE, { llmTools: configRef.current.llmTools, remind: configRef.current.remind, labelDefs: configRef.current.labelDefs })
        syncTools(configRef.current.llmTools)
        log(ctx, `LLM tools ${configRef.current.llmTools ? 'enabled' : 'disabled'} from settings`)
      }
      if (has(body, 'remind')) {
        configRef.current = {
          ...configRef.current,
          remind: normalizeRemind({ ...configRef.current.remind, ...(isPlainObject(body.remind) ? body.remind : {}) }),
        }
        writeJsonAtomic(CONFIG_FILE, { llmTools: configRef.current.llmTools, remind: configRef.current.remind, labelDefs: configRef.current.labelDefs })
      }
      if (has(body, 'labelDefs')) {
        configRef.current = { ...configRef.current, labelDefs: normalizeLabelDefs(body.labelDefs) }
        writeJsonAtomic(CONFIG_FILE, { llmTools: configRef.current.llmTools, remind: configRef.current.remind, labelDefs: configRef.current.labelDefs })
      }
      if (has(body, 'llmTools') || has(body, 'remind') || has(body, 'labelDefs')) emitChange('config')
      return { ...snapshotConfig(), configFile: CONFIG_FILE }
    },

    /** 附件预览取文件（base64 + content-type），仅限已登记的本地附件，限 5MB、白名单类型。 */
    serveFile(path) {
      const target = textField(path, 'path', 1000, true)
      if (!isAbsolute(target) || !isRegisteredAttachment(target, 'file')) {
        throw userError('attachment not found', 404, 'NOT_FOUND')
      }
      if (!existsSync(target)) throw userError(`file not found: ${target}`, 404, 'NOT_FOUND')
      const stat = statSync(target)
      if (!stat.isFile()) throw userError('not a file', 400, 'INVALID')
      if (stat.size > 5 * 1024 * 1024) throw userError('file too large to preview (5MB max)', 413, 'TOO_LARGE')
      const ext = ((target.match(/\.([a-z0-9]+)$/i) || [])[1] || '').toLowerCase()
      const types = {
        png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
        webp: 'image/webp', svg: 'image/svg+xml', md: 'text/markdown', markdown: 'text/markdown', txt: 'text/plain',
      }
      const contentType = types[ext]
      if (!contentType) throw userError('unsupported preview type', 415, 'UNSUPPORTED')
      return { name: basename(target), contentType, base64: readFileSync(target).toString('base64') }
    },

    list(options = {}) {
      const { tasks, matched } = filterTasks(options)
      const offset = Number.isFinite(options.offset) ? Math.max(0, Math.floor(options.offset)) : 0
      return { tasks, matched, total: store.items.length, offset }
    },

    create(body = {}) {
      if (!isPlainObject(body)) throw userError('task payload must be an object')
      assertLabelKeys(body.labels)
      if (store.items.length >= MAX_TASKS) throw userError(`the wall already holds ${MAX_TASKS} notes`, 409, 'WALL_FULL')
      const task = buildTask(body)
      placeNewTask(task)
      store.items.push(task)
      if (task.parentId && task.status === 'planned') floorParentPlanned(task, nowIso())
      store.persist()
      emitChange('create', [task.id])
      return { task: clone(task), warning: timeWarning(task) }
    },

    update(body = {}) {
      if (!isPlainObject(body)) throw userError('task payload must be an object')
      const id = textField(body.id, 'id', 80, true)
      const patch = isPlainObject(body.patch) ? body.patch : {}
      const index = store.items.findIndex((task) => task.id === id)
      if (index < 0) throw userError(`no task with id ${id}`, 404, 'NOT_FOUND')
      const task = { ...store.items[index] }

      if (has(patch, 'title')) task.title = textField(patch.title, 'title', MAX_TITLE, true)
      if (has(patch, 'note')) task.note = textField(patch.note, 'note', MAX_NOTE) ?? ''
      if (has(patch, 'status')) task.status = statusField(patch.status)
      if (has(patch, 'archived')) task.archived = patch.archived === true
      if (has(patch, 'labels')) { assertLabelKeys(patch.labels); task.labels = normalizeLabels(patch.labels) }
      if (has(patch, 'color')) task.color = colorField(patch.color)
      if (has(patch, 'x')) task.x = positionField(patch.x, 'x') ?? task.x
      if (has(patch, 'y')) task.y = positionField(patch.y, 'y') ?? task.y
      if (has(patch, 'workspaceId')) task.workspaceId = textField(patch.workspaceId, 'workspaceId', 200) ?? null
      if (has(patch, 'sessionId')) task.sessionId = textField(patch.sessionId, 'sessionId', 200) ?? null
      if (has(patch, 'planStartAt')) task.planStartAt = isoField(patch.planStartAt, 'planStartAt')
      if (has(patch, 'planEndAt')) task.planEndAt = isoField(patch.planEndAt, 'planEndAt')

      // 显式清空：面板把被清空的字段名放在 clear 里，模型也可以这么做。
      for (const field of stringList(patch.clear, 'clear')) {
        if (field === 'note') task.note = ''
        else if (field === 'workspaceId') task.workspaceId = null
        else if (field === 'sessionId') task.sessionId = null
        else if (field === 'planStartAt') task.planStartAt = null
        else if (field === 'planEndAt') task.planEndAt = null
        else if (field === 'attachments') task.attachments = []
        else throw userError(`clear does not accept "${field}"`)
      }

      if (has(patch, 'addAttachments')) {
        const added = normalizeAttachments(patch.addAttachments, 'addAttachments')
        if (task.attachments.length + added.length > MAX_ATTACHMENTS) {
          throw userError(`at most ${MAX_ATTACHMENTS} attachments per note`, 400, 'ATTACHMENTS_LIMIT')
        }
        task.attachments = task.attachments.concat(added)
      }
      if (has(patch, 'removeAttachments')) {
        const removed = new Set(stringList(patch.removeAttachments, 'removeAttachments'))
        task.attachments = task.attachments.filter((entry) => !removed.has(entry.id))
      }
      if (has(patch, 'attachments')) {
        task.attachments = normalizeAttachments(patch.attachments)
      }

      const now = nowIso()
      if (has(patch, 'status')) {
        cascadeStatus(task, now)
        if (task.status === 'planned' && task.parentId) floorParentPlanned(task, now)
      }
      task.updatedAt = now
      store.items[index] = task
      store.persist()
      emitChange('update', [task.id])
      return { task: clone(task), warning: timeWarning(task) }
    },

    /**
     * 批量保存墙上的摆放位置（拖动、整理都走这里）。
     * positions: [{ id, x, y }]，一次调用只写一次盘。
     */
    arrange(body = {}) {
      if (!isPlainObject(body)) throw userError('arrange payload must be an object')
      const positions = Array.isArray(body.positions) ? body.positions : null
      if (positions === null || positions.length === 0) {
        throw userError('positions must contain at least one entry', 400, 'POSITION_INVALID')
      }
      if (positions.length > MAX_TASKS) {
        throw userError(`at most ${MAX_TASKS} positions per call`, 400, 'POSITION_INVALID')
      }
      const byId = new Map(store.items.map((task) => [task.id, task]))
      const updates = []
      for (const entry of positions) {
        if (!isPlainObject(entry)) throw userError('each position must be an object', 400, 'POSITION_INVALID')
        const id = textField(entry.id, 'id', 80, true)
        if (!byId.has(id)) throw userError(`no task with id ${id}`, 404, 'NOT_FOUND')
        const x = positionField(entry.x, 'x')
        const y = positionField(entry.y, 'y')
        if (x === null || y === null) throw userError('x and y are required for every position', 400, 'POSITION_INVALID')
        updates.push({ task: byId.get(id), x, y })
      }
      const now = nowIso()
      for (const update of updates) {
        update.task.x = update.x
        update.task.y = update.y
        update.task.updatedAt = now
      }
      store.persist()
      emitChange('arrange', updates.map((u) => u.task.id))
      return { count: updates.length }
    },

    remove(body = {}) {
      if (!isPlainObject(body)) throw userError('delete payload must be an object')
      const id = textField(body.id, 'id', 80, true)
      const index = store.items.findIndex((task) => task.id === id)
      if (index < 0) throw userError(`no task with id ${id}`, 404, 'NOT_FOUND')
      const [removed] = store.items.splice(index, 1)
      // 子任务不跟着消失：只解除父子关系，避免误删一片。
      let detached = 0
      for (const task of store.items) {
        if (task.parentId === id) {
          task.parentId = null
          task.updatedAt = nowIso()
          detached += 1
        }
      }
      store.persist()
      store.trash.unshift({ task: removed, deletedAt: nowIso() })
      if (store.trash.length > TRASH_MAX) store.trash.length = TRASH_MAX
      store.persistTrash()
      emitChange('remove', [id])
      return { id, title: removed.title, detached }
    },

    /** 从回收站恢复一张便签。 */
    restore(body = {}) {
      if (!isPlainObject(body)) throw userError('restore payload must be an object')
      const id = textField(body.id, 'id', 80, true)
      const index = store.trash.findIndex((entry) => entry.task.id === id)
      if (index < 0) throw userError(`no trashed task with id ${id}`, 404, 'NOT_FOUND')
      const [entry] = store.trash.splice(index, 1)
      const task = entry.task
      task.updatedAt = nowIso()
      store.items.push(task)
      placeNewTask(task)
      store.persist()
      store.persistTrash()
      emitChange('restore', [task.id])
      return { task: clone(task) }
    },

    trash() {
      return { items: clone(store.trash), max: TRASH_MAX }
    },

    emptyTrash() {
      const count = store.trash.length
      store.trash = []
      store.persistTrash()
      if (count > 0) emitChange('emptyTrash')
      return { count }
    },

    /** 真归档：独立于状态的 archived 标记，批量置位。 */
    archive(body = {}) {
      if (!isPlainObject(body)) throw userError('archive payload must be an object')
      const ids = Array.isArray(body.ids) ? body.ids : null
      if (ids === null || ids.length === 0) throw userError('ids must contain at least one id', 400, 'IDS_INVALID')
      if (ids.length > 50) throw userError('archive at most 50 notes at a time', 400, 'IDS_INVALID')
      let count = 0
      const now = nowIso()
      for (const id of ids) {
        const task = store.items.find((item) => item.id === id)
        if (!task || task.archived) continue
        task.archived = true
        task.updatedAt = now
        count += 1
      }
      store.persist()
      if (count > 0) emitChange('archive', ids)
      return { count }
    },

    unarchive(body = {}) {
      if (!isPlainObject(body)) throw userError('unarchive payload must be an object')
      const ids = Array.isArray(body.ids) ? body.ids : null
      if (ids === null || ids.length === 0) throw userError('ids must contain at least one id', 400, 'IDS_INVALID')
      if (ids.length > 50) throw userError('unarchive at most 50 notes at a time', 400, 'IDS_INVALID')
      let count = 0
      const now = nowIso()
      for (const id of ids) {
        const task = store.items.find((item) => item.id === id)
        if (!task || !task.archived) continue
        task.archived = false
        task.updatedAt = now
        count += 1
      }
      store.persist()
      if (count > 0) emitChange('unarchive', ids)
      return { count }
    },

    /** 导出整面墙（备份）。 */
    exportWall() {
      return { version: STORE_VERSION, exportedAt: nowIso(), tasks: store.read(), labelDefs: normalizeLabelDefs(configRef.current.labelDefs) }
    },

    /** 导入备份：merge 只补不存在的 id；replace 整墙替换（调用方需先确认）。 */
    importWall(body = {}) {
      if (!isPlainObject(body)) throw userError('import payload must be an object')
      const mode = body.mode === 'replace' ? 'replace' : 'merge'
      const raw = Array.isArray(body.tasks) ? body.tasks : null
      if (raw === null) throw userError('tasks must be an array', 400, 'IMPORT_INVALID')
      const imported = []
      for (const entry of raw) {
        if (!isPlainObject(entry) || typeof entry.title !== 'string' || entry.title.trim() === '') continue
        const task = buildTask(entry, {
          id: typeof entry.id === 'string' && entry.id !== '' ? entry.id : undefined,
          createdAt: typeof entry.createdAt === 'string' ? entry.createdAt : undefined,
        })
        imported.push(task)
      }
      let added = 0
      let skipped = 0
      if (mode === 'replace') {
        const deduped = []
        const seen = new Set()
        for (const task of imported) {
          if (seen.has(task.id)) { skipped += 1; continue }
          seen.add(task.id)
          deduped.push(task)
        }
        if (deduped.length > MAX_TASKS) throw userError(`the wall cannot hold more than ${MAX_TASKS} notes`, 409, 'WALL_FULL')
        store.items = []
        for (const task of deduped) {
          placeNewTask(task)
          store.items.push(task)
        }
        added = deduped.length
      } else {
        const present = new Set(store.items.map((task) => task.id))
        const toAdd = []
        for (const task of imported) {
          if (present.has(task.id)) { skipped += 1; continue }
          present.add(task.id)
          toAdd.push(task)
        }
        if (store.items.length + toAdd.length > MAX_TASKS) throw userError(`the wall already holds ${MAX_TASKS} notes`, 409, 'WALL_FULL')
        for (const task of toAdd) {
          placeNewTask(task)
          store.items.push(task)
        }
        added = toAdd.length
      }
      if (isPlainObject(body.labelDefs)) {
        const incoming = normalizeLabelDefs(body.labelDefs)
        if (mode === 'replace') {
          configRef.current = { ...configRef.current, labelDefs: incoming }
        } else {
          const merged = { ...normalizeLabelDefs(configRef.current.labelDefs) }
          for (const [k, vals] of Object.entries(incoming)) {
            merged[k] = [...new Set([...(merged[k] || []), ...vals])].slice(0, 20)
          }
          configRef.current = { ...configRef.current, labelDefs: merged }
        }
        writeJsonAtomic(CONFIG_FILE, { llmTools: configRef.current.llmTools, remind: configRef.current.remind, labelDefs: configRef.current.labelDefs })
      }
      store.persist()
      emitChange('import')
      return { mode, added, skipped, total: store.items.length }
    },

    /** 标签注册表 + 实际在用键值计数，供查询接口与 UI 下拉使用。 */
    labels() {
      const inUse = {}
      for (const task of store.read()) {
        for (const [k, v] of Object.entries(task.labels || {})) {
          if (!inUse[k]) inUse[k] = {}
          inUse[k][v] = (inUse[k][v] || 0) + 1
        }
      }
      return { defs: normalizeLabelDefs(configRef.current.labelDefs), inUse }
    },

    /** 概览计数：活跃/归档/逾期/临期/回收站。 */
    stats() {
      const tasks = store.read()
      const now = Date.now()
      const leadMs = normalizeRemind(configRef.current.remind).leadMinutes * 60000
      const byStatus = {}
      for (const s of STATUSES) byStatus[s] = 0
      let archived = 0
      let overdue = 0
      let dueSoon = 0
      for (const task of tasks) {
        if (task.archived) { archived += 1; continue }
        if (task.parentId) continue
        byStatus[task.status] += 1
        if (PENDING.indexOf(task.status) >= 0 && task.planEndAt) {
          const end = new Date(task.planEndAt).getTime()
          if (!Number.isNaN(end)) {
            if (end < now) overdue += 1
            else if (end - now <= leadMs) dueSoon += 1
          }
        }
      }
      return {
        total: tasks.length,
        archived,
        byStatus,
        pending: byStatus.planned + byStatus.active,
        overdue,
        dueSoon,
        trash: store.trash.length,
      }
    },

    /** 复制便签（含附件/时间/工作区），落位偏移，不归档。 */
    duplicate(body = {}) {
      if (!isPlainObject(body)) throw userError('duplicate payload must be an object')
      const source = store.items.find((item) => item.id === body.id)
      if (!source) throw userError('note not found', 404, 'NOT_FOUND')
      if (store.items.length >= MAX_TASKS) throw userError(`the wall cannot hold more than ${MAX_TASKS} notes`, 409, 'WALL_FULL')
      const suffix = ' (副本)'
      const baseTitle = source.title.length + suffix.length > MAX_TITLE
        ? source.title.slice(0, MAX_TITLE - suffix.length).trimEnd()
        : source.title
      const copy = buildTask({ ...source, title: `${baseTitle}${suffix}` }, { id: undefined, createdAt: nowIso() })
      copy.archived = false
      copy.x = (source.x ?? 24) + 24
      copy.y = (source.y ?? 24) + 24
      store.items.push(copy)
      store.persist()
      emitChange('duplicate', [copy.id])
      return { task: clone(copy) }
    },

    /** 延期：把预计结束时间往后推 N 天（无结束时间则从当前起算）。 */
    postpone(body = {}) {
      if (!isPlainObject(body)) throw userError('postpone payload must be an object')
      const task = store.items.find((item) => item.id === body.id)
      if (!task) throw userError('note not found', 404, 'NOT_FOUND')
      const days = Number.isFinite(body.days) ? Math.max(1, Math.min(365, Math.floor(body.days))) : 1
      const base = task.planEndAt ? new Date(task.planEndAt).getTime() : NaN
      const from = Number.isNaN(base) ? Date.now() : base
      task.planEndAt = new Date(from + days * 86400000).toISOString()
      task.updatedAt = nowIso()
      store.persist()
      emitChange('postpone', [task.id])
      return { task: clone(task), days }
    },

    /** 导出文本：json / md / csv，供 LLM 工具直接取回。 */
    exportText(format) {
      const fmt = format === 'md' || format === 'csv' ? format : 'json'
      const data = { version: STORE_VERSION, exportedAt: nowIso(), tasks: store.read(), labelDefs: normalizeLabelDefs(configRef.current.labelDefs) }
      if (fmt === 'json') return { format: fmt, text: JSON.stringify(data, null, 2) }
      if (fmt === 'md') {
        const lines = ['# Sticky Wall', '']
        for (const s of STATUSES) {
          const items = data.tasks.filter((t) => t.status === s)
          if (items.length === 0) continue
          lines.push(`## ${s}`, '')
          for (const t of items) {
            lines.push(`- [${t.id}] ${t.title}${t.archived ? ' (archived)' : ''}`)
            if (t.note) lines.push(`  ${t.note.replace(/\n/g, '\n  ')}`)
          }
          lines.push('')
        }
        return { format: fmt, text: lines.join('\n') }
      }
      const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
      const rows = [['id', 'title', 'status', 'archived', 'workspaceId', 'sessionId', 'planStartAt', 'planEndAt', 'note'].join(',')]
      for (const t of data.tasks) {
        rows.push([t.id, t.title, t.status, t.archived, t.workspaceId, t.sessionId, t.planStartAt, t.planEndAt, t.note].map(esc).join(','))
      }
      return { format: fmt, text: rows.join('\n') }
    },

    /** 批量改状态/工作区/时间/纸色；先全量校验再落盘，避免中途抛错污染内存。 */
    bulkUpdate(body = {}) {
      if (!isPlainObject(body)) throw userError('bulk payload must be an object')
      const ids = Array.isArray(body.ids) ? body.ids : null
      if (ids === null || ids.length === 0) throw userError('ids must contain at least one id', 400, 'IDS_INVALID')
      if (ids.length > 50) throw userError('bulk update at most 50 notes at a time', 400, 'IDS_INVALID')
      const patch = isPlainObject(body.patch) ? body.patch : {}

      const hasStatus = has(patch, 'status')
      const hasArchived = has(patch, 'archived')
      const hasLabels = has(patch, 'labels')
      const hasColor = has(patch, 'color')
      const hasWorkspace = has(patch, 'workspaceId')
      const hasSession = has(patch, 'sessionId')
      const hasStart = has(patch, 'planStartAt')
      const hasEnd = has(patch, 'planEndAt')

      const nextStatus = hasStatus ? statusField(patch.status) : undefined
      const nextArchived = hasArchived ? patch.archived === true : undefined
      if (hasLabels) assertLabelKeys(patch.labels)
      const nextLabels = hasLabels ? normalizeLabels(patch.labels) : undefined
      const nextColor = hasColor ? colorField(patch.color) : undefined
      const nextWorkspace = hasWorkspace ? (textField(patch.workspaceId, 'workspaceId', 200) ?? null) : undefined
      const nextSession = hasSession ? (textField(patch.sessionId, 'sessionId', 200) ?? null) : undefined
      const nextStart = hasStart ? isoField(patch.planStartAt, 'planStartAt') : undefined
      const nextEnd = hasEnd ? isoField(patch.planEndAt, 'planEndAt') : undefined

      const updated = []
      const failed = []
      const now = nowIso()
      for (const id of ids) {
        const task = store.items.find((item) => item.id === id)
        if (!task) { failed.push(id); continue }
        if (hasStatus) {
          task.status = nextStatus
          cascadeStatus(task, now)
          if (task.status === 'planned' && task.parentId) floorParentPlanned(task, now)
        }
        if (hasArchived) task.archived = nextArchived
        if (hasLabels) task.labels = { ...nextLabels }
        if (hasColor) task.color = nextColor
        if (hasWorkspace) task.workspaceId = nextWorkspace
        if (hasSession) task.sessionId = nextSession
        if (hasStart) task.planStartAt = nextStart
        if (hasEnd) task.planEndAt = nextEnd
        task.updatedAt = now
        updated.push(id)
      }
      store.persist()
      if (updated.length > 0) emitChange('bulkUpdate', updated)
      return { updated: updated.length, failed }
    },

    /** 按列数把活跃墙主便签码齐（排除归档与子任务，避免空洞）。 */
    arrangeGrid(body = {}) {
      const columns = Number.isFinite(body.columns) ? Math.max(1, Math.min(12, Math.floor(body.columns))) : GRID_COLUMNS
      const ordered = store.items
        .filter((task) => !task.archived && !task.parentId)
        .sort((left, right) => {
          const leftRank = STATUSES.indexOf(left.status)
          const rightRank = STATUSES.indexOf(right.status)
          if (leftRank !== rightRank) return leftRank - rightRank
          return String(right.updatedAt).localeCompare(String(left.updatedAt))
        })
      const positions = ordered.map((task, index) => ({
        id: task.id,
        x: 24 + (index % columns) * GRID_STEP_X,
        y: 24 + Math.floor(index / columns) * GRID_STEP_Y,
      }))
      if (positions.length === 0) return { count: 0 }
      return operations.arrange({ positions })
    },

    /**
     * 把一张便签拆成多张子便签。子便签默认继承父便签的工作区与状态；
     * 先全量校验构建，再一次性写入，避免中途失败污染内存。
     */
    split(body = {}) {
      if (!isPlainObject(body)) throw userError('split payload must be an object')
      const id = textField(body.id, 'id', 80, true)
      const index = store.items.findIndex((task) => task.id === id)
      if (index < 0) throw userError(`no task with id ${id}`, 404, 'NOT_FOUND')
      const parent = store.items[index]
      const entries = Array.isArray(body.subtasks) ? body.subtasks : []
      if (entries.length === 0) throw userError('subtasks must contain at least one title', 400, 'SUBTASKS_INVALID')
      if (entries.length > MAX_SPLIT) throw userError(`split at most ${MAX_SPLIT} subtasks at a time`, 400, 'SUBTASKS_INVALID')
      if (store.items.length + entries.length > MAX_TASKS) throw userError(`the wall cannot hold more than ${MAX_TASKS} notes`, 409, 'WALL_FULL')

      const inheritWorkspace = body.inheritWorkspace !== false
      const inheritSession = body.inheritSession !== false
      const promoteParent = body.markParentActive === true && parent.status !== 'done' && parent.status !== 'cancelled'
      const defaultStatus = body.status === undefined || body.status === null
        ? (promoteParent ? 'active' : parent.status)
        : statusField(body.status)

      const created = []
      for (const entry of entries) {
        const source = typeof entry === 'string' ? { title: entry } : entry
        if (!isPlainObject(source)) throw userError('each subtask must be a title string or an object')
        const task = buildTask({
          title: source.title,
          note: source.note ?? body.note,
          status: source.status ?? defaultStatus,
          workspaceId: source.workspaceId ?? (inheritWorkspace ? parent.workspaceId : undefined),
          sessionId: source.sessionId ?? (inheritSession ? parent.sessionId : undefined),
          planStartAt: source.planStartAt,
          planEndAt: source.planEndAt,
          parentId: parent.id,
        })
        created.push(task)
      }

      const now = nowIso()
      for (const task of created) {
        placeNewTask(task)
        store.items.push(task)
      }
      if (promoteParent && parent.status !== 'active') {
        parent.status = 'active'
        parent.updatedAt = now
      }
      const plannedChild = created.find((c) => c.status === 'planned')
      if (plannedChild) floorParentPlanned(plannedChild, now)
      store.persist()
      emitChange('split', [parent.id, ...created.map((t) => t.id)])
      return { parent: clone(parent), created: created.map(clone), warning: timeWarning(parent) }
    },

    /** 用系统默认程序打开已登记的附件（文件）或默认浏览器打开链接。 */
    open(body = {}) {
      if (!isPlainObject(body)) throw userError('open payload must be an object')
      const target = textField(body.path, 'path', 1000, true)
      if (/[\r\n\0]/.test(target)) throw userError('attachment path is invalid', 400, 'ATTACHMENT_INVALID')
      const isLink = /^https?:\/\//i.test(target)
      if (!isRegisteredAttachment(target, isLink ? 'link' : 'file')) {
        throw userError(`attachment not found: ${target}`, 404, 'NOT_FOUND')
      }
      if (isLink) {
        let parsed
        try { parsed = new URL(target) } catch { throw userError('attachment link is invalid', 400, 'ATTACHMENT_INVALID') }
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          throw userError('only http and https links can be opened', 400, 'ATTACHMENT_INVALID')
        }
      } else {
        if (!isAbsolute(target)) throw userError('attachment path must be absolute', 400, 'ATTACHMENT_INVALID')
        const ext = extname(target).toLowerCase()
        if (BLOCKED_OPEN_EXTS.has(ext)) {
          throw userError(`executable attachments (${ext}) cannot be opened directly`, 400, 'ATTACHMENT_INVALID')
        }
        if (!existsSync(target)) throw userError(`attachment not found: ${target}`, 404, 'NOT_FOUND')
        const stat = statSync(target)
        if (!stat.isFile()) throw userError('attachment is not a file', 400, 'ATTACHMENT_INVALID')
      }
      try {
        const platform = process.platform
        const child = platform === 'win32'
          ? spawn(
            'powershell.exe',
            ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', 'Start-Process -FilePath $env:DSH_OPEN_TARGET'],
            { detached: true, stdio: 'ignore', windowsHide: true, env: { ...process.env, DSH_OPEN_TARGET: target } },
          )
          : platform === 'darwin'
            ? spawn('open', [target], { detached: true, stdio: 'ignore' })
            : spawn('xdg-open', [target], { detached: true, stdio: 'ignore' })
        child.unref()
      } catch (error) {
        throw userError(`cannot open attachment: ${String((error && error.message) || error)}`, 500, 'OPEN_FAILED')
      }
      return { opened: true, path: target }
    },

    /** 调起系统原生文件选择器，返回用户选中的本地绝对路径列表（取消时返回空数组）。 */
    pickFile(body = {}) {
      if (!isPlainObject(body)) throw userError('pickFile payload must be an object')
      let initialDir = ''
      if (typeof body.workspaceId === 'string' && body.workspaceId.trim() !== '') {
        const ws = workspaceOptions(ctx).find((item) => item.id === body.workspaceId.trim())
        if (ws && ws.path && existsSync(ws.path)) initialDir = ws.path
      }
      const platform = process.platform
      return new Promise((resolvePromise, rejectPromise) => {
        let cmd
        let args
        let env = { ...process.env }
        if (platform === 'win32') {
          cmd = 'powershell.exe'
          env.DSH_PICK_DIR = initialDir
          args = [
            '-NoProfile',
            '-NonInteractive',
            '-STA',
            '-WindowStyle', 'Hidden',
            '-Command',
            [
              '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
              'Add-Type -AssemblyName System.Windows.Forms',
              '$dlg = New-Object System.Windows.Forms.OpenFileDialog',
              '$dlg.Multiselect = $true',
              'if ($env:DSH_PICK_DIR -and (Test-Path -LiteralPath $env:DSH_PICK_DIR)) { $dlg.InitialDirectory = $env:DSH_PICK_DIR }',
              '$owner = New-Object System.Windows.Forms.Form',
              '$owner.TopMost = $true',
              '$owner.StartPosition = "Manual"',
              '$owner.Location = New-Object System.Drawing.Point(-32000, -32000)',
              '$owner.Size = New-Object System.Drawing.Size(1, 1)',
              '$owner.ShowInTaskbar = $false',
              '$res = $dlg.ShowDialog($owner)',
              '$owner.Dispose()',
              'if ($res -eq [System.Windows.Forms.DialogResult]::OK) { foreach ($f in $dlg.FileNames) { [Console]::WriteLine($f) } }',
            ].join('; '),
          ]
        } else if (platform === 'darwin') {
          cmd = 'osascript'
          args = [
            '-e',
            'try',
            '-e', 'set picked to choose file with multiple selections allowed',
            '-e', 'set out to ""',
            '-e', 'repeat with f in picked',
            '-e', 'set out to out & POSIX path of f & linefeed',
            '-e', 'end repeat',
            '-e', 'return out',
            '-e', 'on error number -128',
            '-e', 'return ""',
            '-e', 'end try',
          ]
        } else {
          cmd = 'zenity'
          args = ['--file-selection', '--multiple', '--separator=\n']
          if (initialDir) args.push(`--filename=${initialDir.replace(/\/?$/, '/')}`)
        }
        let child
        try {
          child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, env })
        } catch (error) {
          rejectPromise(userError(`cannot open file picker: ${String((error && error.message) || error)}`, 500, 'PICK_FAILED'))
          return
        }
        let stdout = ''
        let stderr = ''
        child.stdout.setEncoding('utf8')
        child.stdout.on('data', (chunk) => { stdout += chunk })
        child.stderr.setEncoding('utf8')
        child.stderr.on('data', (chunk) => { stderr += chunk })
        child.on('error', (error) => {
          rejectPromise(userError(`cannot open file picker: ${String((error && error.message) || error)}`, 500, 'PICK_FAILED'))
        })
        child.on('close', (code) => {
          // Linux zenity 取消返回 exit 1 且无错误输出；正常取消按空列表返回。
          const paths = stdout.split(/\r?\n/).map((line) => line.trim()).filter((line) => line !== '' && line.length <= 1000)
          if (paths.length > 0 || code === 0 || (platform !== 'win32' && code === 1 && !stderr.trim())) {
            resolvePromise({ paths: paths.slice(0, MAX_ATTACHMENTS) })
          } else {
            rejectPromise(userError(`file picker failed: ${stderr.trim() || `exit ${code}`}`, 500, 'PICK_FAILED'))
          }
        })
      })
    },
  }

  // 每次读写前先看 tasks.json / trash.json 是否被外部改过（手改、别的进程写入），
  // 改过就先重载：面板与工具看到同一面最新的墙，回写也不盖掉外部改动。
  for (const key of ['state', 'list', 'create', 'update', 'arrange', 'remove', 'split', 'restore', 'emptyTrash', 'trash', 'exportWall', 'importWall', 'bulkUpdate', 'arrangeGrid', 'archive', 'unarchive', 'duplicate', 'postpone', 'stats', 'exportText', 'labels', 'open', 'serveFile']) {
    const operation = operations[key]
    operations[key] = (...args) => {
      syncExternal()
      return operation(...args)
    }
  }
  operations.subscribe = subscribe
  operations.rev = () => rev

  /** 工具结果文本：只读列表，方便模型直接引用 id。 */
  function renderList(result, verbose = false) {
    const workspaces = workspaceOptions(ctx)
    const wsLine = workspaces.length > 0
      ? `\nWorkspaces: ${workspaces.map((item) => `${item.id}=${item.title}`).join(', ')}`
      : ''
    if (result.tasks.length === 0) {
      return `No tasks matched (offset ${result.offset || 0}, ${result.matched} matched, wall ${result.total}).${wsLine}`
    }
    return `${result.tasks.length} shown of ${result.matched} matched (wall ${result.total}, offset ${result.offset || 0}):\n${result.tasks.map((task) => describe(task, verbose)).join('\n')}${wsLine}`
  }

  /** 省略 workspaceId 时，按当前会话 cwd 匹配注册工作区（最长前缀），自动关联。 */
  async function defaultWorkspaceId(exec) {
    const wd = wdRef && wdRef.current
    if (!wd || typeof wd.ensure !== 'function' || !exec || !exec.agent) return null
    try {
      const cwd = await wd.ensure(exec.agent, exec.signal)
      if (!cwd) return null
      const norm = (value) => String(value).replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
      const target = norm(cwd)
      let best = null
      for (const option of workspaceOptions(ctx)) {
        if (!option.path) continue
        const base = norm(option.path)
        if (target === base || target.startsWith(`${base}/`)) {
          if (!best || base.length > norm(best.path).length) best = option
        }
      }
      return best ? best.id : null
    } catch {
      return null
    }
  }

  function workspaceTitle(id) {
    const found = workspaceOptions(ctx).find((item) => item.id === id)
    return found ? found.title : id
  }

  return { operations, renderList, defaultWorkspaceId, workspaceTitle, runWithSource }
}

function toolOutput() {
  return {
    schema: {
      type: 'object',
      additionalProperties: false,
      properties: { text: { type: 'string' } },
      required: ['text'],
    },
    render: (_args, value) => [{ type: 'text', text: value.text }],
  }
}

/**
 * 十八个 LLM 工具。它们只在设置 llmTools === true 时注册。
 * 参数与面板操作完全同义：面板与工具调用同一套 operations。
 */
function createTools(operations, renderList, defaultWorkspaceId, workspaceTitle, runWithSource = (_source, fn) => fn()) {
  const asAgent = (fn) => runWithSource('agent', fn)
  return [
    {
      name: 'todo_list',
      description: 'List notes on the user\'s sticky-note wall (todo list). Pending means planned or in progress; '
        + 'completed and cancelled notes stay hidden unless status asks for them. Read-only. '
        + 'Call it before todo_update, todo_split or todo_delete to get the current task ids. '
        + 'Set includeBody to also read full body text and attachment ids (needed for removeAttachments). '
        + 'Archived notes are excluded by default; set archived to "only" to list the archive or "include" to mix '
        + '(archived rows are marked "<status> -> archived"). '
        + 'Use offset to page through more than limit notes. '
        + 'A note may have no workspace, no linked session, no start or end time and no attachment: those fields are optional, '
        + 'and such a note is a plain sticky note.',
      parameters: {
        status: {
          type: 'string',
          enum: ['pending', 'planned', 'active', 'done', 'cancelled', 'all'],
          description: 'Which notes to list. Defaults to pending (planned + in progress).',
        },
        workspace: {
          type: 'string',
          description: 'Only notes linked to this workspace, by id or by a case-insensitive part of its title. Omit to list every note.',
        },
        session: {
          type: 'string',
          description: 'Only notes linked to this session id (case-insensitive substring match). Omit to list every note.',
        },
        query: {
          type: 'string',
          description: 'Case-insensitive substring filter on the note title and body text.',
        },
        limit: {
          type: 'number',
          description: 'Maximum notes to return, 1-50. Defaults to 20.',
        },
        offset: {
          type: 'number',
          description: 'Skip this many matched notes before returning limit notes, for paging. Defaults to 0.',
        },
        includeBody: {
          type: 'boolean',
          description: 'Include each note\'s full body text and attachment ids/paths. Defaults to false (summary only).',
        },
        archived: {
          type: 'string',
          enum: ['exclude', 'only', 'include'],
          description: 'Archive scope: exclude (default, active wall only), only (archive view), include (both, archived marked).',
        },
        label: {
          type: 'string',
          description: 'Label filter: "key=value" exact pair; "key=value/" prefix match (hierarchy, e.g. env=platform/ matches platform/client-api); "key" matches any note having that key. Omit for no label filter.',
        },
      },
      output: toolOutput(),
      async execute(args) {
        const result = operations.list({
          status: args.status,
          workspace: args.workspace,
          session: args.session,
          query: args.query,
          limit: args.limit,
          offset: args.offset,
          archived: args.archived,
          label: args.label,
        })
        return { text: renderList(result, args.includeBody === true) }
      },
    },
    {
      name: 'todo_create',
      description: 'Create a new note on the user\'s sticky-note wall (todo list). Only title is required; '
        + 'workspace, linked session, planned start / expected end time and document attachments are optional — leave them out '
        + 'and the note is a plain sticky note. When workspaceId is omitted the note is linked automatically to '
        + 'the current session\'s workspace (matched by working directory against registered workspaces). '
        + 'When sessionId is omitted the note is linked automatically to the current session id (pass "" to leave unlinked). '
        + 'Status defaults to planned. The note is placed on the wall '
        + 'automatically; position and paper color are managed by the panel. Use this instead of editing '
        + 'the storage file directly.',
      parameters: {
        title: {
          type: 'string',
          required: true,
          description: 'Note title, 1-200 characters. It is the note itself.',
        },
        note: { type: 'string', description: 'Optional body text, up to 4000 characters.' },
        status: {
          type: 'string',
          enum: ['planned', 'active', 'done', 'cancelled'],
          description: 'Initial status. Defaults to planned (规划中).',
        },
        workspaceId: {
          type: 'string',
          description: 'Optional workspace id to link. Omit to auto-link current workspace.',
        },
        sessionId: {
          type: 'string',
          description: 'Optional session id to link. Omit to auto-link current session; pass "" to leave unlinked.',
        },
        planStartAt: {
          type: 'string',
          description: 'Optional planned start, ISO date-time such as 2026-11-25T09:00:00+08:00.',
        },
        planEndAt: {
          type: 'string',
          description: 'Optional expected end, ISO date-time. May be omitted even when planStartAt is set.',
        },
        attachments: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional document references, each "name::path" or a bare path or URL, up to 20.',
        },
        labels: {
          type: 'object',
          description: 'Optional K/V labels (max 12 pairs, key <=40 chars, value <=120 chars), e.g. {"env":"gray","team":"infra"}.',
        },
      },
      output: toolOutput(),
      async execute(args, exec) {
        let workspaceId = args.workspaceId
        if (workspaceId === undefined || workspaceId === null || workspaceId === '') {
          workspaceId = (await defaultWorkspaceId(exec)) || undefined
        }
        let sessionId = args.sessionId
        if (sessionId === undefined && exec && exec.agent && typeof exec.agent.id === 'string' && exec.agent.id.trim() !== '') {
          sessionId = exec.agent.id.trim()
        }
        const result = asAgent(() => operations.create({
          title: args.title,
          note: args.note,
          status: args.status,
          workspaceId,
          sessionId,
          planStartAt: args.planStartAt,
          planEndAt: args.planEndAt,
          attachments: args.attachments,
          labels: args.labels,
        }))
        const lines = [`Created [${result.task.id}] ${result.task.title} — ${result.task.status}`]
        if (result.task.workspaceId) lines.push(`workspace ${workspaceTitle(result.task.workspaceId)}`)
        if (result.task.sessionId) lines.push(`session ${result.task.sessionId}`)
        if (result.warning) lines.push(`warning: ${result.warning}`)
        return { text: lines.join('\n') }
      },
    },
    {
      name: 'todo_update',
      description: 'Change one note on the user\'s sticky-note wall: its title, body text, status, linked workspace, '
        + 'linked session, planned start or expected end time, its document attachments and K/V labels. Every field is optional and an empty value '
        + 'is valid — passing clear removes a field and turns the note back into a plain sticky note. '
        + 'Status is limited to planned, active, done and cancelled.',
      parameters: {
        id: {
          type: 'string',
          required: true,
          description: 'Task id from todo_list, such as todo_1a2b3c4d5e.',
        },
        title: { type: 'string', description: 'New note title. Must not be empty when supplied.' },
        note: { type: 'string', description: 'New body text. An empty string clears it.' },
        status: {
          type: 'string',
          enum: ['planned', 'active', 'done', 'cancelled'],
          description: 'New status. planned = 规划中, active = 进行中, done = 已完成, cancelled = 已撤销.',
        },
        workspaceId: {
          type: 'string',
          description: 'Workspace id to link. Omit to keep the current link; use clear with "workspaceId" to unlink.',
        },
        sessionId: {
          type: 'string',
          description: 'Session id to link. Omit to keep the current link; use clear with "sessionId" to unlink.',
        },
        planStartAt: {
          type: 'string',
          description: 'Planned start, ISO date-time such as 2026-11-25T09:00:00+08:00. Use clear with "planStartAt" to remove it.',
        },
        planEndAt: {
          type: 'string',
          description: 'Expected end, ISO date-time. Use clear with "planEndAt" to remove it.',
        },
        clear: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional fields to remove: note, workspaceId, sessionId, planStartAt, planEndAt, attachments.',
        },
        addAttachments: {
          type: 'array',
          items: { type: 'string' },
          description: 'Document references to add, each "name::path" or a bare path or URL.',
        },
        removeAttachments: {
          type: 'array',
          items: { type: 'string' },
          description: 'Attachment ids to remove, as listed by todo_list.',
        },
        labels: {
          type: 'object',
          description: 'Replace the whole K/V label map (max 12 pairs). Pass {} to clear all labels.',
        },
      },
      output: toolOutput(),
      async execute(args) {
        const patch = {}
        for (const field of ['title', 'note', 'status', 'workspaceId', 'sessionId', 'planStartAt', 'planEndAt', 'labels']) {
          if (args[field] !== undefined) patch[field] = args[field]
        }
        for (const field of ['clear', 'addAttachments', 'removeAttachments']) {
          if (args[field] !== undefined) patch[field] = args[field]
        }
        const result = asAgent(() => operations.update({ id: args.id, patch }))
        const lines = [`Updated [${result.task.id}] ${result.task.title} — ${result.task.status}`]
        if (result.warning) lines.push(`warning: ${result.warning}`)
        if (result.task.parentId) lines.push(`subtask of ${result.task.parentId}`)
        return { text: lines.join('\n') }
      },
    },
    {
      name: 'todo_split',
      description: 'Break one note on the user\'s sticky-note wall into several subtask notes that keep the parent link. '
        + 'Subtasks inherit the parent\'s status, linked workspace and linked session by default; the parent note is '
        + 'left unchanged unless markParentActive is true (or a subtask is created as planned, which floors ancestors to planned). '
        + 'Use todo_update afterwards to add times or attachments to a subtask.',
      parameters: {
        id: {
          type: 'string',
          required: true,
          description: 'Parent task id from todo_list.',
        },
        subtasks: {
          type: 'array',
          items: { type: 'string' },
          description: 'Subtask titles in order, 1-12 items. One note is created per title.',
        },
        note: { type: 'string', description: 'Optional body text copied into every new subtask.' },
        status: {
          type: 'string',
          enum: ['planned', 'active', 'done', 'cancelled'],
          description: 'Status for the new subtasks. Defaults to inheriting the parent\'s status.',
        },
        markParentActive: {
          type: 'boolean',
          description: 'Set the parent note to active (进行中) when it is still planned. Defaults to false.',
        },
        inheritWorkspace: {
          type: 'boolean',
          description: 'Link the subtasks to the parent\'s workspace. Defaults to true.',
        },
      },
      output: toolOutput(),
      async execute(args) {
        const result = asAgent(() => operations.split({
          id: args.id,
          subtasks: args.subtasks,
          note: args.note,
          status: args.status,
          markParentActive: args.markParentActive,
          inheritWorkspace: args.inheritWorkspace,
        }))
        const lines = [`Split [${result.parent.id}] ${result.parent.title} into ${result.created.length} note(s):`]
        for (const task of result.created) {
          lines.push(`- [${task.id}] ${task.title} — ${task.status} · parent ${task.parentId}`)
        }
        return { text: lines.join('\n') }
      },
    },
    {
      name: 'todo_delete',
      description: 'Delete one note from the user\'s sticky-note wall into the trash (recoverable via todo_restore '
        + 'or the panel trash; trash keeps the last 50). Subtasks are NOT deleted; their parent link is cleared. '
        + 'Prefer todo_update with status cancelled when you want to keep history on the wall. Use todo_list first to get the id.',
      parameters: {
        id: {
          type: 'string',
          required: true,
          description: 'Task id from todo_list, such as todo_1a2b3c4d5e.',
        },
      },
      output: toolOutput(),
      async execute(args) {
        const result = asAgent(() => operations.remove({ id: args.id }))
        const lines = [`Deleted [${result.id}] ${result.title} (moved to trash)`]
        if (result.detached > 0) lines.push(`detached ${result.detached} subtask(s)`)
        return { text: lines.join('\n') }
      },
    },
    {
      name: 'todo_restore',
      description: 'Restore one note from the trash back onto the sticky wall. Use the panel trash or a prior '
        + 'todo_delete result to know the id; trashed ids are not returned by todo_list.',
      parameters: {
        id: {
          type: 'string',
          required: true,
          description: 'Trashed task id.',
        },
      },
      output: toolOutput(),
      async execute(args) {
        const result = asAgent(() => operations.restore({ id: args.id }))
        return { text: `Restored [${result.task.id}] ${result.task.title} — ${result.task.status}` }
      },
    },
    {
      name: 'todo_bulk_update',
      description: 'Apply the same patch to many notes at once (up to 50): status, paper color, linked workspace, '
        + 'linked session, planned start / expected end. Useful for bulk-completing or re-scheduling a group. Returns updated count '
        + 'and any ids not found.',
      parameters: {
        ids: {
          type: 'array',
          items: { type: 'string' },
          required: true,
          description: 'Task ids from todo_list, 1-50.',
        },
        status: { type: 'string', enum: ['planned', 'active', 'done', 'cancelled'], description: 'New status for all listed notes.' },
        color: { type: 'string', enum: ['cream', 'lemon', 'mint', 'sky', 'rose', 'lilac', 'peach', 'kraft', 'gray', 'tea', 'fog'], description: 'New paper color for all listed notes.' },
        workspaceId: { type: 'string', description: 'Workspace id to link for all listed notes; empty string unlinks.' },
        sessionId: { type: 'string', description: 'Session id to link for all listed notes; empty string unlinks.' },
        planStartAt: { type: 'string', description: 'Planned start ISO date-time for all listed notes; empty string clears.' },
        planEndAt: { type: 'string', description: 'Expected end ISO date-time for all listed notes; empty string clears.' },
        labels: { type: 'object', description: 'Replace the K/V label map for all listed notes; {} clears.' },
      },
      output: toolOutput(),
      async execute(args) {
        const patch = {}
        for (const field of ['status', 'color', 'workspaceId', 'sessionId', 'planStartAt', 'planEndAt', 'labels']) {
          if (args[field] !== undefined) patch[field] = args[field]
        }
        const result = asAgent(() => operations.bulkUpdate({ ids: args.ids, patch }))
        const lines = [`Bulk updated ${result.updated} note(s)`]
        if (result.failed.length > 0) lines.push(`not found: ${result.failed.join(', ')}`)
        return { text: lines.join('\n') }
      },
    },
    {
      name: 'todo_arrange',
      description: 'Tidy the whole wall into a grid ordered by status then recently updated. Optional columns '
        + '(1-12, default 4). Positions are managed here only for tidying; individual drag remains a panel action.',
      parameters: {
        columns: { type: 'number', description: 'Grid columns, 1-12. Defaults to 4.' },
      },
      output: toolOutput(),
      async execute(args) {
        const result = asAgent(() => operations.arrangeGrid({ columns: args.columns }))
        return { text: `Arranged ${result.count} note(s) into a grid` }
      },
    },
    {
      name: 'todo_archive',
      description: 'Archive notes (independent of status): archived notes leave the active wall and live in the '
        + 'archive view (toggle the archive chip to browse / restore). Use for finished work you want out of the '
        + 'way without deleting or changing status. Up to 50 ids.',
      parameters: {
        ids: { type: 'array', items: { type: 'string' }, required: true, description: 'Task ids from todo_list, 1-50.' },
      },
      output: toolOutput(),
      async execute(args) {
        const result = asAgent(() => operations.archive({ ids: args.ids }))
        return { text: `Archived ${result.count} note(s)` }
      },
    },
    {
      name: 'todo_unarchive',
      description: 'Restore archived notes back to the active wall (status unchanged). Up to 50 ids.',
      parameters: {
        ids: { type: 'array', items: { type: 'string' }, required: true, description: 'Archived task ids, 1-50.' },
      },
      output: toolOutput(),
      async execute(args) {
        const result = asAgent(() => operations.unarchive({ ids: args.ids }))
        return { text: `Unarchived ${result.count} note(s)` }
      },
    },
    {
      name: 'todo_trash',
      description: 'List deleted notes currently in the trash (recoverable via todo_restore). Read-only.',
      parameters: {},
      output: toolOutput(),
      async execute() {
        const result = operations.trash()
        const items = (result.items || []).map((entry) => `- [${entry.task.id}] ${entry.task.title} (deleted ${entry.deletedAt || '?'})`)
        return { text: items.length ? items.join('\n') : 'Trash is empty' }
      },
    },
    {
      name: 'todo_empty_trash',
      description: 'Permanently delete everything in the trash. Destructive and irreversible: requires confirm:true.',
      parameters: {
        confirm: { type: 'boolean', required: true, description: 'Must be true to actually empty the trash.' },
      },
      output: toolOutput(),
      async execute(args) {
        if (args.confirm !== true) throw userError('emptying the trash requires confirm:true', 400, 'CONFIRM_REQUIRED')
        const result = asAgent(() => operations.emptyTrash())
        return { text: `Emptied trash (${result.count} note(s) permanently deleted)` }
      },
    },
    {
      name: 'todo_export',
      description: 'Export the whole wall (including archived) as json, markdown or csv text. Read-only.',
      parameters: {
        format: { type: 'string', enum: ['json', 'md', 'csv'], description: 'Output format. Defaults to json.' },
      },
      output: toolOutput(),
      async execute(args) {
        const result = operations.exportText(args.format)
        return { text: result.text }
      },
    },
    {
      name: 'todo_import',
      description: 'Import notes from a tasks array (or a JSON string in content). merge adds only new ids; '
        + 'replace overwrites the whole wall and requires confirm:true.',
      parameters: {
        mode: { type: 'string', enum: ['merge', 'replace'], description: 'Defaults to merge.' },
        tasks: { type: 'array', items: { type: 'object' }, description: 'Note objects with at least a title.' },
        content: { type: 'string', description: 'Alternative: JSON string of {tasks:[...], labelDefs?:{...}} or [...].' },
        labelDefs: { type: 'object', description: 'Optional label registry definitions to import.' },
        confirm: { type: 'boolean', description: 'Must be true when mode is replace.' },
      },
      output: toolOutput(),
      async execute(args) {
        let tasks = Array.isArray(args.tasks) ? args.tasks : null
        let labelDefs = isPlainObject(args.labelDefs) ? args.labelDefs : undefined
        if (tasks === null && typeof args.content === 'string') {
          let parsed
          try { parsed = JSON.parse(args.content) } catch { throw userError('content is not valid JSON', 400, 'IMPORT_INVALID') }
          tasks = Array.isArray(parsed) ? parsed : parsed?.tasks
          if (!labelDefs && isPlainObject(parsed?.labelDefs)) labelDefs = parsed.labelDefs
        }
        if (!Array.isArray(tasks)) throw userError('tasks array (or JSON content) required', 400, 'IMPORT_INVALID')
        if (args.mode === 'replace' && args.confirm !== true) throw userError('replace import requires confirm:true', 400, 'CONFIRM_REQUIRED')
        const result = asAgent(() => operations.importWall({ mode: args.mode, tasks, labelDefs }))
        return { text: `Imported: added ${result.added}, skipped ${result.skipped}, total ${result.total}` }
      },
    },
    {
      name: 'todo_stats',
      description: 'Wall overview counts: total, per-status (active wall), archived, pending, overdue, due within 1h, trash. Read-only.',
      parameters: {},
      output: toolOutput(),
      async execute() {
        return { text: JSON.stringify(operations.stats()) }
      },
    },
    {
      name: 'todo_duplicate',
      description: 'Duplicate a note (title suffixed, attachments/times/workspace/session copied, placed offset, not archived).',
      parameters: {
        id: { type: 'string', required: true, description: 'Task id from todo_list.' },
      },
      output: toolOutput(),
      async execute(args) {
        const result = asAgent(() => operations.duplicate({ id: args.id }))
        return { text: `Duplicated as [${result.task.id}] ${result.task.title}` }
      },
    },
    {
      name: 'todo_postpone',
      description: 'Push a note\'s planned end time later by N days (from its current end, or from now if unset).',
      parameters: {
        id: { type: 'string', required: true, description: 'Task id from todo_list.' },
        days: { type: 'number', description: 'Days to postpone, 1-365. Defaults to 1.' },
      },
      output: toolOutput(),
      async execute(args) {
        const result = asAgent(() => operations.postpone({ id: args.id, days: args.days }))
        return { text: `Postponed [${result.task.id}] by ${result.days} day(s) to ${result.task.planEndAt}` }
      },
    },
    {
      name: 'todo_labels',
      description: 'Label registry (configured keys with suggested values) plus in-use key=value counts across the wall. '
        + 'Use it to discover valid label keys/values before filtering with todo_list label or setting labels.',
      parameters: {},
      output: toolOutput(),
      async execute() {
        return { text: JSON.stringify(operations.labels()) }
      },
    },
  ]
}

/**
 * 按需加载入口：模型先只看到这一个工具，调用后才把十八个墙工具注册进
 * 当前 agent 的作用域（下一步起可见）。工具随 agent 销毁；关闭开关或卸载
 * 插件时由 apply 统一撤销。
 * @param tools - 十八个墙工具定义。
 * @param agentTools - agentId → 该 agent 作用域内工具 disposer 的映射。
 */
function createLoaderTool(tools, agentTools) {
  return {
    name: 'todo_load_tools',
    description: 'Load the sticky-wall tools for this agent: todo_list (list pending notes), '
      + 'todo_create (add a new note), todo_update (change one note), todo_split (split a note into subtasks) '
      + 'todo_delete (remove to trash), todo_restore (restore from trash), todo_bulk_update (patch many notes), todo_arrange (tidy the wall into a grid), todo_archive (archive notes), todo_unarchive (restore archived notes), todo_trash (list trash), todo_empty_trash (purge trash), todo_export (export wall), todo_import (import notes), todo_stats (overview counts), todo_duplicate (copy a note), todo_postpone (push end time later) and todo_labels (label registry + in-use values). '
      + 'Call this once when the user asks about their sticky wall or todos; the eighteen tools become '
      + 'callable from the next step. They are not loaded before this call.',
    parameters: {},
    output: toolOutput(),
    async execute(_args, exec) {
      const agent = exec && exec.agent
      if (!agent) {
        return { text: 'No agent context is available, so the sticky-wall tools were not loaded.' }
      }
      if (agentTools.has(agent.id)) {
        return { text: 'The sticky-wall tools are already loaded: todo_list, todo_create, todo_update, todo_split, todo_delete, todo_restore, todo_bulk_update, todo_arrange, todo_archive, todo_unarchive, todo_trash, todo_empty_trash, todo_export, todo_import, todo_stats, todo_duplicate, todo_postpone, todo_labels.' }
      }
      const scoped = agent.ctx && agent.ctx.tools
      if (!scoped || typeof scoped.register !== 'function') {
        return { text: 'The sticky-wall tools cannot be loaded for this agent.' }
      }
      const disposers = []
      try {
        for (const tool of tools) disposers.push(scoped.register(tool))
      } catch (error) {
        for (const dispose of disposers) {
          try { dispose() } catch { /* 撤销不能抛错 */ }
        }
        throw error
      }
      agentTools.set(agent.id, disposers)
      return {
        text: 'Sticky-wall tools loaded: todo_list, todo_create, todo_update, todo_split, todo_delete, todo_restore, todo_bulk_update, todo_arrange, todo_archive, todo_unarchive, todo_trash, todo_empty_trash, todo_export, todo_import, todo_stats, todo_duplicate, todo_postpone, todo_labels. '
          + 'They are callable from the next step. todo_list defaults to pending notes (planned + in progress).',
      }
    },
  }
}

/**
 * @param ctx - Host 插件上下文。
 * @param rawConfig - patch 行里的 config（本插件不用它，配置以 config.json 为准）。
 */
export function apply(ctx, rawConfig = {}) {
  mkdirSync(DATA_DIR, { recursive: true })

  let stored
  try {
    stored = readJson(CONFIG_FILE)
  } catch {
    stored = undefined // 坏掉的设置文件回落到默认值，行为与旧版一致
  }
  const config = { ...DEFAULT_CONFIG, ...(isPlainObject(rawConfig) ? rawConfig : {}), ...(isPlainObject(stored) ? stored : {}) }
  config.llmTools = config.llmTools === true
  config.remind = normalizeRemind(config.remind)
  config.labelDefs = normalizeLabelDefs(config.labelDefs)
  if (!isPlainObject(stored)) writeJsonAtomic(CONFIG_FILE, { llmTools: config.llmTools, remind: config.remind, labelDefs: config.labelDefs })

  const configRef = { current: { llmTools: config.llmTools, remind: config.remind, labelDefs: config.labelDefs } }
  const store = createStore(ctx)

  // 工具注册/撤销：设置一改就生效，不需要重载插件。
  // 默认只注册一个按需加载入口；十八个墙工具在模型调用入口后进入当前 agent 作用域。
  const toolDisposers = []
  const agentTools = new Map()
  let toolsOn = false
  let tools = null
  let renderList = null
  let operations = null

  function disposeAgentTools() {
    for (const disposers of agentTools.values()) {
      for (const dispose of disposers) {
        try { dispose() } catch { /* 撤销不能抛错 */ }
      }
    }
    agentTools.clear()
  }

  function syncTools(enabled) {
    const next = enabled === true
    if (next === toolsOn) return
    if (!next) {
      for (const dispose of toolDisposers.splice(0)) {
        try { dispose() } catch { /* 撤销不能抛错 */ }
      }
      disposeAgentTools()
      toolsOn = false
      log(ctx, 'LLM tools are now unregistered')
      return
    }
    if (!tools) return
    toolDisposers.push(ctx.tools.register(createLoaderTool(tools, agentTools)))
    toolsOn = true
    log(ctx, 'LLM tools: on-demand loader registered (todo_load_tools)')
  }

  // agent 销毁时清掉它的已加载记录（工具本身随 agent.ctx 一起撤销）。
  ctx.on('agent/disposed', ({ agent }) => {
    const disposers = agentTools.get(agent && agent.id)
    if (!disposers) return
    agentTools.delete(agent.id)
    for (const dispose of disposers) {
      try { dispose() } catch { /* 撤销不能抛错 */ }
    }
  })

  const wdRef = { current: null }
  if (typeof ctx.inject === 'function') {
    ctx.inject(['workingDirectory'], (scope) => {
      scope.effect(() => {
        wdRef.current = scope.workingDirectory || null
        return () => { wdRef.current = null }
      }, 'dsh-todo: workingDirectory ref')
    })
  }

  const built = createOperations(ctx, store, configRef, syncTools, wdRef)
  operations = built.operations
  renderList = built.renderList
  tools = createTools(operations, renderList, built.defaultWorkspaceId, built.workspaceTitle, built.runWithSource)

  ctx.effect(() => {
    syncTools(configRef.current.llmTools)
    return () => {
      for (const dispose of toolDisposers.splice(0)) {
        try { dispose() } catch { /* 撤销不能抛错 */ }
      }
      disposeAgentTools()
      toolsOn = false
    }
  }, 'dsh-todo: LLM tools')

  // 面板与 agent 工具共用同一套 operations，经应用自带的 HTTP 载体暴露。
  // webServer 是可选服务：宿主没有它（例如纯 CLI）时保留工具，只是没有面板数据接口。
  ctx.inject(['webServer'], (webCtx) => {
    try {
      const disposeRoutes = registerRoutes(webCtx.webServer, {
        state: () => operations.state(),
        config: () => operations.config(),
        updateConfig: (body) => operations.updateConfig(body),
        create: (body) => operations.create(body),
        update: (body) => operations.update(body),
        arrange: (body) => operations.arrange(body),
        remove: (body) => operations.remove(body),
        open: (body) => operations.open(body),
        pickFile: (body) => operations.pickFile(body),
        exportWall: () => operations.exportWall(),
        importWall: (body) => operations.importWall(body),
        restore: (body) => operations.restore(body),
        trash: () => operations.trash(),
        emptyTrash: () => operations.emptyTrash(),
        bulkUpdate: (body) => operations.bulkUpdate(body),
        archive: (body) => operations.archive(body),
        unarchive: (body) => operations.unarchive(body),
        duplicate: (body) => operations.duplicate(body),
        postpone: (body) => operations.postpone(body),
        stats: () => operations.stats(),
        labels: () => operations.labels(),
        serveFile: (path) => operations.serveFile(path),
        rev: () => operations.rev(),
        subscribe: (listener) => operations.subscribe(listener),
      })
      webCtx.effect(() => disposeRoutes, 'dsh-todo: panel routes')
      log(ctx, 'panel routes registered')
    } catch (error) {
      log(ctx, `panel routes unavailable: ${String((error && error.message) || error)}`)
    }
  })

  log(ctx, `mounted; llmTools=${configRef.current.llmTools} dataDir=${DATA_DIR}`)
}



