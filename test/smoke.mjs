// 最小渲染冒烟：加载 client.js 工厂，SSR 渲染右栏面板体，捕获渲染期抛错（TDZ/未定义等）。
import { createRequire } from 'node:module'
import vm from 'node:vm'
import fs from 'node:fs'

let profileRequire
try {
  profileRequire = createRequire(import.meta.url)
  profileRequire('react')
} catch {
  profileRequire = createRequire(new URL('../../smoke/x.js', import.meta.url))
}
const React = profileRequire('react')
const ReactDOMServer = profileRequire('react-dom/server')

const listeners = {}
const windowStub = {
  innerWidth: 1200,
  innerHeight: 800,
  addEventListener: (k, f) => { (listeners[k] = listeners[k] || []).push(f) },
  removeEventListener: () => {},
  matchMedia: () => ({ matches: false }),
  confirm: () => true,
}
const documentStub = {
  createElement: () => ({ style: {}, setAttribute() {}, appendChild() {}, remove() {}, click() {} }),
  getElementById: () => null,
  head: { appendChild() {} },
  body: { appendChild() {} },
  addEventListener: () => {},
  removeEventListener: () => {},
  contains: () => false,
}
const stateData = {
  version: '0.3.2',
  rev: 1,
  tasks: [
    { id: 't1', title: '冒烟', note: '- [ ] 第一项\n- [x] 第二项', status: 'planned', pinned: true, blockedBy: [], recurrence: { cron: '0 9 * * 1-5', execSpace: 'new_session', autoRun: false, lastRunAt: null }, workspaceId: 'ws_smoke', sessionId: 'ses_smoke_1', planStartAt: null, planEndAt: null, attachments: [], parentId: null, color: 'cream', x: 24, y: 24, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
    { id: 't2', title: '子任务', note: '', status: 'active', pinned: false, blockedBy: [], recurrence: null, workspaceId: 'ws_smoke', sessionId: 'ses_smoke_1', planStartAt: null, planEndAt: null, attachments: [], labels: {}, parentId: 't1', color: 'cream', x: 24, y: 300, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
    { id: 't3', title: '被阻塞卡', note: '', status: 'planned', pinned: false, blockedBy: ['t1'], recurrence: null, workspaceId: 'ws_smoke', sessionId: 'ses_smoke_1', planStartAt: null, planEndAt: null, attachments: [], labels: {}, parentId: null, color: 'mint', x: 320, y: 24, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
  ],
  config: { llmTools: true, remind: { enabled: true, leadMinutes: 60, soonMin: 30, overdueMin: 10, reRemindHours: 1, checkMin: 5 } },
  statuses: ['planned', 'active', 'done', 'cancelled'],
  pending: 1,
  trashCount: 0,
  workspaces: [{ id: 'ws_smoke', title: 'Smoke WS', path: 'C:/smoke' }],
  storage: { dataDir: 'x', tasksFile: 'x', configFile: 'x' },
}
const fetchStub = async () => ({ status: 200, json: async () => ({ ok: true, data: stateData }) })

let mod = null
const sandbox = {
  window: windowStub,
  document: documentStub,
  navigator: { clipboard: { readText: async () => '', writeText: async () => {} } },
  sessionStorage: { getItem: () => null, setItem: () => {} },
  requestAnimationFrame: (f) => 0,
  cancelAnimationFrame: () => {},
  setTimeout, clearTimeout, setInterval, clearInterval,
  console,
  fetch: fetchStub,
  URL, Blob: class {}, URLSearchParams,
  Date, Math, JSON, Number, String, Array, Object, Set, Map, RegExp, Error, Promise,
}
let didPrime = false
const reactShim = {
  ...React,
  useEffect: (fn, deps) => {
    if (!didPrime && Array.isArray(deps) && deps.length === 1 && deps[0] && typeof deps[0].refresh === 'function') {
      didPrime = true
      void deps[0].refresh()
    }
    return React.useEffect(fn, deps)
  },
}
sandbox.window.__ModuleLoader__ = { load: ({ factory }) => { mod = factory((name) => {
  if (name === 'react') return reactShim
  if (name === 'react-dom') return { createPortal: (n) => n }
  throw new Error('unexpected require ' + name)
}) } }
sandbox.globalThis = sandbox
vm.createContext(sandbox)
const src = fs.readFileSync(new URL('../client.js', import.meta.url), 'utf8')
vm.runInContext(src, sandbox, { filename: 'client.js' })
if (!mod) { console.error('FAIL: module not loaded'); process.exit(1) }

const regs = {}
const mockSessions = {
  list: {
    getSnapshot: () => ({ ids: ['ses_smoke_1'], byId: { ses_smoke_1: { id: 'ses_smoke_1', displayTitle: '冒烟会话', retainedBy: { mainView: 1 } } } }),
    subscribe: () => () => {},
  },
  scope: () => null,
  binding: () => null,
}
const mockWorkspaces = {
  list: {
    getSnapshot: () => ({ items: [{ workspaceId: 'ws_smoke', path: 'C:/smoke', title: 'Smoke WS', sessionIds: ['ses_smoke_1'] }] }),
    subscribe: () => () => {},
  },
}
const ctx = {
  locale: null,
  get: (name) => (name === 'sessions' ? mockSessions : (name === 'workspaces' ? mockWorkspaces : undefined)),
  effect: (fn) => { try { const d = fn(); return typeof d === 'function' ? d : () => {} } catch (e) { console.error('EFFECT THROW:', e && e.stack || e); return () => {} } },
  inject: (names, cb) => {
    const scope = {
      effect: ctx.effect,
      shortcuts: null,
      workingDirectory: null,
      sidebarRight: { openTab: () => {} },
      sidebarRightTabs: { register: () => () => {} },
      sessions: mockSessions,
      workspaces: mockWorkspaces,
      conversation: null,
      uiWorkspace: { openSession: () => {} },
      uiSession: null,
      layout: null,
    }
    cb(scope)
  },
  slots: {
    inject: (name, factory) => factory(),
    register: (opts, Comp) => { regs[(opts.name || '') + '|' + (opts.key || opts.id || '')] = Comp; return () => {} },
  },
}
mod.apply(ctx)
const paneKey = Object.keys(regs).find((k) => k.startsWith('sidebar.right.pane.tab|'))
if (!paneKey) { console.error('FAIL: pane body not registered', Object.keys(regs)); process.exit(1) }
const PaneBody = regs[paneKey]
try {
  // First render triggers WALL_STORE.subscribe -> fetchStub; wait a tick and render again with populated tasks.
  ReactDOMServer.renderToString(React.createElement(PaneBody, { sid: 'ses_smoke_1' }))
  await new Promise((r) => setTimeout(r, 20))
  const html = ReactDOMServer.renderToString(React.createElement(PaneBody, { sid: 'ses_smoke_1' }))
  if (!html.includes('todo-live-dot')) { console.error('FAIL: live sync indicator missing'); process.exit(1) }
  if (!html.includes('冒烟')) { console.error('FAIL: smoke task card missing'); process.exit(1) }
  if (!html.includes('todo-md-cb')) { console.error('FAIL: interactive markdown checklist missing'); process.exit(1) }
  if (!html.includes('本工作区')) { console.error('FAIL: current workspace filter chip missing'); process.exit(1) }
  if (!/aria-pressed="true"[^>]*>本工作区/.test(html)) { console.error('FAIL: current workspace chip should be selected by default'); process.exit(1) }
  if (!html.includes('todo-zoom-pill')) { console.error('FAIL: zoom pill missing'); process.exit(1) }
  if (!html.includes('todo-dep-svg')) { console.error('FAIL: dependency SVG layer missing'); process.exit(1) }
  if (!html.includes('todo-pinned-badge')) { console.error('FAIL: pinned badge missing'); process.exit(1) }
  if (!html.includes('↻')) { console.error('FAIL: recurrence badge missing'); process.exit(1) }
  if (!html.includes('todo-recur-corner') || !html.includes('todo-note pinned recurring')) { console.error('FAIL: recurring card visual distinction missing'); process.exit(1) }
  if (html.includes('todo-viewtoggle') || html.includes('todo-boxbtn')) { console.error('FAIL: view/stack controls should live in More menu'); process.exit(1) }
  console.log('RENDER_OK length=', html.length)
} catch (e) {
  console.error('RENDER THROW:', e && e.stack || e)
  process.exit(1)
}
