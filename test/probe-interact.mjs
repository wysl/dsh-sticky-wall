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
    { id: 't4', title: '同状态第二张', note: '用于组合堆展示计数', status: 'planned', workspaceId: null, planStartAt: null, planEndAt: null, attachments: [], labels: {}, parentId: null, color: 'cream', x: 300, y: 24, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
    { id: 't5', title: '进行中独立卡', note: '', status: 'active', workspaceId: null, planStartAt: null, planEndAt: null, attachments: [], labels: {}, parentId: null, color: 'cream', x: 24, y: 24, createdAt: '2026-01-02T00:00:00Z', updatedAt: '2026-01-02T00:00:00Z' },
    { id: 't6', title: 'B组卡一', note: '', status: 'planned', workspaceId: null, planStartAt: null, planEndAt: null, attachments: [], labels: { 项目: 'B' }, parentId: null, color: 'cream', x: 24, y: 24, createdAt: '2026-01-03T00:00:00Z', updatedAt: '2026-01-03T00:00:00Z' },
    { id: 't7', title: 'B组卡二', note: '', status: 'planned', workspaceId: null, planStartAt: null, planEndAt: null, attachments: [], labels: { 项目: 'C' }, parentId: null, color: 'cream', x: 24, y: 24, createdAt: '2026-01-04T00:00:00Z', updatedAt: '2026-01-04T00:00:00Z' },
  ],
  config: { llmTools: true, remind: { enabled: true, leadMinutes: 60, soonMin: 30, overdueMin: 10, reRemindHours: 1, checkMin: 5 }, labelDefs: {} },
  statuses: ['planned', 'active', 'done', 'cancelled'],
  pending: 1,
  trashCount: 0,
  workspaces: [],
  storage: { dataDir: 'x', tasksFile: 'x', configFile: 'x' },
}
const fetchStub = async (url, init) => {
  const body = init && init.body ? JSON.parse(init.body) : null
  if (String(url).includes('/tasks/arrange') && body && Array.isArray(body.positions)) {
    // 模拟真实 HTTP 往返：延迟后再落库，检验松手到新位置之间是否保持位移（不闪回）
    await new Promise((r) => setTimeout(r, 60))
    for (const p of body.positions) {
      const t = stateData.tasks.find((x) => x.id === p.id)
      if (t) { t.x = p.x; t.y = p.y }
    }
  }
  return { status: 200, json: async () => ({ ok: true, data: stateData }) }
}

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
const WIDTHS = { 'todo-note': 220, 'todo-pile': 234, 'todo-pin': 18, 'todo-editor': 440, 'todo-root': 800, 'todo-scroll': 800, 'todo-canvas': 800 }
function rectOf(el) {
  let w = 800
  for (const c of el.classList || []) if (WIDTHS[c]) { w = WIDTHS[c]; break }
  let left = 0, top = 0
  let node = el
  while (node && node.style) {
    const L = parseFloat(node.style.left), T = parseFloat(node.style.top), R = parseFloat(node.style.right)
    if (!Number.isNaN(L)) left += L
    if (!Number.isNaN(T)) top += T
    if (!Number.isNaN(R)) {
      let pw = 800, par = node.parentElement
      while (par) { let found = null; for (const c of par.classList || []) if (WIDTHS[c]) { found = WIDTHS[c]; break }; if (found) { pw = found; break }; par = par.parentElement }
      left += pw - R - w
    }
    node = node.parentElement
  }
  return { width: w, height: 260, left, top, right: left + w, bottom: top + 260, x: left, y: top }
}
win.Element.prototype.getBoundingClientRect = function () { return rectOf(this) }
const errors = []
win.addEventListener('error', (e) => errors.push(e.error || e.message))
const root = ReactDOMClient.createRoot(win.document.getElementById('root'))

async function flush() { await act(async () => { await new Promise((r) => setTimeout(r, 10)) }) }
function click(el) {
  if (!el) return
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
  const pinBefore = pin.getBoundingClientRect()
  click(pin)
  await flush()
  const pinAfter = q('.todo-pin') && q('.todo-pin').getBoundingClientRect()
  console.log('PIN_BEFORE=', pinBefore.left, pinBefore.top, 'PIN_AFTER=', pinAfter && pinAfter.left, pinAfter && pinAfter.top)
  console.log('TOUR_AFTER_PIN=', !!q('.tour-card'))
  key('ArrowDown')
  console.log('TOUR_HEAD=', (q('.todo-note-badge') || {}).textContent)
  key('Escape')
  console.log('TOUR_CLOSED=', !q('.tour-card'))
  const stackBtn = buttonByText('零散') || buttonByText('组合')
  click(stackBtn)
  await flush()
  console.log('STACK_TOGGLED piles=', qa('.todo-pile').length)
  const rootEl = q('.todo-root')
  if (rootEl && process.env.DUMP_HTML === '1') {
    const cssSrc = fs.readFileSync(new URL('../client.js', import.meta.url), 'utf8')
    const a = cssSrc.indexOf('const CSS = `')
    const b = cssSrc.indexOf('`', a + 13)
    let css = cssSrc.slice(a + 13, b).replace(/\$\{NOTE_W\}/g, '220').replace(/\$\{NOTE_H\}/g, '260')
    const tokens = ':root{--dsw-alias-border-l1:#e3e3e3;--dsw-alias-border-l2:#d5d5d5;--dsw-alias-border-l3:#c9c9c9;--dsw-alias-bg-layer-1:#f4f4f4;--dsw-alias-bg-layer-2:#fafafa;--dsw-alias-bg-base:#fff;--dsw-alias-label-primary:#1f1f1f;--dsw-alias-label-secondary:#5a5a5a;--dsw-alias-label-tertiary:#9a9a9a;--dsw-alias-interactive-bg-hover:#ececec;--dsw-radius-sm:6px;--dsw-radius-md:8px;--dsw-radius-panel:12px;--dsw-elevation-panel:0 1px 2px rgba(0,0,0,.08);--dsw-elevation-prominent:0 4px 12px rgba(0,0,0,.12);--ds-transition-duration:.15s;--ds-ease-in-out:ease;color-scheme:light}'
    const html = '<!doctype html><html><head><meta charset=utf-8><style>' + tokens + css + '</style></head><body style="margin:0">' + rootEl.outerHTML + '</body></html>'
    fs.writeFileSync(new URL('../../pile-real.html', import.meta.url), html)
    console.log('DUMPED_REAL_PILE')
  }
  const backBtn = buttonByText('零散') || buttonByText('组合')
  click(backBtn)
  await flush()
  console.log('SCATTER_BACK cards=', qa('.todo-note').length)
  // 组合模式拖拽回归（放在打开编辑器之前，否则 draggingEnabled=false）
  // 组合模式拖拽：直接调用 React props 的 onPointerDown（jsdom 合成 pointer 事件到不了 React）
  let pileEls = qa('.todo-pile')
  if (pileEls.length === 0) {
    click(buttonByText('零散'))
    await flush()
    pileEls = qa('.todo-pile')
  }
  console.log('PILE_COUNT=', pileEls.length)
  if (pileEls.length > 0) {
    console.log('LOOSE_IN_STACK=', qa('.todo-canvas > .todo-note').length, 'NOTE_TOTAL=', qa('.todo-note').length)
    console.log('PILES_BEFORE=', JSON.stringify(pileEls.map((p) => (p.getAttribute('aria-label') || '?') + '@' + p.style.left + '/' + p.style.top)))
    const pile = pileEls[0]
    const propsKey = Object.keys(pile).find((k) => k.startsWith('__reactProps'))
    const onDown = propsKey && pile[propsKey] && pile[propsKey].onPointerDown
    console.log('PILE_HAS_HANDLER=', typeof onDown, 'dragEnabled=', pile[propsKey] && pile[propsKey].draggingEnabled, 'filter=', q('.todo-chip.active') && q('.todo-chip.active').textContent)
    if (typeof onDown === 'function') {
      const before = pile.style.left + '/' + pile.style.top
      act(() => {
        onDown({ button: 0, clientX: 100, clientY: 100, pointerId: 1, target: { closest: () => null } })
      })
      act(() => {
        win.dispatchEvent(Object.assign(new win.MouseEvent('pointermove', { clientX: 160, clientY: 140 }), { pointerId: 1 }))
      })
      await flush()
      act(() => {
        win.dispatchEvent(Object.assign(new win.MouseEvent('pointerup', { clientX: 160, clientY: 140 }), { pointerId: 1 }))
      })
      await flush()
      const afterEls = qa('.todo-pile')
      // 松手瞬间：transform 应仍保持位移（否则会闪回原位）
      console.log('FLUSH_NOW=', afterEls[0] && afterEls[0].style.transform, 'left=', afterEls[0] && afterEls[0].style.left)
      await new Promise((r) => setTimeout(r, 120))
      await flush()
      const settled = qa('.todo-pile')[0]
      console.log('FLUSH_SETTLED=', settled && settled.style.transform, 'left=', settled && settled.style.left, 'top=', settled && settled.style.top)
      const after = afterEls[0] ? afterEls[0].style.left + '/' + afterEls[0].style.top : 'none'
      console.log('PILE_DRAG before=', before, 'after=', after, 'count=', afterEls.length)
      const bx = parseFloat(before.split('/')[0]) || 0
      const ax = parseFloat(after.split('/')[0]) || 0
      console.log('PILE_DX=', (ax - bx).toFixed(1), 'expected ~60')
      console.log('ALL_PILES=', JSON.stringify(afterEls.map((p) => (p.getAttribute('aria-label') || '') + '@' + p.style.left + '/' + p.style.top)))
      console.log('STORED=', JSON.stringify(stateData.tasks.map((x) => x.id + ':' + x.x + ',' + x.y)))
    }
  }
  // 悬停父卡 + 方向键开巡览
  const card = q('.todo-note')
  act(() => { card.dispatchEvent(new win.MouseEvent('mouseover', { bubbles: true, relatedTarget: null })) })
  key('ArrowDown')
  await flush()
  console.log('TOUR_VIA_ARROW=', !!q('.tour-card'))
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
  // 先关掉前一步打开的编辑卡（编辑中 draggingEnabled=false）：点编辑器里的收起按钮
  if (q('.todo-editor')) {
    const btns = qa('.todo-editor button')
    const collapse = btns.find((b) => (b.getAttribute('aria-label') || '').includes('收起')) || btns[btns.length - 1]
    if (collapse) { click(collapse); await flush() }
  }
  console.log('EDITOR_AFTER_CLOSE=', !!q('.todo-editor'))
  click(buttonByText('组合'))
  await flush()
  // 列表视图：dump 出来量各组表头列宽是否一致
  click(buttonByText('列表'))
  await flush()
  const listEl = q('.todo-listview')
  if (listEl && process.env.DUMP_HTML === '1') {
    const cssSrc = fs.readFileSync(new URL('../client.js', import.meta.url), 'utf8')
    const a = cssSrc.indexOf('const CSS = `')
    const b = cssSrc.indexOf('`', a + 13)
    let css = cssSrc.slice(a + 13, b).replace(/\$\{NOTE_W\}/g, '220').replace(/\$\{NOTE_H\}/g, '260').replace(/\$\{GAP\}/g, '28')
    const tokens = ':root{--dsw-alias-border-l1:#e3e3e3;--dsw-alias-border-l2:#d5d5d5;--dsw-alias-border-l3:#c9c9c9;--dsw-alias-bg-layer-1:#f4f4f4;--dsw-alias-bg-layer-2:#fafafa;--dsw-alias-bg-base:#fff;--dsw-alias-label-primary:#1f1f1f;--dsw-alias-label-secondary:#5a5a5a;--dsw-alias-label-tertiary:#9a9a9a;--dsw-alias-interactive-bg-hover:#ececec;--dsw-radius-sm:6px;--dsw-radius-md:8px;--dsw-radius-panel:12px;--dsw-elevation-panel:0 1px 2px rgba(0,0,0,.08);--dsw-elevation-prominent:0 4px 12px rgba(0,0,0,.12);--ds-transition-duration:.15s;--ds-ease-in-out:ease;color-scheme:light}'
    const html = '<!doctype html><html><head><meta charset=utf-8><style>' + tokens + css + 'html,body{margin:0;height:100%}.todo-listview{height:100vh}</style></head><body>' + listEl.outerHTML + '</body></html>'
    fs.writeFileSync(new URL('../../list-real.html', import.meta.url), html)
    console.log('DUMPED_LIST')
  }
  click(buttonByText('墙'))
  await flush()
  if (errors.length) { console.error('WINDOW ERRORS:', errors); process.exit(1) }
  console.log('INTERACT_OK')
  process.exit(0)
} catch (e) {
  console.error('INTERACT THROW:', e && e.stack || e)
  process.exit(1)
}