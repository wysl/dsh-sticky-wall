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

import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { basename, extname, isAbsolute, join, resolve } from 'node:path'
import { homedir } from 'node:os'
import { randomUUID } from 'node:crypto'
import { registerRoutes } from './routes.js'
import {
  SYNC_DEFAULT,
  normalizeSyncConfig,
  generateSyncToken,
  createSyncServer,
  createSyncClient,
  testSyncConnection,
} from './sync.js'

export const name = '@wysl/dsh-sticky-wall'
export const inject = ['tools']

let PLUGIN_VERSION = '0.3.2'
try {
  const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))
  if (pkg && typeof pkg.version === 'string' && pkg.version) PLUGIN_VERSION = pkg.version
} catch { /* 读取失败回落默认版本 */ }

const BLOCKED_OPEN_EXTS = new Set([
  '.exe', '.bat', '.cmd', '.com', '.msi', '.msp', '.ps1', '.psm1',
  '.vbs', '.vbe', '.js', '.jse', '.wsf', '.wsh', '.ws', '.wsc', '.sct',
  '.scr', '.pif', '.hta', '.cpl', '.msc', '.reg', '.lnk', '.url',
  '.chm', '.iso', '.img', '.vhd', '.vhdx', '.jar', '.jnlp', '.py', '.pyw',
  '.inf', '.scf', '.gadget', '.application', '.appref-ms', '.msix', '.appx',
  '.diagcab', '.library-ms', '.search-ms', '.settingcontent-ms',
  '.sh', '.command', '.app',
])

function isUnsafeLocalPath(p) {
  const s = String(p || '').trim()
  if (!s) return true
  // 拒绝 UNC 网络共享路径（\\server\share 或 //server/share）及 Windows 设备路径（\\?\ / \\.\），防止 NTLM 哈希泄露与远程文件执行
  if (/^(\\\\|\/\/)/.test(s)) return true
  return false
}

function hasValidImageMagic(buf, mime) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return false
  if (mime === 'image/png') {
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47
      && buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a
  }
  if (mime === 'image/jpeg' || mime === 'image/jpg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff
  }
  if (mime === 'image/gif') {
    const hdr = buf.subarray(0, 6).toString('ascii')
    return hdr === 'GIF87a' || hdr === 'GIF89a'
  }
  if (mime === 'image/webp') {
    return buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP'
  }
  return false
}
const HOME = process.env.DSH_HOME || join(homedir(), '.dsh')
const DATA_DIR = join(HOME, 'dsh-todo')
const TASKS_FILE = join(DATA_DIR, 'tasks.json')
const CONFIG_FILE = join(DATA_DIR, 'config.json')
const TRASH_FILE = join(DATA_DIR, 'trash.json')
const SYNC_CACHE_FILE = join(DATA_DIR, 'sync-cache.json')
const STORE_VERSION = 1
const TRASH_MAX = 50

/** 状态只有这四种，不增不减。 */
const STATUSES = ['planned', 'active', 'done', 'cancelled']
/** “待完成” = 规划中 + 进行中。 */
const PENDING = ['planned', 'active']

/** 便签纸预选色；与原型一致，暖色板。 */
const NOTE_COLORS = ['cream', 'lemon', 'mint', 'sky', 'rose', 'lilac', 'peach', 'kraft', 'tea', 'fog', 'gray']
const DEFAULT_NOTE_COLOR = 'cream'
/** 没有摆放位置的旧便签按这个网格补齐。 */
const GRID_COLUMNS = 4
const GRID_STEP_X = 244
const GRID_STEP_Y = 284

const REMIND_DEFAULT = Object.freeze({ enabled: true, leadMinutes: 60, soonMin: 30, overdueMin: 10, reRemindHours: 1, checkMin: 5 })
const SUPPORTED_LANGUAGES = Object.freeze(['auto', 'zh-CN', 'zh-TW', 'en'])
const DEFAULT_CONFIG = Object.freeze({ llmTools: false, language: 'auto', remind: REMIND_DEFAULT, sync: SYNC_DEFAULT })

function normalizeLanguage(value) {
  if (typeof value !== 'string') return 'auto'
  const v = value.trim()
  if (v === 'zh-CN' || v === 'zh' || v === 'zh-Hans') return 'zh-CN'
  if (v === 'zh-TW' || v === 'zh-Hant' || v === 'zh-HK') return 'zh-TW'
  if (v === 'en' || v.toLowerCase().startsWith('en-')) return 'en'
  if (v === 'auto') return 'auto'
  return 'auto'
}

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
const MAX_BLOCKED_BY = 20
const EXEC_SPACES = ['current_session', 'new_session']

/** 解析标准 5 段 crontab 字段（分 时 日 月 周），支持 * / 逗号 / 区间 / 步长。 */
function parseCronField(part, min, max, isDow = false) {
  const out = new Set()
  const segments = String(part || '').split(',')
  for (const raw of segments) {
    const seg = raw.trim()
    if (!seg) return null
    const slash = seg.split('/')
    if (slash.length > 2) return null
    const step = slash.length === 2 ? Number(slash[1]) : 1
    if (!Number.isInteger(step) || step < 1) return null
    const rangeStr = slash[0]
    let lo, hi
    if (rangeStr === '*') {
      lo = min
      hi = max
    } else if (rangeStr.includes('-')) {
      const bounds = rangeStr.split('-')
      if (bounds.length !== 2 || bounds[0] === '' || bounds[1] === '') return null
      lo = Number(bounds[0])
      hi = Number(bounds[1])
      if (!Number.isInteger(lo) || !Number.isInteger(hi)) return null
      if (isDow) {
        if (lo < 0 || lo > 7 || hi < 0 || hi > 7) return null
        if (hi === 7 && lo <= 7) { /* allow 0-7 / 5-7 */ }
      } else if (lo < min || hi > max || lo > hi) return null
      if (lo > hi) return null
    } else {
      const val = Number(rangeStr)
      if (!Number.isInteger(val)) return null
      if (isDow ? (val < 0 || val > 7) : (val < min || val > max)) return null
      lo = val
      hi = slash.length === 2 ? max : val
    }
    for (let v = lo; v <= hi; v += step) {
      out.add(isDow && v === 7 ? 0 : v)
    }
  }
  return out.size > 0 ? out : null
}

function parseCron(expr) {
  if (typeof expr !== 'string') return null
  const parts = expr.trim().split(/\s+/)
  if (parts.length !== 5) return null
  const minute = parseCronField(parts[0], 0, 59, false)
  const hour = parseCronField(parts[1], 0, 23, false)
  const dom = parseCronField(parts[2], 1, 31, false)
  const month = parseCronField(parts[3], 1, 12, false)
  const dow = parseCronField(parts[4], 0, 7, true)
  if (!minute || !hour || !dom || !month || !dow) return null
  return {
    normalized: parts.join(' '),
    minute,
    hour,
    dom,
    month,
    dow,
    domStar: parts[2] === '*',
    dowStar: parts[4] === '*',
  }
}

/** 计算给定基准时间之后的下一次 crontab 触发时间（本地时区，精确到分）。 */
function nextCronIso(expr, afterIso) {
  const parsed = parseCron(expr)
  const base = afterIso ? new Date(afterIso) : new Date()
  const d = Number.isNaN(base.getTime()) ? new Date() : new Date(base.getTime())
  d.setSeconds(0, 0)
  d.setMinutes(d.getMinutes() + 1)
  if (!parsed) {
    d.setDate(d.getDate() + 1)
    return d.toISOString()
  }
  const limitYear = d.getFullYear() + 5
  while (d.getFullYear() <= limitYear) {
    if (!parsed.month.has(d.getMonth() + 1)) {
      d.setMonth(d.getMonth() + 1, 1)
      d.setHours(0, 0, 0, 0)
      continue
    }
    const domMatch = parsed.dom.has(d.getDate())
    const dowMatch = parsed.dow.has(d.getDay())
    const dayOk = (!parsed.domStar && !parsed.dowStar) ? (domMatch || dowMatch) : (domMatch && dowMatch)
    if (!dayOk) {
      d.setDate(d.getDate() + 1)
      d.setHours(0, 0, 0, 0)
      continue
    }
    if (!parsed.hour.has(d.getHours())) {
      d.setHours(d.getHours() + 1, 0, 0, 0)
      continue
    }
    if (!parsed.minute.has(d.getMinutes())) {
      d.setMinutes(d.getMinutes() + 1, 0, 0)
      continue
    }
    return d.toISOString()
  }
  return new Date(base.getTime() + 86400000).toISOString()
}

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
  const hm = /^([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(trimmed)
  if (hm) {
    const now = new Date()
    const local = new Date(now.getFullYear(), now.getMonth(), now.getDate(), Number(hm[1]), Number(hm[2]), hm[3] ? Number(hm[3]) : 0, 0)
    return local.toISOString()
  }
  const date = new Date(trimmed)
  if (Number.isNaN(date.getTime())) {
    throw userError(`${field} is not a valid date-time: ${trimmed}`, 400, 'TIME_INVALID')
  }
  return date.toISOString()
}

function localIsoNow() {
  const d = new Date()
  const p = (n) => String(n).padStart(2, '0')
  const off = -d.getTimezoneOffset()
  const sign = off >= 0 ? '+' : '-'
  const abs = Math.abs(off)
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}${sign}${p(Math.floor(abs / 60))}:${p(abs % 60)}`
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

function normalizeBlockedBy(value, field = 'blockedBy') {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) throw userError(`${field} must be an array of task ids`, 400, 'DEPENDENCY_INVALID')
  const out = []
  for (const entry of value) {
    if (typeof entry !== 'string') throw userError(`${field} must contain task id strings only`, 400, 'DEPENDENCY_INVALID')
    const id = entry.trim()
    if (!id || id.length > 80) continue
    if (out.indexOf(id) < 0) out.push(id)
    if (out.length > MAX_BLOCKED_BY) throw userError(`at most ${MAX_BLOCKED_BY} dependencies per note`, 400, 'DEPENDENCY_INVALID')
  }
  return out
}

const MAX_RECUR_HISTORY = 10

function normalizeRecurHistory(value) {
  if (!Array.isArray(value)) return []
  const out = []
  for (const item of value) {
    if (!isPlainObject(item) || typeof item.at !== 'string' || !item.at) continue
    out.push({
      at: item.at,
      sessionId: typeof item.sessionId === 'string' && item.sessionId.trim() ? item.sessionId.trim().slice(0, 200) : null,
      space: item.space === 'new_session' ? 'new_session' : 'current_session',
      status: item.status === 'error' ? 'error' : 'ok',
    })
  }
  return out.slice(-MAX_RECUR_HISTORY)
}

function normalizeRecurrence(value, lenient = false) {
  if (value === undefined || value === null || value === '') return null
  if (!isPlainObject(value)) {
    if (lenient) return null
    throw userError('recurrence must be an object or null', 400, 'RECURRENCE_INVALID')
  }
  // 兼容早期 { freq, interval } 旧记录，自动迁移为标准 5 段 crontab
  let rawCron = typeof value.cron === 'string' ? value.cron.trim() : ''
  if (!rawCron && typeof value.freq === 'string') {
    if (value.freq === 'daily') rawCron = '0 9 * * *'
    else if (value.freq === 'weekdays') rawCron = '0 9 * * 1-5'
    else if (value.freq === 'weekly') rawCron = '0 9 * * 1'
    else if (value.freq === 'monthly') rawCron = '0 9 1 * *'
  }
  const parsed = parseCron(rawCron)
  if (!parsed) {
    if (lenient) return null
    throw userError('recurrence.cron must be a valid 5-field crontab expression (e.g. "0 9 * * 1-5")', 400, 'RECURRENCE_INVALID')
  }
  let execSpace = 'current_session'
  if (value.execSpace !== undefined && value.execSpace !== null && value.execSpace !== '') {
    if (typeof value.execSpace !== 'string' || EXEC_SPACES.indexOf(value.execSpace) < 0) {
      if (lenient) execSpace = 'current_session'
      else throw userError(`recurrence.execSpace must be one of ${EXEC_SPACES.join(', ')}`, 400, 'RECURRENCE_INVALID')
    } else {
      execSpace = value.execSpace
    }
  }
  let lastRunAt = null
  if (value.lastRunAt !== undefined && value.lastRunAt !== null && value.lastRunAt !== '') {
    try { lastRunAt = isoField(value.lastRunAt, 'recurrence.lastRunAt') } catch (e) { if (!lenient) throw e }
  }
  return {
    cron: parsed.normalized,
    execSpace,
    autoRun: value.autoRun === true,
    paused: value.paused === true,
    lastRunAt,
    ended: value.ended === true,
    history: normalizeRecurHistory(value.history),
  }
}

/** 按 crontab 表达式推进到下一次触发时间。 */
function advanceIsoByRecurrence(iso, rec) {
  return nextCronIso(rec && rec.cron, iso)
}

/** 周期推进时把正文里已勾选的 - [x] 重置回 - [ ]（跳过代码块）。 */
function resetChecklistInNote(note) {
  if (typeof note !== 'string' || !note) return ''
  const lines = note.split(/\r?\n/)
  let inFence = false
  return lines.map((line) => {
    if (/^\s*```/.test(line)) { inFence = !inFence; return line }
    if (inFence) return line
    return line.replace(/^(\s*[-*+]\s+)\[[xX]\]/, '$1[ ]')
  }).join('\n')
}

/** 按 0-based 清单序号或文本片段批量勾选/取消勾选正文中的 Markdown Checklist 行（跳过代码块）。 */
function setChecklistItemsInNote(note, targets, checked) {
  if (typeof note !== 'string' || !note || !Array.isArray(targets) || targets.length === 0) return { note: note || '', changed: 0 }
  const indexTargets = new Set(targets.filter((x) => typeof x === 'number' && Number.isInteger(x) && x >= 0))
  const textTargets = targets.filter((x) => typeof x === 'string' && x.trim() !== '').map((x) => x.trim().toLowerCase())
  if (indexTargets.size === 0 && textTargets.length === 0) return { note, changed: 0 }
  const lines = note.split(/\r?\n/)
  let inFence = false
  let checkIdx = 0
  let changed = 0
  const mark = checked ? 'x' : ' '
  const nextLines = lines.map((line) => {
    if (/^\s*```/.test(line)) { inFence = !inFence; return line }
    if (inFence) return line
    const m = /^(\s*[-*+]\s+)\[([ xX])\](.*)$/.exec(line)
    if (!m) return line
    const idx = checkIdx
    checkIdx += 1
    const contentLower = m[3].trim().toLowerCase()
    const hit = indexTargets.has(idx) || textTargets.some((needle) => contentLower.includes(needle))
    if (!hit) return line
    const nextLine = `${m[1]}[${mark}]${m[3]}`
    if (nextLine !== line) changed += 1
    return nextLine
  })
  return { note: nextLines.join('\n'), changed }
}

/** 按与前端排期视图一致的时间桶归类（overdue / today / week / later / unscheduled）。 */
function classifyScheduleBucket(task, nowMs = Date.now()) {
  const startMs = task.planStartAt ? new Date(task.planStartAt).getTime() : NaN
  const endMs = task.planEndAt ? new Date(task.planEndAt).getTime() : NaN
  const hasStart = !Number.isNaN(startMs)
  const hasEnd = !Number.isNaN(endMs)
  if (!hasStart && !hasEnd) return 'unscheduled'
  const isPending = !task.recurrence && (task.status === 'planned' || task.status === 'active')
  if (isPending && hasEnd && endMs < nowMs) return 'overdue'
  const d = new Date(nowMs)
  const todayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0).getTime()
  const todayEnd = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999).getTime()
  const dayOfWeek = (d.getDay() + 6) % 7
  const weekEnd = new Date(d.getFullYear(), d.getMonth(), d.getDate() + (6 - dayOfWeek), 23, 59, 59, 999).getTime()
  const inRange = (lo, hi) => {
    if (hasStart && hasEnd) return startMs <= hi && endMs >= lo
    const anchor = hasEnd ? endMs : startMs
    return anchor >= lo && anchor <= hi
  }
  if (inRange(todayStart, todayEnd)) return 'today'
  if (inRange(todayEnd + 1, weekEnd)) return 'week'
  return 'later'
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

function writeJsonAtomic(file, value, opts = {}) {
  mkdirSync(DATA_DIR, { recursive: true })
  const temporary = `${file}.${process.pid}.${randomUUID().slice(0, 8)}.tmp`
  try {
    const writeOpts = typeof opts.mode === 'number' ? { encoding: 'utf8', mode: opts.mode } : 'utf8'
    writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`, writeOpts)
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

/** 读工作区清单；兼容 DSH 0.2/0.3（item.path）与 0.4+ 多目录环境模型（defaultEnvironmentId + registry.environments）。 */
function workspaceOptions(ctx) {
  try {
    const registry = typeof ctx.get === 'function' ? ctx.get('workspaceRegistry') : ctx.workspaceRegistry
    const raw = registry && typeof registry.list === 'function' ? registry.list() : []
    const envs = registry && registry.environments ? registry.environments : null
    return (Array.isArray(raw) ? raw : [])
      .map((item) => {
        const id = String(item?.id ?? item?.workspaceId ?? '')
        const paths = []
        if (typeof item?.path === 'string' && item.path.trim() !== '') {
          paths.push(item.path.trim())
        }
        const envId = item?.defaultEnvironmentId
        if (envs && envId) {
          try {
            const env = typeof envs.get === 'function' ? envs.get(envId) : null
            if (env && Array.isArray(env.resources)) {
              for (const res of env.resources) {
                if (res && res.kind === 'dir' && typeof res.path === 'string' && res.path.trim() !== '') {
                  if (!paths.includes(res.path.trim())) paths.push(res.path.trim())
                }
              }
            }
            if (paths.length === 0 && typeof envs.mainDirectory === 'function') {
              const mainDir = envs.mainDirectory(envId)
              if (typeof mainDir === 'string' && mainDir.trim() !== '') paths.push(mainDir.trim())
            }
          } catch { /* 环境记录不可读时静默降级 */ }
        }
        const primaryPath = paths[0] || ''
        return {
          id,
          title: String(item?.title ?? primaryPath ?? ''),
          path: primaryPath,
          paths,
        }
      })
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
          pinned: task.pinned === true,
          blockedBy: Array.isArray(task.blockedBy)
            ? [...new Set(task.blockedBy.filter((x) => typeof x === 'string' && x.trim() !== '').map((x) => x.trim()))].slice(0, MAX_BLOCKED_BY)
            : [],
          autoDispatchOnUnlock: task.autoDispatchOnUnlock === true,
          recurrence: normalizeRecurrence(task.recurrence, true),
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
    pinned: input.pinned === true,
    blockedBy: normalizeBlockedBy(input.blockedBy),
    autoDispatchOnUnlock: input.autoDispatchOnUnlock === true,
    recurrence: normalizeRecurrence(input.recurrence),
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

  function persistConfigFile() {
    writeJsonAtomic(CONFIG_FILE, {
      llmTools: configRef.current.llmTools,
      language: normalizeLanguage(configRef.current.language),
      remind: configRef.current.remind,
      labelDefs: configRef.current.labelDefs,
      sync: configRef.current.sync,
    }, { mode: 0o600 })
  }

  function isClientMode() {
    return (configRef.current.sync && configRef.current.sync.role) === 'client'
  }

  let syncClient = null
  let syncServer = null

  function activeTasks() {
    return isClientMode() && syncClient ? syncClient.getMirror().tasks : store.items
  }

  function activeTrash() {
    return isClientMode() && syncClient ? syncClient.getMirror().trash : store.trash
  }

  function activeLabelDefs() {
    return isClientMode() && syncClient
      ? normalizeLabelDefs(syncClient.getMirror().labelDefs)
      : normalizeLabelDefs(configRef.current.labelDefs)
  }

  function syncExternal() {
    if (isClientMode()) return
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
    for (const task of activeTasks()) {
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

  function activeRemoteWorkspaces() {
    if (isClientMode() && syncClient) {
      const list = syncClient.getMirror().workspaces
      return Array.isArray(list) ? list : []
    }
    return []
  }

  function resolveWorkspace(workspaceId) {
    if (!workspaceId) return null
    const localList = workspaceOptions(ctx)
    const found = localList.find((item) => item.id === workspaceId)
    if (found) return found.title
    const rem = activeRemoteWorkspaces().find((item) => item && item.id === workspaceId)
    if (rem && rem.title) {
      const norm = String(rem.title).trim().toLowerCase()
      const sameName = localList.find((item) => String(item.title || '').trim().toLowerCase() === norm)
      return sameName ? sameName.title : `${rem.title} (server)`
    }
    return '(removed workspace)'
  }

  /** 判断周期任务是否已结束循环（显式 ended 标记或已超过截止时间 planEndAt）。 */
  function isRecurrenceEnded(task) {
    if (!task || !task.recurrence) return false
    if (task.recurrence.ended === true) return true
    if (!task.planEndAt) return false
    const endMs = new Date(task.planEndAt).getTime()
    if (Number.isNaN(endMs)) return false
    if (!task.planStartAt) return true
    const startMs = new Date(task.planStartAt).getTime()
    return !Number.isNaN(startMs) && startMs > endMs
  }

  function describe(task, verbose = false) {
    const ended = isRecurrenceEnded(task)
    const paused = Boolean(task.recurrence && task.recurrence.paused === true && !ended)
    const parts = task.recurrence
      ? [
        ...(ended ? ['ended'] : (paused ? ['paused'] : [])),
        ...(task.archived ? ['archived'] : []),
      ]
      : [task.archived ? `${task.status} -> archived` : task.status]
    if (task.pinned) parts.push('pinned')
    if (task.color && task.color !== DEFAULT_NOTE_COLOR) parts.push(`color ${task.color}`)
    if (task.parentId) parts.push(`parent ${task.parentId}`)
    if (task.workspaceId) parts.push(`workspace ${resolveWorkspace(task.workspaceId)}`)
    if (task.sessionId) parts.push(`session ${task.sessionId}`)
    const start = task.planStartAt ? `start ${shortWhen(task.planStartAt)}` : ''
    const end = task.planEndAt ? `end ${shortWhen(task.planEndAt)}` : ''
    if (start || end) parts.push([start, end].filter(Boolean).join(' -> '))
    if (task.recurrence && task.recurrence.lastRunAt && ended) {
      parts.push(`lastRun ${shortWhen(task.recurrence.lastRunAt)}`)
    }
    const listRef = activeTasks()
    const unmetBlockers = (task.blockedBy || []).filter((bid) => {
      const b = listRef.find((item) => item.id === bid)
      return b && b.status !== 'done' && b.status !== 'cancelled'
    })
    if (unmetBlockers.length > 0) parts.push(`blocked by [${unmetBlockers.join(', ')}]`)
    if (task.autoDispatchOnUnlock) parts.push('autoDispatchOnUnlock')
    if (task.attachments.length > 0) parts.push(`${task.attachments.length} attachment(s)`)
    const labelEntries = Object.entries(task.labels || {})
    if (labelEntries.length > 0) parts.push(`labels ${labelEntries.slice(0, 4).map(([k, v]) => `${k}=${v}`).join(', ')}${labelEntries.length > 4 ? ', …' : ''}`)
    const children = listRef.filter((item) => item.parentId === task.id).length
    if (children > 0) parts.push(`${children} subtask(s)`)
    if (!task.workspaceId && !task.sessionId && !task.parentId && !start && !end && task.attachments.length === 0 && children === 0 && !task.recurrence && unmetBlockers.length === 0 && !task.pinned && (!task.color || task.color === DEFAULT_NOTE_COLOR)) {
      parts.push('plain note, no optional fields')
    }
    if (task.note) parts.push('has body text')
    const linePrefix = task.recurrence
      ? (ended
        ? `- [${task.id}] [RECURRING_ENDED: cron "${task.recurrence.cron}" | ${task.recurrence.execSpace === 'new_session' ? 'new_session' : 'current_session'}] ${task.title}`
        : (paused
          ? `- [${task.id}] [RECURRING_PAUSED: cron "${task.recurrence.cron}" | ${task.recurrence.execSpace === 'new_session' ? 'new_session' : 'current_session'}] ${task.title}`
          : `- [${task.id}] [RECURRING: cron "${task.recurrence.cron}" | ${task.recurrence.execSpace === 'new_session' ? 'new_session' : 'current_session'}${task.recurrence.autoRun ? ' | auto' : ''}] ${task.title}`))
      : `- [${task.id}] ${task.title}`
    const line = parts.length > 0 ? `${linePrefix} — ${parts.join(' · ')}` : linePrefix
    const warning = timeWarning(task)
    const lines = [warning ? `${line}\n  warning: ${warning}` : line]
    if (verbose) {
      if (task.note) lines.push(`  body: ${task.note.replace(/\n/g, '\n  ')}`)
      if (Array.isArray(task.blockedBy) && task.blockedBy.length > 0) {
        lines.push(`  blockedBy: ${task.blockedBy.join(', ')}`)
      }
      if (task.recurrence && Array.isArray(task.recurrence.history) && task.recurrence.history.length > 0) {
        const hist = task.recurrence.history.slice(-5).reverse()
          .map((h) => `${shortWhen(h.at)}(${h.status}${h.sessionId ? `, session:${h.sessionId}` : ''})`)
          .join('; ')
        lines.push(`  recentRuns: ${hist}`)
      }
      for (const att of task.attachments) {
        lines.push(`  attachment [${att.id}] ${att.name} :: ${att.path}${att.missing ? ' (missing)' : ''}`)
      }
    }
    return lines.join('\n')
  }

  function cleanupOrphanPastedImages(candidatePaths = []) {
    if (!Array.isArray(candidatePaths) || candidatePaths.length === 0) return 0
    const attachDir = resolve(join(DATA_DIR, 'attachments'))
    const norm = (p) => {
      const abs = resolve(String(p || ''))
      return process.platform === 'win32' ? abs.toLowerCase() : abs
    }
    const sep = process.platform === 'win32' ? '\\' : '/'
    const attachPrefix = norm(attachDir) + sep
    const referenced = new Set()
    const collect = (task) => {
      if (!task || !Array.isArray(task.attachments)) return
      for (const att of task.attachments) {
        if (att && typeof att.path === 'string' && att.path) referenced.add(norm(att.path))
      }
    }
    for (const task of store.items) collect(task)
    for (const entry of store.trash) collect(entry && entry.task)
    let removed = 0
    const seen = new Set()
    for (const rawPath of candidatePaths) {
      if (typeof rawPath !== 'string' || !rawPath) continue
      const abs = resolve(rawPath)
      const key = norm(abs)
      if (seen.has(key)) continue
      seen.add(key)
      if (!key.startsWith(attachPrefix)) continue
      const base = abs.slice(attachDir.length + 1)
      if (!/^paste-[^\\/]+$/.test(base)) continue
      if (referenced.has(key)) continue
      try {
        if (existsSync(abs)) {
          unlinkSync(abs)
          removed += 1
        }
      } catch { /* 清理孤立粘贴图片失败不影响主流程 */ }
    }
    return removed
  }

  function snapshotConfig() {
    return {
      llmTools: configRef.current.llmTools === true,
      language: normalizeLanguage(configRef.current.language),
      remind: normalizeRemind(configRef.current.remind),
      labelDefs: activeLabelDefs(),
      sync: normalizeSyncConfig(configRef.current.sync),
    }
  }

  /** 新建便签没有位置时，从左上角开始寻找首个不与同工作区活跃主便签重叠的空位，避免被归档/子任务/其他工作区顶到页面底部。 */
  function placeNewTask(task) {
    if (task.x !== null && task.y !== null) return
    const peers = store.items.filter((item) => (
      !item.archived
      && !item.parentId
      && (task.workspaceId ? item.workspaceId === task.workspaceId : true)
    ))
    const cols = 2
    const overlapW = 154
    const overlapH = 182
    for (let row = 0; row < 200; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const x = 24 + col * GRID_STEP_X
        const y = 24 + row * GRID_STEP_Y
        const free = peers.every((peer) => (
          Math.abs((peer.x ?? 0) - x) > overlapW || Math.abs((peer.y ?? 0) - y) > overlapH
        ))
        if (free) {
          task.x = x
          task.y = y
          return
        }
      }
    }
    const position = defaultPosition(peers.length)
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
    const remoteWorkspaces = activeRemoteWorkspaces()
    const matchWorkspace = (task) => {
      if (!workspace) return true
      if (!task.workspaceId) return false
      if (task.workspaceId.toLowerCase() === workspace) return true
      const found = workspaces.find((item) => item.id === task.workspaceId)
      if (found) return found.title.toLowerCase().includes(workspace)
      const rem = remoteWorkspaces.find((item) => item && item.id === task.workspaceId)
      if (rem && rem.title) {
        const remLower = String(rem.title).trim().toLowerCase()
        if (remLower.includes(workspace)) return true
        // 若按本机工作区 ID 筛选，且本机存在与远端同名的工作区，自动识别命中
        const sameNameLocal = workspaces.find((item) => String(item.title || '').trim().toLowerCase() === remLower)
        if (sameNameLocal && sameNameLocal.id.toLowerCase() === workspace) return true
      }
      return false
    }
    const matchSession = (task) => {
      if (!session) return true
      if (!task.sessionId) return false
      return task.sessionId.toLowerCase().includes(session)
    }
    const limit = Number.isFinite(options.limit) ? Math.max(1, Math.min(50, Math.floor(options.limit))) : 20
    const offset = Number.isFinite(options.offset) ? Math.max(0, Math.floor(options.offset)) : 0
    const recurringFilter = typeof options.recurring === 'boolean' ? options.recurring : null
    const recurringEndedFilter = typeof options.recurringEnded === 'boolean' ? options.recurringEnded : null
    const pinnedFilter = typeof options.pinned === 'boolean' ? options.pinned : null
    const blockedFilter = typeof options.blocked === 'boolean' ? options.blocked : null
    const scheduleFilter = ['overdue', 'today', 'week', 'later', 'unscheduled'].includes(options.schedule) ? options.schedule : null
    const idFilter = typeof options.id === 'string' && options.id.trim() !== '' ? options.id.trim() : null
    const parentIdFilter = typeof options.parentId === 'string' && options.parentId.trim() !== '' ? options.parentId.trim() : null
    const nowMs = Date.now()
    const itemsRef = activeTasks()
    const isBlocked = (task) => (task.blockedBy || []).some((bid) => {
      const b = itemsRef.find((item) => item.id === bid)
      return b && b.status !== 'done' && b.status !== 'cancelled'
    })
    const filtered = itemsRef
      .filter((task) => (idFilter ? task.id === idFilter : true))
      .filter((task) => (parentIdFilter ? task.parentId === parentIdFilter : true))
      .filter((task) => {
        if (idFilter) return true
        if (task.recurrence) {
          if (recurringFilter === false) return false
          const ended = isRecurrenceEnded(task)
          if (recurringEndedFilter !== null) return ended === recurringEndedFilter
          if (status === 'all') return true
          if (status === 'pending') return !ended
          if (recurringFilter === true) return true
          return false
        }
        if (recurringEndedFilter === true) return false
        return wanted.indexOf(task.status) >= 0
      })
      .filter((task) => (idFilter ? true : (archivedMode === 'include' ? true : archivedMode === 'only' ? task.archived === true : task.archived !== true)))
      .filter((task) => (recurringFilter === null ? true : Boolean(task.recurrence) === recurringFilter))
      .filter((task) => (pinnedFilter === null ? true : Boolean(task.pinned) === pinnedFilter))
      .filter((task) => (blockedFilter === null ? true : isBlocked(task) === blockedFilter))
      .filter((task) => (scheduleFilter === null ? true : classifyScheduleBucket(task, nowMs) === scheduleFilter))
      .filter(matchLabel)
      .filter(matchWorkspace)
      .filter(matchSession)
      .filter((task) => !query || task.title.toLowerCase().includes(query) || task.note.toLowerCase().includes(query))
      .sort((left, right) => {
        // 先按状态分组（规划中→进行中→已完成→已撤销），组内强置顶在前、其次最近改过在前。
        const leftRank = STATUSES.indexOf(left.status)
        const rightRank = STATUSES.indexOf(right.status)
        if (leftRank !== rightRank) return leftRank - rightRank
        if (Boolean(left.pinned) !== Boolean(right.pinned)) return left.pinned ? -1 : 1
        return String(right.updatedAt).localeCompare(String(left.updatedAt))
      })
    return { tasks: filtered.slice(offset, offset + limit), matched: filtered.length }
  }

  /** 校验 blockedBy 依赖：目标必须存在且不能构成自依赖或环路。 */
  function assertBlockedByValid(taskId, depIds) {
    if (!Array.isArray(depIds) || depIds.length === 0) return
    const byId = new Map(store.items.map((item) => [item.id, item]))
    for (const depId of depIds) {
      if (depId === taskId) throw userError('a note cannot depend on itself', 400, 'DEPENDENCY_CYCLE')
      if (!byId.has(depId)) throw userError(`no dependency task with id ${depId}`, 404, 'NOT_FOUND')
    }
    const visited = new Set()
    const stack = depIds.slice()
    while (stack.length > 0) {
      const curId = stack.pop()
      if (curId === taskId) throw userError('dependency link would create a cycle', 400, 'DEPENDENCY_CYCLE')
      if (visited.has(curId)) continue
      visited.add(curId)
      const node = byId.get(curId)
      if (node && Array.isArray(node.blockedBy)) {
        for (const nextId of node.blockedBy) stack.push(nextId)
      }
    }
  }

  /** 将周期任务的下次开始时间（planStartAt）推进到下一周期并重置正文复选框；planEndAt 固定作为循环截止时间，超过截止时间则停止循环。 */
  function advanceTaskRecurrence(task, now, targetPastNow = false) {
    const rec = task.recurrence
    if (!rec) return
    const nowMs = new Date(now).getTime()
    const endMs = task.planEndAt ? new Date(task.planEndAt).getTime() : NaN
    const hasEnd = !Number.isNaN(endMs)
    const advanceOnce = () => {
      const base = task.planStartAt || now
      task.planStartAt = advanceIsoByRecurrence(base, rec)
    }
    advanceOnce()
    if (targetPastNow) {
      let guard = 0
      while (guard < 100) {
        const ms = task.planStartAt ? new Date(task.planStartAt).getTime() : NaN
        if (Number.isNaN(ms) || ms > nowMs || (hasEnd && ms > endMs)) break
        advanceOnce()
        guard += 1
      }
    }
    let endedNow = false
    if (hasEnd && task.planStartAt) {
      const nextMs = new Date(task.planStartAt).getTime()
      if (!Number.isNaN(nextMs) && nextMs > endMs) {
        // 下一次执行已晚于循环截止时间：清空下次开始时间，标记循环结束并自动改为灰色纸色
        task.planStartAt = null
        task.color = 'gray'
        endedNow = true
      }
    }
    task.note = resetChecklistInNote(task.note)
    task.recurrence = { ...rec, lastRunAt: now, ended: endedNow }
  }

  function computeSyncStatus() {
    const syncCfg = normalizeSyncConfig(configRef.current.sync)
    const base = {
      role: syncCfg.role,
      readOnly: syncCfg.readOnly === true,
      allowClientAutoRun: syncCfg.allowClientAutoRun === true,
      localTaskCount: store.items.length,
    }
    if (syncCfg.role === 'server' && syncServer) {
      return { ...base, ...syncServer.status() }
    }
    if (syncCfg.role === 'client' && syncClient) {
      return { ...base, ...syncClient.status() }
    }
    return { ...base, listening: false, connected: false, clients: 0, localUrls: [], lastSyncAt: null, error: null }
  }

  async function applySyncRole() {
    const syncCfg = normalizeSyncConfig(configRef.current.sync)
    if (syncCfg.role === 'server') {
      if (syncClient) syncClient.stop()
      if (syncServer) await syncServer.start(syncCfg)
    } else if (syncCfg.role === 'client') {
      if (syncServer) await syncServer.stop()
      if (syncClient) syncClient.start()
    } else {
      if (syncClient) syncClient.stop()
      if (syncServer) await syncServer.stop()
    }
    emitChange('sync-status')
  }

  const operations = {
    state() {
      const tasks = clone(activeTasks())
      return {
        version: PLUGIN_VERSION,
        rev,
        tasks,
        config: snapshotConfig(),
        syncStatus: computeSyncStatus(),
        statuses: STATUSES.slice(),
        pending: tasks.filter((task) => PENDING.indexOf(task.status) >= 0 && task.archived !== true && !task.parentId && !task.recurrence).length,
        trashCount: activeTrash().length,
        workspaces: workspaceOptions(ctx),
        remoteWorkspaces: clone(activeRemoteWorkspaces()),
        storage: { dataDir: DATA_DIR, tasksFile: TASKS_FILE, configFile: CONFIG_FILE },
      }
    },

    config() {
      return { ...snapshotConfig(), syncStatus: computeSyncStatus(), configFile: CONFIG_FILE }
    },

    async updateConfig(body = {}) {
      if (!isPlainObject(body)) throw userError('config payload must be an object', 400, 'CONFIG_INVALID')
      let changed = false
      let syncChanged = false
      if (has(body, 'llmTools')) {
        if (typeof body.llmTools !== 'boolean') throw userError('llmTools must be a boolean', 400, 'CONFIG_INVALID')
        configRef.current = { ...configRef.current, llmTools: body.llmTools }
        persistConfigFile()
        syncTools(configRef.current.llmTools)
        log(ctx, `LLM tools ${configRef.current.llmTools ? 'enabled' : 'disabled'} from settings`)
        changed = true
      }
      if (has(body, 'language')) {
        if (typeof body.language !== 'string' || !SUPPORTED_LANGUAGES.includes(body.language)) {
          throw userError('language must be one of auto, zh-CN, zh-TW, en', 400, 'CONFIG_INVALID')
        }
        configRef.current = { ...configRef.current, language: body.language }
        persistConfigFile()
        changed = true
      }
      if (has(body, 'remind')) {
        configRef.current = {
          ...configRef.current,
          remind: normalizeRemind({ ...configRef.current.remind, ...(isPlainObject(body.remind) ? body.remind : {}) }),
        }
        persistConfigFile()
        changed = true
      }
      if (has(body, 'labelDefs')) {
        const normalizedDefs = normalizeLabelDefs(body.labelDefs)
        if (isClientMode() && syncClient) {
          await syncClient.forwardOp('updateLabelDefs', { labelDefs: normalizedDefs })
        } else {
          configRef.current = { ...configRef.current, labelDefs: normalizedDefs }
          persistConfigFile()
        }
        changed = true
      }
      if (has(body, 'sync')) {
        const nextSync = normalizeSyncConfig(body.sync, configRef.current.sync, true)
        configRef.current = { ...configRef.current, sync: nextSync }
        persistConfigFile()
        syncChanged = true
        changed = true
      }
      if (syncChanged) await applySyncRole()
      if (changed) emitChange('config')
      return { ...snapshotConfig(), syncStatus: computeSyncStatus(), configFile: CONFIG_FILE }
    },

    syncStatus() {
      return computeSyncStatus()
    },

    async syncTest(body = {}) {
      if (!isPlainObject(body)) throw userError('sync test payload must be an object', 400, 'CONFIG_INVALID')
      return testSyncConnection({ serverUrl: body.serverUrl, token: body.token })
    },

    async syncPull() {
      if (!isClientMode() || !syncClient) throw userError('sync pull is only available in client mode', 400, 'SYNC_NOT_CLIENT')
      const res = await syncClient.pull('manual')
      return { ...res, syncStatus: computeSyncStatus() }
    },

    async syncUploadLocal() {
      if (!isClientMode() || !syncClient) throw userError('upload local is only available in client mode', 400, 'SYNC_NOT_CLIENT')
      store.refresh()
      const localTasks = store.read()
      const localDefs = normalizeLabelDefs(configRef.current.labelDefs)
      const result = await syncClient.forwardOp('importWall', { mode: 'merge', tasks: localTasks, labelDefs: localDefs })
      return { ...result, syncStatus: computeSyncStatus() }
    },

    async syncRegenToken() {
      const nextToken = generateSyncToken()
      configRef.current = {
        ...configRef.current,
        sync: normalizeSyncConfig({ ...configRef.current.sync, token: nextToken }, configRef.current.sync, false),
      }
      persistConfigFile()
      if (configRef.current.sync.role === 'server') await applySyncRole()
      emitChange('config')
      return { token: nextToken, syncStatus: computeSyncStatus() }
    },

    /** 附件预览取文件（base64 + content-type），仅限已登记的本地附件，限 5MB、白名单类型。 */
    serveFile(path) {
      const target = textField(path, 'path', 1000, true)
      if (isUnsafeLocalPath(target) || !isAbsolute(target) || !isRegisteredAttachment(target, 'file')) {
        throw userError('attachment not found', 404, 'NOT_FOUND')
      }
      if (!existsSync(target)) throw userError(`file not found: ${target}`, 404, 'NOT_FOUND')
      let realTarget = target
      try { realTarget = realpathSync(target) } catch { throw userError(`file not found: ${target}`, 404, 'NOT_FOUND') }
      if (isUnsafeLocalPath(realTarget)) throw userError('attachment not found', 404, 'NOT_FOUND')
      const stat = statSync(realTarget)
      if (!stat.isFile()) throw userError('not a file', 400, 'INVALID')
      if (stat.size > 5 * 1024 * 1024) throw userError('file too large to preview (5MB max)', 413, 'TOO_LARGE')
      const ext = ((realTarget.match(/\.([a-z0-9]+)$/i) || [])[1] || '').toLowerCase()
      const types = {
        png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
        webp: 'image/webp', svg: 'image/svg+xml', md: 'text/markdown', markdown: 'text/markdown', txt: 'text/plain',
      }
      const contentType = types[ext]
      if (!contentType) throw userError('unsupported preview type', 415, 'UNSUPPORTED')
      return { name: basename(target), contentType, base64: readFileSync(realTarget).toString('base64') }
    },

    list(options = {}) {
      const { tasks, matched } = filterTasks(options)
      const offset = Number.isFinite(options.offset) ? Math.max(0, Math.floor(options.offset)) : 0
      return { tasks, matched, total: activeTasks().length, offset }
    },

    create(body = {}) {
      if (!isPlainObject(body)) throw userError('task payload must be an object')
      assertLabelKeys(body.labels)
      if (store.items.length >= MAX_TASKS) throw userError(`the wall already holds ${MAX_TASKS} notes`, 409, 'WALL_FULL')
      const task = buildTask(body)
      if (task.parentId && !store.items.some((item) => item.id === task.parentId)) {
        throw userError(`no parent task with id ${task.parentId}`, 404, 'NOT_FOUND')
      }
      assertBlockedByValid(task.id, task.blockedBy)
      // 设置周期但未显式给开始时间时，自动按 Crontab 填上下一次开始时间（若早于或等于截止时间 planEndAt）。
      if (task.recurrence && !task.recurrence.ended && !task.planStartAt) {
        const nextIso = nextCronIso(task.recurrence.cron)
        if (nextIso) {
          const endMs = task.planEndAt ? new Date(task.planEndAt).getTime() : NaN
          if (Number.isNaN(endMs) || new Date(nextIso).getTime() <= endMs) {
            task.planStartAt = nextIso
          } else {
            task.recurrence = { ...task.recurrence, ended: true }
            if (!has(body, 'color')) task.color = 'gray'
          }
        }
      }
      placeNewTask(task)
      store.items.push(task)
      if (task.parentId && task.status === 'planned') floorParentPlanned(task, nowIso())
      store.persist()
      emitChange('create', task.parentId ? [task.id, task.parentId] : [task.id])
      return { task: clone(task), warning: timeWarning(task) }
    },

    update(body = {}) {
      if (!isPlainObject(body)) throw userError('task payload must be an object')
      const id = textField(body.id, 'id', 80, true)
      const patch = isPlainObject(body.patch) ? body.patch : {}
      const index = store.items.findIndex((task) => task.id === id)
      if (index < 0) throw userError(`no task with id ${id}`, 404, 'NOT_FOUND')
      if (typeof body.baseUpdatedAt === 'string' && body.baseUpdatedAt && body.force !== true) {
        if (store.items[index].updatedAt && store.items[index].updatedAt !== body.baseUpdatedAt) {
          const err = userError('note was modified on another device; refresh or force overwrite', 409, 'CONFLICT')
          err.extra = { serverTask: clone(store.items[index]) }
          throw err
        }
      }
      const task = { ...store.items[index] }

      const prevCron = store.items[index].recurrence ? store.items[index].recurrence.cron : null
      if (has(patch, 'title')) task.title = textField(patch.title, 'title', MAX_TITLE, true)
      if (has(patch, 'note')) task.note = textField(patch.note, 'note', MAX_NOTE) ?? ''
      if (has(patch, 'appendNote')) {
        const extra = textField(patch.appendNote, 'appendNote', MAX_NOTE)
        if (extra) {
          const combined = task.note ? `${task.note.replace(/\s+$/, '')}\n${extra}` : extra
          if (combined.length > MAX_NOTE) throw userError(`note is longer than ${MAX_NOTE} characters`)
          task.note = combined
        }
      }
      if (has(patch, 'checkItems')) {
        task.note = setChecklistItemsInNote(task.note, patch.checkItems, true).note
      }
      if (has(patch, 'uncheckItems')) {
        task.note = setChecklistItemsInNote(task.note, patch.uncheckItems, false).note
      }
      if (has(patch, 'status')) task.status = statusField(patch.status)
      if (has(patch, 'archived')) task.archived = patch.archived === true
      if (has(patch, 'pinned')) task.pinned = patch.pinned === true
      if (has(patch, 'blockedBy')) {
        const nextDeps = normalizeBlockedBy(patch.blockedBy)
        assertBlockedByValid(task.id, nextDeps)
        task.blockedBy = nextDeps
      }
      if (has(patch, 'autoDispatchOnUnlock')) {
        task.autoDispatchOnUnlock = patch.autoDispatchOnUnlock === true
      }
      if (has(patch, 'recurrence')) {
        const prevHist = store.items[index].recurrence && Array.isArray(store.items[index].recurrence.history)
          ? store.items[index].recurrence.history
          : []
        const nextRec = normalizeRecurrence(patch.recurrence)
        if (nextRec && (!Array.isArray(patch.recurrence?.history) || patch.recurrence.history.length === 0) && prevHist.length > 0) {
          nextRec.history = prevHist
        }
        task.recurrence = nextRec
      }
      if (has(patch, 'labels')) { assertLabelKeys(patch.labels); task.labels = normalizeLabels(patch.labels) }
      if (has(patch, 'color')) task.color = colorField(patch.color)
      if (has(patch, 'x')) task.x = positionField(patch.x, 'x') ?? task.x
      if (has(patch, 'y')) task.y = positionField(patch.y, 'y') ?? task.y
      if (has(patch, 'workspaceId')) task.workspaceId = textField(patch.workspaceId, 'workspaceId', 200) ?? null
      if (has(patch, 'sessionId')) task.sessionId = textField(patch.sessionId, 'sessionId', 200) ?? null
      if (has(patch, 'parentId')) {
        const nextParent = textField(patch.parentId, 'parentId', 80) ?? null
        if (nextParent !== null) {
          if (nextParent === task.id) throw userError('a note cannot be its own parent', 400, 'PARENT_CYCLE')
          const parent = store.items.find((item) => item.id === nextParent)
          if (!parent) throw userError(`no parent task with id ${nextParent}`, 404, 'NOT_FOUND')
          const seen = new Set([task.id])
          let cur = parent
          while (cur) {
            if (seen.has(cur.id)) throw userError('parent link would create a cycle', 400, 'PARENT_CYCLE')
            seen.add(cur.id)
            cur = cur.parentId ? store.items.find((item) => item.id === cur.parentId) : null
          }
        }
        task.parentId = nextParent
      }
      if (has(patch, 'planStartAt')) task.planStartAt = isoField(patch.planStartAt, 'planStartAt')
      if (has(patch, 'planEndAt')) task.planEndAt = isoField(patch.planEndAt, 'planEndAt')
      // 设置/变更 Crontab 且本次未显式传 planStartAt 时，自动对齐下次开始时间（并尊重 planEndAt 截止边界）。
      if (has(patch, 'recurrence') && task.recurrence && !has(patch, 'planStartAt')) {
        if (task.recurrence.ended === true) {
          task.planStartAt = null
          if (!has(patch, 'color')) task.color = 'gray'
        } else if (!task.planStartAt || task.recurrence.cron !== prevCron) {
          const nextIso = nextCronIso(task.recurrence.cron)
          const endMs = task.planEndAt ? new Date(task.planEndAt).getTime() : NaN
          if (nextIso && (Number.isNaN(endMs) || new Date(nextIso).getTime() <= endMs)) {
            task.planStartAt = nextIso
            task.recurrence = { ...task.recurrence, ended: false }
          } else {
            task.planStartAt = null
            task.recurrence = { ...task.recurrence, ended: true }
          }
        }
      }

      // 显式清空：面板把被清空的字段名放在 clear 里，模型也可以这么做。
      const clearedFields = stringList(patch.clear, 'clear')
      for (const field of clearedFields) {
        if (field === 'note') task.note = ''
        else if (field === 'workspaceId') task.workspaceId = null
        else if (field === 'sessionId') task.sessionId = null
        else if (field === 'parentId') task.parentId = null
        else if (field === 'planStartAt') task.planStartAt = null
        else if (field === 'planEndAt') task.planEndAt = null
        else if (field === 'attachments') task.attachments = []
        else if (field === 'blockedBy') task.blockedBy = []
        else if (field === 'autoDispatchOnUnlock') task.autoDispatchOnUnlock = false
        else if (field === 'recurrence') task.recurrence = null
        else if (field === 'pinned') task.pinned = false
        else throw userError(`clear does not accept "${field}"`)
      }
      // 若周期卡因达到原截止时间而结束了（planStartAt 为空或 ended=true），当用户把截止时间改晚或清空时自动恢复下次开始时间。
      if (task.recurrence && (!task.planStartAt || task.recurrence.ended === true) && !has(patch, 'planStartAt') && !clearedFields.includes('planStartAt')
        && (has(patch, 'planEndAt') || clearedFields.includes('planEndAt'))) {
        const nextIso = nextCronIso(task.recurrence.cron)
        const endMs = task.planEndAt ? new Date(task.planEndAt).getTime() : NaN
        if (nextIso && (Number.isNaN(endMs) || new Date(nextIso).getTime() <= endMs)) {
          task.planStartAt = nextIso
          task.recurrence = { ...task.recurrence, ended: false }
        }
      }
      // 若手动设置了新的未来 planStartAt（且不晚于 planEndAt），清除 ended 标记。
      if (task.recurrence && has(patch, 'planStartAt') && task.planStartAt && task.recurrence.ended === true) {
        const startMs = new Date(task.planStartAt).getTime()
        const endMs = task.planEndAt ? new Date(task.planEndAt).getTime() : NaN
        if (!Number.isNaN(startMs) && (Number.isNaN(endMs) || startMs <= endMs)) {
          task.recurrence = { ...task.recurrence, ended: false }
        }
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

      const prevAttachments = (store.items[index].attachments || []).map((a) => a && a.path).filter(Boolean)
      const prevParentId = store.items[index].parentId
      const prevStatus = store.items[index].status
      const now = nowIso()
      let recurred = false
      // 周期性便签标记完成时自动推进到下一周期，重置为规划中并清空正文复选框。
      if (has(patch, 'status') && task.status === 'done' && prevStatus !== 'done' && task.recurrence && patch.skipRecurrence !== true) {
        advanceTaskRecurrence(task, now, false)
        task.status = 'planned'
        recurred = true
      }
      task.updatedAt = now
      store.items[index] = task
      if (has(patch, 'status') && !recurred) {
        cascadeStatus(task, now)
      }
      if ((has(patch, 'status') || has(patch, 'parentId')) && task.status === 'planned' && task.parentId) {
        floorParentPlanned(task, now)
      }
      let unlockedIds = []
      let autoDispatchIds = []
      if (has(patch, 'status') && !recurred && task.status === 'done' && prevStatus !== 'done') {
        const doneLike = (item) => item && (item.status === 'done' || item.status === 'cancelled')
        for (const candidate of store.items) {
          if (candidate.id === task.id || candidate.archived || doneLike(candidate)) continue
          if (!Array.isArray(candidate.blockedBy) || !candidate.blockedBy.includes(task.id)) continue
          const allClear = candidate.blockedBy.every((bid) => doneLike(store.items.find((x) => x.id === bid)))
          if (allClear) {
            unlockedIds.push(candidate.id)
            if (candidate.autoDispatchOnUnlock === true) autoDispatchIds.push(candidate.id)
          }
        }
      }
      store.persist()
      const nextAttSet = new Set((task.attachments || []).map((a) => a && a.path).filter(Boolean))
      const detachedAtts = prevAttachments.filter((p) => !nextAttSet.has(p))
      if (detachedAtts.length > 0) cleanupOrphanPastedImages(detachedAtts)
      emitChange('update', [task.id, prevParentId, task.parentId, ...unlockedIds].filter(Boolean))
      return {
        task: clone(task),
        warning: timeWarning(task),
        ...(recurred ? { recurred: true } : {}),
        ...(unlockedIds.length > 0 ? { unlockedIds, autoDispatchIds } : {}),
      }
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
      // 子任务不跟着消失：只解除父子关系，同时清理其他卡片对它的前置依赖。
      let detached = 0
      const now = nowIso()
      for (const task of store.items) {
        let changed = false
        if (task.parentId === id) {
          task.parentId = null
          detached += 1
          changed = true
        }
        if (Array.isArray(task.blockedBy) && task.blockedBy.indexOf(id) >= 0) {
          task.blockedBy = task.blockedBy.filter((bid) => bid !== id)
          changed = true
        }
        if (changed) task.updatedAt = now
      }
      store.persist()
      store.trash.unshift({ task: removed, deletedAt: nowIso() })
      let evictedPaths = []
      if (store.trash.length > TRASH_MAX) {
        const evicted = store.trash.splice(TRASH_MAX)
        evictedPaths = evicted.flatMap((e) => (e && e.task && Array.isArray(e.task.attachments) ? e.task.attachments.map((a) => a && a.path) : []))
      }
      store.persistTrash()
      if (evictedPaths.length > 0) cleanupOrphanPastedImages(evictedPaths)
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
      return { items: clone(activeTrash()), max: TRASH_MAX }
    },

    emptyTrash() {
      const count = store.trash.length
      const trashedPaths = store.trash.flatMap((e) => (e && e.task && Array.isArray(e.task.attachments) ? e.task.attachments.map((a) => a && a.path) : []))
      store.trash = []
      store.persistTrash()
      if (trashedPaths.length > 0) cleanupOrphanPastedImages(trashedPaths)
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
      return { version: STORE_VERSION, exportedAt: nowIso(), tasks: clone(activeTasks()), labelDefs: activeLabelDefs() }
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
        persistConfigFile()
      }
      store.persist()
      emitChange('import')
      return { mode, added, skipped, total: store.items.length }
    },

    /** 标签注册表 + 实际在用键值计数，供查询接口与 UI 下拉使用。 */
    labels() {
      const inUse = {}
      for (const task of activeTasks()) {
        for (const [k, v] of Object.entries(task.labels || {})) {
          if (!inUse[k]) inUse[k] = {}
          inUse[k][v] = (inUse[k][v] || 0) + 1
        }
      }
      return { defs: activeLabelDefs(), inUse }
    },

    /** 概览计数：活跃/归档/逾期/临期/回收站。 */
    stats() {
      const tasks = clone(activeTasks())
      const now = Date.now()
      const leadMs = normalizeRemind(configRef.current.remind).leadMinutes * 60000
      const byStatus = {}
      for (const s of STATUSES) byStatus[s] = 0
      let archived = 0
      let recurring = 0
      let recurringEnded = 0
      let overdue = 0
      let dueSoon = 0
      for (const task of tasks) {
        if (task.archived) { archived += 1; continue }
        if (task.parentId) continue
        if (task.recurrence) {
          if (isRecurrenceEnded(task)) recurringEnded += 1
          else recurring += 1
          continue
        }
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
        recurring,
        recurringEnded,
        byStatus,
        pending: byStatus.planned + byStatus.active,
        overdue,
        dueSoon,
        trash: activeTrash().length,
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

    /** 周期任务触发：多标签竞争去重，复用 planEndAt 作为循环截止时间，记录 lastRunAt/history 并在定时触发时自动推进下一周期。 */
    triggerRecurrence(body = {}) {
      if (!isPlainObject(body)) throw userError('recur-run payload must be an object')
      const id = textField(body.id, 'id', 80, true)
      const manual = body.manual === true
      const recordRun = body.recordRun === true
      const task = store.items.find((item) => item.id === id)
      if (!task) throw userError(`no task with id ${id}`, 404, 'NOT_FOUND')
      if (!task.recurrence) throw userError('task does not have recurrence configured', 400, 'RECURRENCE_INVALID')
      const now = nowIso()
      if (recordRun) {
        const hist = normalizeRecurHistory(task.recurrence.history)
        const entry = {
          at: typeof body.at === 'string' && body.at ? body.at : now,
          sessionId: typeof body.sessionId === 'string' && body.sessionId.trim() ? body.sessionId.trim().slice(0, 200) : (task.sessionId || null),
          space: task.recurrence.execSpace,
          status: body.status === 'error' ? 'error' : 'ok',
        }
        if (hist.length > 0 && Math.abs(new Date(entry.at).getTime() - new Date(hist[hist.length - 1].at).getTime()) < 90_000) {
          hist[hist.length - 1] = { ...hist[hist.length - 1], ...entry }
        } else {
          hist.push(entry)
        }
        task.recurrence = { ...task.recurrence, history: hist.slice(-MAX_RECUR_HISTORY) }
        task.updatedAt = now
        store.persist()
        emitChange('recur-run', [task.id])
        return { recorded: true, task: clone(task) }
      }
      const nowMs = new Date(now).getTime()
      if (!manual) {
        if (task.archived || task.recurrence.autoRun !== true || task.recurrence.ended === true || task.recurrence.paused === true) {
          return { triggered: false, ended: isRecurrenceEnded(task), paused: task.recurrence.paused === true, task: clone(task), execSpace: task.recurrence.execSpace }
        }
        const anchor = task.planStartAt
        const anchorMs = anchor ? new Date(anchor).getTime() : NaN
        const endMs = task.planEndAt ? new Date(task.planEndAt).getTime() : NaN
        const hasEnd = !Number.isNaN(endMs)
        if (Number.isNaN(anchorMs)) {
          return { triggered: false, ended: hasEnd, task: clone(task), execSpace: task.recurrence.execSpace }
        }
        // 已超过循环截止时间（下次触发晚于截止时间，或当前时间已超出截止时间 5 分钟以上）→ 静默结束并改为灰色不再补发
        if (hasEnd && (anchorMs > endMs || nowMs > endMs + 5 * 60 * 1000)) {
          task.planStartAt = null
          task.color = 'gray'
          task.recurrence = { ...task.recurrence, ended: true }
          task.updatedAt = now
          store.persist()
          emitChange('recur-run', [task.id])
          return { triggered: false, ended: true, task: clone(task), execSpace: task.recurrence.execSpace }
        }
        if (nowMs < anchorMs) {
          return { triggered: false, ended: false, task: clone(task), execSpace: task.recurrence.execSpace }
        }
        const lastMs = task.recurrence.lastRunAt ? new Date(task.recurrence.lastRunAt).getTime() : NaN
        if (!Number.isNaN(lastMs) && lastMs >= anchorMs) {
          return { triggered: false, ended: false, task: clone(task), execSpace: task.recurrence.execSpace }
        }
        advanceTaskRecurrence(task, now, true)
      } else {
        task.recurrence = { ...task.recurrence, lastRunAt: now }
        if (isRecurrenceEnded(task)) task.color = 'gray'
      }
      const nextHist = normalizeRecurHistory(task.recurrence.history)
      nextHist.push({
        at: now,
        sessionId: typeof body.sessionId === 'string' && body.sessionId.trim() ? body.sessionId.trim().slice(0, 200) : (task.sessionId || null),
        space: task.recurrence.execSpace,
        status: 'ok',
      })
      task.recurrence = { ...task.recurrence, history: nextHist.slice(-MAX_RECUR_HISTORY) }
      task.updatedAt = now
      store.persist()
      emitChange('recur-run', [task.id])
      return { triggered: true, ended: isRecurrenceEnded(task), task: clone(task), execSpace: task.recurrence.execSpace }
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
      const data = { version: STORE_VERSION, exportedAt: nowIso(), tasks: clone(activeTasks()), labelDefs: activeLabelDefs() }
      if (fmt === 'json') return { format: fmt, text: JSON.stringify(data, null, 2) }
      if (fmt === 'md') {
        const lines = ['# Sticky Wall', '']
        const recurringItems = data.tasks.filter((t) => Boolean(t.recurrence))
        if (recurringItems.length > 0) {
          lines.push('## recurring', '')
          for (const t of recurringItems) {
            const tag = isRecurrenceEnded(t) ? 'RECURRING_ENDED' : 'RECURRING'
            lines.push(`- [${t.id}] [${tag}: ${t.recurrence.cron}] ${t.title}${t.archived ? ' (archived)' : ''}`)
            if (t.note) lines.push(`  ${t.note.replace(/\n/g, '\n  ')}`)
          }
          lines.push('')
        }
        for (const s of STATUSES) {
          const items = data.tasks.filter((t) => !t.recurrence && t.status === s)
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
      const rows = [['id', 'title', 'status', 'archived', 'pinned', 'color', 'parentId', 'workspaceId', 'sessionId', 'planStartAt', 'planEndAt', 'blockedBy', 'recurrence', 'note'].join(',')]
      for (const t of data.tasks) {
        const depStr = Array.isArray(t.blockedBy) ? t.blockedBy.join(';') : ''
        const ended = isRecurrenceEnded(t)
        const recurStr = t.recurrence ? `${t.recurrence.cron}|${t.recurrence.execSpace}${t.recurrence.autoRun ? '|auto' : ''}${ended ? '|ended' : ''}` : ''
        rows.push([t.id, t.title, t.recurrence ? (ended ? 'recurring_ended' : 'recurring') : t.status, t.archived, t.pinned === true, t.color || DEFAULT_NOTE_COLOR, t.parentId, t.workspaceId, t.sessionId, t.planStartAt, t.planEndAt, depStr, recurStr, t.note].map(esc).join(','))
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
      const hasPinned = has(patch, 'pinned')
      const hasLabels = has(patch, 'labels')
      const hasColor = has(patch, 'color')
      const hasWorkspace = has(patch, 'workspaceId')
      const hasSession = has(patch, 'sessionId')
      const hasStart = has(patch, 'planStartAt')
      const hasEnd = has(patch, 'planEndAt')

      const nextStatus = hasStatus ? statusField(patch.status) : undefined
      const nextArchived = hasArchived ? patch.archived === true : undefined
      const nextPinned = hasPinned ? patch.pinned === true : undefined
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
        if (hasStatus && !task.recurrence) {
          task.status = nextStatus
          cascadeStatus(task, now)
          if (task.status === 'planned' && task.parentId) floorParentPlanned(task, now)
        }
        if (hasArchived) task.archived = nextArchived
        if (hasPinned) task.pinned = nextPinned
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

    /** 按列数把活跃墙主便签码齐（排除归档与子任务）；支持 groupBy: 'none' | 'status' | 'workspace' 分区整理。 */
    arrangeGrid(body = {}) {
      const columns = Number.isFinite(body.columns) ? Math.max(1, Math.min(12, Math.floor(body.columns))) : GRID_COLUMNS
      const groupBy = body.groupBy === 'status' || body.groupBy === 'workspace' ? body.groupBy : 'none'
      const topTasks = store.items.filter((task) => !task.archived && !task.parentId)
      if (topTasks.length === 0) return { count: 0, groupBy }

      const sortPeers = (a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1
        const leftRank = a.recurrence ? STATUSES.length : STATUSES.indexOf(a.status)
        const rightRank = b.recurrence ? STATUSES.length : STATUSES.indexOf(b.status)
        if (leftRank !== rightRank) return leftRank - rightRank
        return String(b.updatedAt).localeCompare(String(a.updatedAt))
      }

      if (groupBy === 'none') {
        const ordered = [...topTasks].sort(sortPeers)
        const positions = ordered.map((task, index) => ({
          id: task.id,
          x: 24 + (index % columns) * GRID_STEP_X,
          y: 24 + Math.floor(index / columns) * GRID_STEP_Y,
        }))
        return { ...operations.arrange({ positions }), groupBy }
      }

      const buckets = new Map()
      if (groupBy === 'status') {
        for (const key of ['active', 'planned', 'recurring', 'done', 'cancelled']) buckets.set(key, [])
        for (const task of topTasks) {
          const key = task.recurrence ? 'recurring' : (STATUSES.includes(task.status) ? task.status : 'planned')
          buckets.get(key).push(task)
        }
      } else {
        for (const task of topTasks) {
          const key = task.workspaceId || '__unlinked__'
          if (!buckets.has(key)) buckets.set(key, [])
          buckets.get(key).push(task)
        }
      }

      const positions = []
      let curY = 24
      for (const [, list] of buckets.entries()) {
        if (list.length === 0) continue
        list.sort(sortPeers)
        for (let i = 0; i < list.length; i += 1) {
          positions.push({
            id: list[i].id,
            x: 24 + (i % columns) * GRID_STEP_X,
            y: curY + Math.floor(i / columns) * GRID_STEP_Y,
          })
        }
        const rows = Math.ceil(list.length / columns)
        curY += rows * GRID_STEP_Y + 44
      }
      if (positions.length === 0) return { count: 0, groupBy }
      return { ...operations.arrange({ positions }), groupBy }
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
      const promoteParent = body.markParentActive === true && !parent.recurrence && parent.status !== 'done' && parent.status !== 'cancelled'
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
      if (!isLink && isUnsafeLocalPath(target)) {
        throw userError('attachment path must be a local absolute path', 400, 'ATTACHMENT_INVALID')
      }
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
        if (isUnsafeLocalPath(target) || !isAbsolute(target)) {
          throw userError('attachment path must be a local absolute path', 400, 'ATTACHMENT_INVALID')
        }
        const ext = extname(target).toLowerCase()
        if (BLOCKED_OPEN_EXTS.has(ext)) {
          throw userError(`executable attachments (${ext}) cannot be opened directly`, 400, 'ATTACHMENT_INVALID')
        }
        if (!existsSync(target)) throw userError(`attachment not found: ${target}`, 404, 'NOT_FOUND')
        let realTarget = target
        try { realTarget = realpathSync(target) } catch { throw userError(`attachment not found: ${target}`, 404, 'NOT_FOUND') }
        if (isUnsafeLocalPath(realTarget)) {
          throw userError('attachment path must be a local absolute path', 400, 'ATTACHMENT_INVALID')
        }
        const realExt = extname(realTarget).toLowerCase()
        if (BLOCKED_OPEN_EXTS.has(realExt)) {
          throw userError(`executable attachments (${realExt}) cannot be opened directly`, 400, 'ATTACHMENT_INVALID')
        }
        const stat = statSync(realTarget)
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

    /** 将剪贴板粘贴的 base64 图片保存到本机附件目录并返回路径，供面板直接挂为便签附件。 */
    pasteImage(body = {}) {
      if (!isPlainObject(body)) throw userError('pasteImage payload must be an object')
      let mime = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : ''
      let b64 = typeof body.base64 === 'string' ? body.base64.trim() : ''
      if (typeof body.dataUrl === 'string' && body.dataUrl.trim()) {
        const m = /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=\s]+)$/i.exec(body.dataUrl.trim())
        if (!m) throw userError('unsupported or invalid image data URL', 400, 'ATTACHMENT_INVALID')
        mime = m[1].toLowerCase()
        b64 = m[2].replace(/\s+/g, '')
      }
      const extMap = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' }
      const ext = extMap[mime]
      if (!ext || !b64) throw userError('only PNG/JPEG/WEBP/GIF images are supported', 400, 'ATTACHMENT_INVALID')
      const buf = Buffer.from(b64, 'base64')
      if (buf.length === 0 || buf.length > 10 * 1024 * 1024) {
        throw userError('image must be between 1 byte and 10 MiB', 400, 'ATTACHMENT_INVALID')
      }
      if (!hasValidImageMagic(buf, mime)) {
        throw userError('file header does not match declared image type', 400, 'ATTACHMENT_INVALID')
      }
      const attachDir = join(DATA_DIR, 'attachments')
      mkdirSync(attachDir, { recursive: true })
      const stamp = new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14)
      const fileName = `paste-${stamp}-${randomUUID().replace(/-/g, '').slice(0, 6)}.${ext}`
      const filePath = join(attachDir, fileName)
      writeFileSync(filePath, buf)
      const displayName = typeof body.name === 'string' && body.name.trim()
        ? body.name.trim().slice(0, 120)
        : fileName
      return { path: filePath, name: displayName, size: buf.length, kind: 'file' }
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

  // 每次读写前先看 tasks.json / trash.json 是否被外部改过（standalone/server）；
  // client 模式下，全部写操作自动透传到 Server 串行落盘，天然零冲突。
  const SYNC_WRITE_OPS = new Set([
    'create', 'update', 'arrange', 'remove', 'split', 'restore', 'emptyTrash',
    'bulkUpdate', 'arrangeGrid', 'archive', 'unarchive', 'duplicate', 'postpone',
    'triggerRecurrence', 'importWall',
  ])
  const localRawOps = {}
  for (const key of ['state', 'list', 'create', 'update', 'arrange', 'remove', 'split', 'restore', 'emptyTrash', 'trash', 'exportWall', 'importWall', 'bulkUpdate', 'arrangeGrid', 'archive', 'unarchive', 'duplicate', 'postpone', 'triggerRecurrence', 'stats', 'exportText', 'labels', 'open', 'serveFile']) {
    const operation = operations[key]
    localRawOps[key] = (...args) => {
      syncExternal()
      return operation(...args)
    }
    operations[key] = (...args) => {
      if (SYNC_WRITE_OPS.has(key) && isClientMode() && syncClient) {
        return syncClient.forwardOp(key, args[0])
      }
      syncExternal()
      return operation(...args)
    }
  }
  operations.subscribe = subscribe
  operations.rev = () => rev

  syncServer = createSyncServer({
    getConfig: () => configRef.current.sync,
    getSnapshotData: () => {
      syncExternal()
      return {
        tasks: store.read(),
        trash: clone(store.trash),
        labelDefs: normalizeLabelDefs(configRef.current.labelDefs),
        workspaces: workspaceOptions(ctx).map((item) => ({ id: item.id, title: item.title || item.id })),
      }
    },
    executeOp: (op, payload) => {
      if (op === 'updateLabelDefs') {
        const defs = normalizeLabelDefs(payload && payload.labelDefs)
        configRef.current = { ...configRef.current, labelDefs: defs }
        persistConfigFile()
        emitChange('config', [], 'sync')
        return { labelDefs: defs }
      }
      if (!localRawOps[op]) throw userError(`unknown sync operation: ${op}`, 400, 'SYNC_OP_FORBIDDEN')
      return runWithSource('sync', () => localRawOps[op](payload))
    },
    getRev: () => rev,
    subscribe,
    version: PLUGIN_VERSION,
    log: (msg) => log(ctx, msg),
  })

  syncClient = createSyncClient({
    getConfig: () => configRef.current.sync,
    cacheFile: SYNC_CACHE_FILE,
    onMirrorUpdate: (reason) => emitChange(reason || 'sync', [], 'sync'),
    log: (msg) => log(ctx, msg),
  })

  const syncController = {
    applyRole: () => applySyncRole(),
    dispose: async () => {
      if (syncClient) syncClient.stop()
      if (syncServer) await syncServer.stop()
    },
  }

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

  /** 省略 workspaceId 时，按当前会话 cwd 匹配注册工作区（兼容 0.4+ 多目录环境，取最长前缀），自动关联。 */
  async function defaultWorkspaceId(exec) {
    const wd = wdRef && wdRef.current
    if (!wd || typeof wd.ensure !== 'function' || !exec || !exec.agent) return null
    try {
      const cwd = await wd.ensure(exec.agent, exec.signal)
      if (!cwd) return null
      const norm = (value) => String(value).replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
      const target = norm(cwd)
      let bestId = null
      let bestLen = -1
      for (const option of workspaceOptions(ctx)) {
        const dirs = Array.isArray(option.paths) && option.paths.length > 0
          ? option.paths
          : (option.path ? [option.path] : [])
        for (const dir of dirs) {
          if (!dir) continue
          const base = norm(dir)
          if ((target === base || target.startsWith(`${base}/`)) && base.length > bestLen) {
            bestId = option.id
            bestLen = base.length
          }
        }
      }
      return bestId
    } catch {
      return null
    }
  }

  function workspaceTitle(id) {
    const found = workspaceOptions(ctx).find((item) => item.id === id)
    return found ? found.title : id
  }

  return { operations, renderList, defaultWorkspaceId, workspaceTitle, runWithSource, syncController }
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
 * 为 LLM 创建便签规范化正文：
 * - 将普通无序列表（- / * / +，不含代码块与已有复选框）默认升级为 "- [ ] ..." 交互式清单；
 * - 若提供 checklist 数组，格式化为 "- [ ] ..." 并拼接到正文末尾。
 */
function formatAgentNote(note, checklist) {
  let text = typeof note === 'string' ? note : ''
  if (text) {
    const lines = text.split(/\r?\n/)
    let inFence = false
    const nextLines = lines.map((line) => {
      if (/^\s*```/.test(line)) {
        inFence = !inFence
        return line
      }
      if (inFence) return line
      if (/^\s*[-*+]\s+\[[ xX]\]/.test(line)) return line
      const m = /^(\s*)[-*+]\s+(.+)$/.exec(line)
      if (m) return `${m[1]}- [ ] ${m[2]}`
      return line
    })
    text = nextLines.join('\n')
  }
  if (Array.isArray(checklist) && checklist.length > 0) {
    const items = checklist
      .map((item) => (typeof item === 'string' ? item.trim() : ''))
      .filter(Boolean)
      .map((item) => (/^[-*+]\s+\[[ xX]\]/.test(item) ? item : `- [ ] ${item.replace(/^[-*+]\s+/, '')}`))
    if (items.length > 0) {
      const block = items.join('\n')
      text = text.trim() ? `${text.replace(/\s+$/, '')}\n\n${block}` : block
    }
  }
  return text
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
      description: 'List sticky-wall notes (read-only). Default: pending one-off (planned+active) + active recurring; excludes archived and [RECURRING_ENDED]. Active recurring="[RECURRING: ...]", ended="[RECURRING_ENDED: ...]". Call before update/split/delete to get ids.',
      parameters: {
        status: { type: 'string', enum: ['pending', 'planned', 'active', 'done', 'cancelled', 'all'], description: 'Filter status (default pending).' },
        workspace: { type: 'string', description: 'Workspace id or title substring.' },
        session: { type: 'string', description: 'Session id substring.' },
        query: { type: 'string', description: 'Title/body substring.' },
        limit: { type: 'number', description: 'Max notes, 1-50 (default 20).' },
        offset: { type: 'number', description: 'Paging offset (default 0).' },
        includeBody: { type: 'boolean', description: 'Include full body, blockedBy & attachment ids.' },
        archived: { type: 'string', enum: ['exclude', 'only', 'include'], description: 'Archive scope (default exclude).' },
        label: { type: 'string', description: '"k=v" exact, "k=prefix/" prefix, or "k" exists.' },
        recurring: { type: 'boolean', description: 'true=recurring only, false=one-off only.' },
        recurringEnded: { type: 'boolean', description: 'true=only [RECURRING_ENDED], false=exclude ended.' },
        schedule: { type: 'string', enum: ['overdue', 'today', 'week', 'later', 'unscheduled'], description: 'Schedule bucket.' },
        pinned: { type: 'boolean', description: 'Filter pinned state.' },
        blocked: { type: 'boolean', description: 'Filter unmet blockedBy state.' },
        id: { type: 'string', description: 'Exact task id lookup (bypasses status/archive filters).' },
        parentId: { type: 'string', description: 'List subtasks of this parent id.' },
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
          recurring: args.recurring,
          recurringEnded: args.recurringEnded,
          schedule: args.schedule,
          pinned: args.pinned,
          blocked: args.blocked,
          id: args.id,
          parentId: args.parentId,
        })
        return { text: renderList(result, args.includeBody === true) }
      },
    },
    {
      name: 'todo_create',
      description: 'Create a sticky-wall note directly in ONE call — do NOT call todo_load_tools, todo_list, shell date checks, or inspect plugin source files first. '
        + 'Only title is required; workspaceId & sessionId auto-link when omitted (pass "" to unlink). '
        + 'Format actionable steps as "- [ ] ..." checklist lines or via checklist[]. '
        + 'For recurring cards (循环卡), set recurrence (clean 5-field interval cron ONLY, e.g. "*/2 * * * *" or "5-59/4 * * * *" — NEVER hardcode dates/timestamps in cron) and put start/end bounds in planStartAt & planEndAt (accepts today\'s local "HH:mm" or ISO; defaults peach, auto-stops & turns gray Ⓓ after planEndAt).',
      parameters: {
        title: { type: 'string', required: true, description: 'Title, 1-200 chars.' },
        note: { type: 'string', description: 'Body (<=4000 chars); use "- [ ] ..." for checklist items.' },
        checklist: { type: 'array', items: { type: 'string' }, description: 'Interactive "- [ ] ..." items appended to note.' },
        status: { type: 'string', enum: ['planned', 'active', 'done', 'cancelled'], description: 'One-off status (default planned; ignored for recurring).' },
        color: { type: 'string', enum: NOTE_COLORS, description: 'Paper color (default peach for recurring, cream for one-off).' },
        parentId: { type: 'string', description: 'Parent task id to create as subtask.' },
        workspaceId: { type: 'string', description: 'Workspace id (omit to auto-link current).' },
        sessionId: { type: 'string', description: 'Session id (omit to auto-link current; "" unlinks).' },
        planStartAt: { type: 'string', description: 'Start/first run time: today\'s local "HH:mm" (e.g. "14:30") or ISO.' },
        planEndAt: { type: 'string', description: 'End/cutoff time: "HH:mm" or ISO. For recurring cards, stops auto-run & turns gray (Ⓓ) after this inclusive cutoff.' },
        attachments: { type: 'array', items: { type: 'string' }, description: '"name::path", path, or URL (<=20).' },
        labels: { type: 'object', description: 'K/V labels (<=12 pairs).' },
        pinned: { type: 'boolean', description: 'Pin to top (default false).' },
        blockedBy: { type: 'array', items: { type: 'string' }, description: 'Prerequisite task ids (no cycles).' },
        autoDispatchOnUnlock: { type: 'boolean', description: 'Auto-dispatch to linked/current session when all blockedBy tasks finish.' },
        recurrence: {
          type: 'object',
          description: 'Recurring schedule (clean interval cron ONLY; pair with planStartAt & planEndAt for bounded windows).',
          properties: {
            cron: { type: 'string', description: '5-field crontab (min hour dom mon dow), e.g. "*/2 * * * *", "5-59/4 * * * *", "0 9 * * 1-5".' },
            execSpace: { type: 'string', enum: ['current_session', 'new_session'], description: 'Default current_session.' },
            autoRun: { type: 'boolean', description: 'Auto-dispatch on schedule (default false).' },
            paused: { type: 'boolean', description: 'Temporarily pause auto-run without ending recurrence.' },
          },
          required: ['cron'],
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
        const note = formatAgentNote(args.note, args.checklist)
        const result = await asAgent(() => operations.create({
          title: args.title,
          note,
          status: args.status,
          color: args.color ?? (args.recurrence ? 'peach' : undefined),
          parentId: args.parentId,
          workspaceId,
          sessionId,
          planStartAt: args.planStartAt,
          planEndAt: args.planEndAt,
          attachments: args.attachments,
          labels: args.labels,
          pinned: args.pinned,
          blockedBy: args.blockedBy,
          autoDispatchOnUnlock: args.autoDispatchOnUnlock,
          recurrence: args.recurrence,
        }))
        const lines = [
          result.task.recurrence
            ? `Created [RECURRING] [${result.task.id}] ${result.task.title} — cron "${result.task.recurrence.cron}" (execSpace: ${result.task.recurrence.execSpace}, autoRun: ${result.task.recurrence.autoRun})`
            : `Created [${result.task.id}] ${result.task.title} — ${result.task.status}`,
        ]
        if (result.task.parentId) lines.push(`subtask of ${result.task.parentId}`)
        if (result.task.planStartAt && result.task.recurrence) lines.push(`next ${shortWhen(result.task.planStartAt)}`)
        if (result.task.planEndAt && result.task.recurrence) lines.push(`until ${shortWhen(result.task.planEndAt)}`)
        if (result.task.recurrence && !result.task.planEndAt) {
          const cronParts = String(result.task.recurrence.cron || '').split(' ')
          if (cronParts.length === 5 && cronParts[2] !== '*' && cronParts[3] !== '*') {
            lines.push('tip: do not hardcode a one-day end date into cron; use a clean interval cron (e.g. "*/2 * * * *") with planStartAt + planEndAt so the card auto-ends (ended=true, gray Ⓓ) after the final run')
          }
        }
        if (result.task.workspaceId) lines.push(`workspace ${workspaceTitle(result.task.workspaceId)}`)
        if (result.task.sessionId) lines.push(`session ${result.task.sessionId}`)
        if (result.warning) lines.push(`warning: ${result.warning}`)
        return { text: lines.join('\n') }
      },
    },
    {
      name: 'todo_update',
      description: 'Update one note (title, partial checklist/note edits, status for one-off, color, parentId, pinned, blockedBy, recurrence, workspace/session, times, attachments, labels, clear[]).',
      parameters: {
        id: { type: 'string', required: true, description: 'Task id from todo_list.' },
        title: { type: 'string', description: 'New title (non-empty).' },
        note: { type: 'string', description: 'Replace full body (prefer checkItems/append* for partial edits).' },
        appendNote: { type: 'string', description: 'Append text to body.' },
        appendChecklist: { type: 'array', items: { type: 'string' }, description: 'Append "- [ ] ..." items.' },
        checkItems: { type: 'array', items: { oneOf: [{ type: 'number' }, { type: 'string' }] }, description: 'Check items by 0-based index or substring.' },
        uncheckItems: { type: 'array', items: { oneOf: [{ type: 'number' }, { type: 'string' }] }, description: 'Uncheck items by 0-based index or substring.' },
        status: { type: 'string', enum: ['planned', 'active', 'done', 'cancelled'], description: 'One-off status.' },
        color: { type: 'string', enum: NOTE_COLORS, description: 'Paper color.' },
        workspaceId: { type: 'string', description: 'Link workspace id (use clear to unlink).' },
        sessionId: { type: 'string', description: 'Link session id (use clear to unlink).' },
        parentId: { type: 'string', description: 'Attach under parent id (use clear to detach).' },
        planStartAt: { type: 'string', description: 'Start/next run ("HH:mm" or ISO).' },
        planEndAt: { type: 'string', description: 'End/recurrence cutoff ("HH:mm" or ISO; extending/clearing resumes ended recurrence).' },
        clear: { type: 'array', items: { type: 'string' }, description: 'Fields to clear: note, workspaceId, sessionId, parentId, planStartAt, planEndAt, attachments, blockedBy, recurrence, pinned.' },
        addAttachments: { type: 'array', items: { type: 'string' }, description: 'Add "name::path", path, or URL.' },
        removeAttachments: { type: 'array', items: { type: 'string' }, description: 'Remove attachment ids.' },
        labels: { type: 'object', description: 'Replace K/V labels ({} clears).' },
        pinned: { type: 'boolean', description: 'Pin/unpin.' },
        blockedBy: { type: 'array', items: { type: 'string' }, description: 'Replace dependency ids ([] clears).' },
        autoDispatchOnUnlock: { type: 'boolean', description: 'Auto-dispatch when all blockedBy prerequisites finish.' },
        baseUpdatedAt: { type: 'string', description: 'Optional optimistic lock timestamp; returns 409 CONFLICT if modified elsewhere.' },
        recurrence: {
          type: 'object',
          description: 'Set recurrence (use clear:["recurrence"] to remove).',
          properties: {
            cron: { type: 'string', description: '5-field interval crontab.' },
            execSpace: { type: 'string', enum: ['current_session', 'new_session'] },
            autoRun: { type: 'boolean' },
            paused: { type: 'boolean', description: 'Temporarily pause/resume auto-run.' },
            ended: { type: 'boolean' },
          },
          required: ['cron'],
        },
      },
      output: toolOutput(),
      async execute(args) {
        const patch = {}
        for (const field of ['title', 'note', 'appendNote', 'checkItems', 'uncheckItems', 'status', 'color', 'workspaceId', 'sessionId', 'parentId', 'planStartAt', 'planEndAt', 'labels', 'pinned', 'blockedBy', 'autoDispatchOnUnlock', 'recurrence']) {
          if (args[field] !== undefined) patch[field] = args[field]
        }
        if (Array.isArray(args.appendChecklist) && args.appendChecklist.length > 0) {
          const formatted = formatAgentNote('', args.appendChecklist)
          if (formatted) {
            patch.appendNote = patch.appendNote ? `${patch.appendNote}\n${formatted}` : formatted
          }
        }
        for (const field of ['clear', 'addAttachments', 'removeAttachments']) {
          if (args[field] !== undefined) patch[field] = args[field]
        }
        const result = await asAgent(() => operations.update({ id: args.id, patch, baseUpdatedAt: args.baseUpdatedAt }))
        const lines = [
          result.task.recurrence
            ? `Updated [RECURRING] [${result.task.id}] ${result.task.title} — cron "${result.task.recurrence.cron}" (execSpace: ${result.task.recurrence.execSpace}, autoRun: ${result.task.recurrence.autoRun}${result.task.recurrence.paused ? ', paused' : ''})`
            : `Updated [${result.task.id}] ${result.task.title} — ${result.task.status}`,
        ]
        if (result.recurred) lines.push(`recurred to next cycle (${result.task.planStartAt || result.task.planEndAt || 'next'})`)
        if (Array.isArray(result.unlockedIds) && result.unlockedIds.length > 0) {
          lines.push(`unlocked dependent notes: ${result.unlockedIds.join(', ')}`)
        }
        if (result.warning) lines.push(`warning: ${result.warning}`)
        if (result.task.parentId) lines.push(`subtask of ${result.task.parentId}`)
        return { text: lines.join('\n') }
      },
    },
    {
      name: 'todo_split',
      description: 'Split one note into 1-12 subtasks inheriting parent status, workspace & session.',
      parameters: {
        id: { type: 'string', required: true, description: 'Parent task id.' },
        subtasks: { type: 'array', items: { type: 'string' }, description: '1-12 subtask titles.' },
        note: { type: 'string', description: 'Optional body for each subtask.' },
        status: { type: 'string', enum: ['planned', 'active', 'done', 'cancelled'], description: 'Defaults to parent status.' },
        markParentActive: { type: 'boolean', description: 'Set planned parent to active (default false).' },
        inheritWorkspace: { type: 'boolean', description: 'Inherit parent workspace (default true).' },
      },
      output: toolOutput(),
      async execute(args) {
        const result = await asAgent(() => operations.split({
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
      description: 'Move one note to trash (recoverable via todo_restore; detaches subtasks).',
      parameters: { id: { type: 'string', required: true, description: 'Task id.' } },
      output: toolOutput(),
      async execute(args) {
        const result = await asAgent(() => operations.remove({ id: args.id }))
        const lines = [`Deleted [${result.id}] ${result.title} (moved to trash)`]
        if (result.detached > 0) lines.push(`detached ${result.detached} subtask(s)`)
        return { text: lines.join('\n') }
      },
    },
    {
      name: 'todo_restore',
      description: 'Restore a trashed note back to the wall.',
      parameters: { id: { type: 'string', required: true, description: 'Trashed task id.' } },
      output: toolOutput(),
      async execute(args) {
        const result = await asAgent(() => operations.restore({ id: args.id }))
        return { text: `Restored [${result.task.id}] ${result.task.title} — ${result.task.status}` }
      },
    },
    {
      name: 'todo_bulk_update',
      description: 'Patch up to 50 notes at once (status, color, workspaceId, sessionId, times, labels, pinned).',
      parameters: {
        ids: { type: 'array', items: { type: 'string' }, required: true, description: '1-50 task ids.' },
        status: { type: 'string', enum: ['planned', 'active', 'done', 'cancelled'] },
        color: { type: 'string', enum: NOTE_COLORS },
        workspaceId: { type: 'string', description: '"" unlinks.' },
        sessionId: { type: 'string', description: '"" unlinks.' },
        planStartAt: { type: 'string', description: '"HH:mm", ISO, or "" clears.' },
        planEndAt: { type: 'string', description: '"HH:mm", ISO, or "" clears.' },
        labels: { type: 'object', description: 'Replace labels ({} clears).' },
        pinned: { type: 'boolean' },
      },
      output: toolOutput(),
      async execute(args) {
        const patch = {}
        for (const field of ['status', 'color', 'workspaceId', 'sessionId', 'planStartAt', 'planEndAt', 'labels', 'pinned']) {
          if (args[field] !== undefined) patch[field] = args[field]
        }
        const result = await asAgent(() => operations.bulkUpdate({ ids: args.ids, patch }))
        const lines = [`Bulk updated ${result.updated} note(s)`]
        if (result.failed.length > 0) lines.push(`not found: ${result.failed.join(', ')}`)
        return { text: lines.join('\n') }
      },
    },
    {
      name: 'todo_arrange',
      description: 'Tidy active top-level notes into a grid (optionally partitioned by status or workspace).',
      parameters: {
        columns: { type: 'number', description: '1-12 (default 4).' },
        groupBy: { type: 'string', enum: ['none', 'status', 'workspace'], description: 'Partition layout: none (default), status, or workspace.' },
      },
      output: toolOutput(),
      async execute(args) {
        const result = await asAgent(() => operations.arrangeGrid({ columns: args.columns, groupBy: args.groupBy }))
        const suffix = result.groupBy && result.groupBy !== 'none' ? ` (grouped by ${result.groupBy})` : ''
        return { text: `Arranged ${result.count} note(s) into a grid${suffix}` }
      },
    },
    {
      name: 'todo_archive',
      description: 'Archive 1-50 notes (hides from active wall, keeps status).',
      parameters: { ids: { type: 'array', items: { type: 'string' }, required: true, description: '1-50 task ids.' } },
      output: toolOutput(),
      async execute(args) {
        const result = await asAgent(() => operations.archive({ ids: args.ids }))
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
        const result = await asAgent(() => operations.unarchive({ ids: args.ids }))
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
        const result = await asAgent(() => operations.emptyTrash())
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
        const result = await asAgent(() => operations.importWall({ mode: args.mode, tasks, labelDefs }))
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
        const result = await asAgent(() => operations.duplicate({ id: args.id }))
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
        const result = await asAgent(() => operations.postpone({ id: args.id, days: args.days }))
        return { text: `Postponed [${result.task.id}] by ${result.days} day(s) to ${result.task.planEndAt}` }
      },
    },
    {
      name: 'todo_labels',
      description: 'Read or manage the label preset registry (config.labelDefs) plus in-use key=value counts across the wall. '
        + 'Call with no arguments to inspect defs and inUse; pass set and/or removeKeys to update preset keys and values.',
      parameters: {
        set: {
          type: 'object',
          description: 'Optional map of { key: [value1, value2, ...] } to add or update in the preset label registry.',
        },
        removeKeys: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional preset label keys to remove from the registry.',
        },
      },
      output: toolOutput(),
      async execute(args = {}) {
        const hasSet = isPlainObject(args.set) && Object.keys(args.set).length > 0
        const hasRemove = Array.isArray(args.removeKeys) && args.removeKeys.length > 0
        if (hasSet || hasRemove) {
          const cur = { ...(operations.labels().defs || {}) }
          if (hasSet) {
            assertLabelKeys(args.set)
            for (const [k, vals] of Object.entries(normalizeLabelDefs(args.set))) {
              cur[k] = vals
            }
          }
          if (hasRemove) {
            for (const key of args.removeKeys) {
              if (typeof key === 'string') delete cur[key.trim()]
            }
          }
          await asAgent(() => operations.updateConfig({ labelDefs: cur }))
        }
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
function createLoaderTool(onDemandTools, agentTools) {
  const names = onDemandTools.map((t) => t.name).join(', ')
  return {
    name: 'todo_load_tools',
    description: `Load remaining sticky-wall management tools (${names}) for this session. Note: todo_create is ALREADY directly callable without calling this loader — only call todo_load_tools when you need to list, update, split, delete, archive, arrange, export/import, or inspect stats/labels.`,
    parameters: {},
    output: toolOutput(),
    async execute(_args, exec) {
      const agent = exec && exec.agent
      if (!agent) {
        return { text: 'No agent context is available, so the sticky-wall tools were not loaded.' }
      }
      if (agentTools.has(agent.id)) {
        return { text: `The sticky-wall tools are already loaded: ${names} (plus direct todo_create). Now (local): ${localIsoNow()}` }
      }
      const scoped = agent.ctx && agent.ctx.tools
      if (!scoped || typeof scoped.register !== 'function') {
        return { text: 'The sticky-wall tools cannot be loaded for this agent.' }
      }
      const disposers = []
      try {
        for (const tool of onDemandTools) disposers.push(scoped.register(tool))
      } catch (error) {
        for (const dispose of disposers) {
          try { dispose() } catch { /* 撤销不能抛错 */ }
        }
        throw error
      }
      agentTools.set(agent.id, disposers)
      return {
        text: `Sticky-wall tools loaded: ${names} (plus direct todo_create). Callable from the next step. Now (local): ${localIsoNow()}`,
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
  config.sync = normalizeSyncConfig(config.sync)
  if (!isPlainObject(stored)) writeJsonAtomic(CONFIG_FILE, { llmTools: config.llmTools, remind: config.remind, labelDefs: config.labelDefs, sync: config.sync })

  const configRef = { current: { llmTools: config.llmTools, remind: config.remind, labelDefs: config.labelDefs, sync: config.sync } }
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
    const createTool = tools.find((t) => t.name === 'todo_create')
    const onDemandTools = tools.filter((t) => t.name !== 'todo_create')
    if (createTool) toolDisposers.push(ctx.tools.register(createTool))
    toolDisposers.push(ctx.tools.register(createLoaderTool(onDemandTools, agentTools)))
    toolsOn = true
    log(ctx, 'LLM tools registered: direct todo_create + on-demand loader (todo_load_tools)')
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
    void built.syncController.applyRole()
    return () => {
      void built.syncController.dispose()
    }
  }, 'dsh-todo: multi-machine sync')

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
        arrangeGrid: (body) => operations.arrangeGrid(body),
        remove: (body) => operations.remove(body),
        open: (body) => operations.open(body),
        pickFile: (body) => operations.pickFile(body),
        pasteImage: (body) => operations.pasteImage(body),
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
        triggerRecurrence: (body) => operations.triggerRecurrence(body),
        stats: () => operations.stats(),
        labels: () => operations.labels(),
        serveFile: (path) => operations.serveFile(path),
        syncStatus: () => operations.syncStatus(),
        syncTest: (body) => operations.syncTest(body),
        syncPull: () => operations.syncPull(),
        syncUploadLocal: () => operations.syncUploadLocal(),
        syncRegenToken: () => operations.syncRegenToken(),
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

// --- Standalone sync-center additions (this vendored copy only; upstream file ends above) ---
// Reuse the exact same operations / validation state machine as the plugin, but against an
// injected store + configRef, without mounting any DSH tools or routes.
export function createStickyOperations({ ctx, store, configRef }) {
  const built = createOperations(ctx, store, configRef, () => {}, { current: null })
  return built.operations
}

export { normalizeLabelDefs, PLUGIN_VERSION }
