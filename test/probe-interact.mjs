// 交互探针：jsdom 真实 DOM 渲染右栏面板，模拟点图钉 / 方向键 / 组合零散切换，捕获渲染抛错。
import { createRequire } from 'node:module'
import vm from 'node:vm'
import fs from 'node:fs'

const require2 = createRequire(new URL('../../smoke/x.js', import.meta.url))
const { JSDOM } = require2('jsdom')
const React = require2('react')
const ReactDOMClient = require2('react-dom/client')
const { act } = React

const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { pretendToBeVisual: true })
const win = dom.window
win.matchMedia = win.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
win.innerWidth = 1200
win.innerHeight = 800

const stateData = {
  version: '0.2.0',
  tasks: [
    { id: 't1', title: '父任务', note: '', status: 'planned', workspaceId: null, planStartAt: null, planEndAt: null, attachments: [], labels: {}, parentId: null, color: 'cream', x: 24, y: 24, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
    { id: 't2', title: '子任务A', note: '', status: 'active', workspaceId: null, planStartAt: null, planEndAt: null, attachments: [], labels: {}, parentId: 't1', color: 'cream', x: 24, y: 300, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
    { id: 't3', title: '子任务B', note: '', status: 'planned', workspaceId: null, planStartAt: null, planEndAt: null, attachments: [], labels: {}, parentId: 't1', color: 'cream', x: 24, y: 600, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
  ],
  config: { llmTools: true, remind: { enabled: true, leadMinutes: 60, soonMin: 30, overdueMin: 10, reRemindHours: 1, checkMin: 5 }, labelDefs: {} },
  statuses: ['planned', 'active', 'done', 'cancelled'],
  pending: 1,
  trashCount: 0,
  workspaces: [],
  storage: { dataDir: 'x', tasksFile: 'x', configFile: 'x' },
}
const fetchStub = async () => ({ status: 200, json: async () => ({ ok: true, data: stateData }) })

let mod = null
const sandbox = {
  window: win,
  document: win.document,
  navigator: win.navigator,
  sessionStorage: { getItem: () => null, setItem: () => {} },
  requestAnimationFrame: (f) => setTimeout(f, 0),
  cancelAnimationFrame: clearTimeout,
  setTimeout, clearTimeout, setInterval, clearInterval,
  console,
  fetch: fetchStub,
  getComputedStyle: win.getComputedStyle.bind(win),
  URL, Blob: win.Blob, URLSearchParams,
  Date, Math, JSON, Number, String, Array, Object, Set, Map, RegExp, Error, Promise,
  MouseEvent: win.MouseEvent, KeyboardEvent: win.KeyboardEvent, PointerEvent: win.PointerEvent || win.MouseEvent,
}
sandbox.window.__ModuleLoader__ = { load: ({ factory }) => { mod = factory((name) => {
  if (name === 'react') return React
  if (name === 'react-dom') return { createPortal: (n) => n }
  throw new Error('unexpected require ' + name)
}) } }
sandbox.globalThis = sandbox
vm.createContext(sandbox)
vm.runInContext(fs.readFileSync(new URL('../client.js', import.meta.url), 'utf8'), sandbox, { filename: 'client.js' })
if (!mod) { console.error('FAIL: module not loaded'); process.exit(1) }

const regs = {}
const ctx = {
  locale: null,
  get: () => undefined,
  effect: (fn) => { try { const d = fn(); return typeof d === 'function' ? d : () => {} } catch (e) { console.error('EFFECT THROW:', e && e.stack || e); return () => {} } },
  inject: (names, cb) => { cb({ effect: ctx.effect, shortcuts: null, workingDirectory: null, sidebarRight: { openTab: () => {} }, sidebarRightTabs: { register: () => () => {} } }) },
  slots: {
    inject: (name, factory) => factory(),
    register: (opts, Comp) => { regs[(opts.name || '') + '|' + (opts.key || opts.id || '')] = Comp; return () => {} },
  },
}
mod.apply(ctx)
const paneKey = Object.keys(regs).find((k) => k.startsWith('sidebar.right.pane.tab|'))
const PaneBody = regs[paneKey]

globalThis.IS_REACT_ACT_ENVIRONMENT = true
globalThis.window = win
globalThis.document = win.document
Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true })
globalThis.MouseEvent = win.MouseEvent
globalThis.KeyboardEvent = win.KeyboardEvent
globalThis.getComputedStyle = win.getComputedStyle.bind(win)
globalThis.requestAnimationFrame = (f) => setTimeout(f, 0)
globalThis.cancelAnimationFrame = clearTimeout
win.Element.prototype.getBoundingClientRect = function () { return { width: 800, height: 600, top: 0, left: 0, right: 800, bottom: 600, x: 0, y: 0 } }
const errors = []
win.addEventListener('error', (e) => errors.push(e.error || e.message))
const root = ReactDOMClient.createRoot(win.document.getElementById('root'))

async function flush() { await act(async () => { await new Promise((r) => setTimeout(r, 10)) }) }
function click(el) {
  act(() => { el.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true })) })
}
function key(k) {
  act(() => { win.dispatchEvent(new win.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })) })
}
const q = (s) => win.document.querySelector(s)
const qa = (s) => [...win.document.querySelectorAll(s)]
const buttonByText = (txt) => qa('button').find((b) => (b.textContent || '').trim() === txt)

try {
  act(() => { root.render(React.createElement(PaneBody)) })
  await flush()
  console.log('MOUNT_OK')
  const pin = q('.todo-pin')
  if (!pin) { console.error('FAIL: no pin rendered'); process.exit(1) }
  click(pin)
  await flush()
  console.log('TOUR_AFTER_PIN=', !!q('.todo-pile'))
  key('ArrowDown')
  console.log('TOUR_HEAD=', (q('.todo-pile-badge') || {}).textContent)
  key('Escape')
  console.log('TOUR_CLOSED=', !q('.todo-pile'))
  const stackBtn = buttonByText('零散') || buttonByText('组合')
  click(stackBtn)
  await flush()
  console.log('STACK_TOGGLED piles=', qa('.todo-pile').length)
  const backBtn = buttonByText('零散') || buttonByText('组合')
  click(backBtn)
  await flush()
  console.log('SCATTER_BACK cards=', qa('.todo-note').length)
  // 悬停父卡 + 方向键开巡览
  const card = q('.todo-note')
  act(() => { card.dispatchEvent(new win.MouseEvent('mouseover', { bubbles: true, relatedTarget: null })) })
  key('ArrowDown')
  await flush()
  console.log('TOUR_VIA_ARROW=', !!q('.todo-pile'))
  key('Escape')
  // 量编辑卡锚位：双击父卡 -> 点子任务行 -> 比较左缘
  const parentCard = q('.todo-note')
  act(() => { parentCard.dispatchEvent(new win.MouseEvent('dblclick', { bubbles: true, cancelable: true })) })
  await flush()
  const childRow = q('.todo-child-row')
  if (childRow) {
    click(childRow)
    await flush()
    const ed = q('.todo-editor')
    const rootRect = q('.todo-root').getBoundingClientRect()
    console.log('EDITOR_LEFT=', ed && ed.style.left, 'ROOT_W=', rootRect.width, 'EDITOR_W=', ed && ed.getBoundingClientRect().width)
  } else console.log('NO_CHILD_ROW')
  if (errors.length) { console.error('WINDOW ERRORS:', errors); process.exit(1) }
  console.log('INTERACT_OK')
  process.exit(0)
} catch (e) {
  console.error('INTERACT THROW:', e && e.stack || e)
  process.exit(1)
}