// TODO 便签墙 —— Client 半侧（Web GUI）。
//
// 四处贡献，共用同一个数据源：
//   1. conversation.session.header.utilities：会话标题栏右上图标排里的入口按钮。
//   2. sidebarRightTabs 的 guide：右栏「开始」引导列表里的一张便签墙卡片。
//      两者都点开右侧栏的便签墙标签（sidebar.right.pane.tab），不占用主对话区。
//   3. sidebar.right.pane.tab（key = todo-wall）：右栏里的便签墙面板。
//   4. settings.general.item：设置 → 通用里的「允许 LLM 读取和改写任务」开关。
//
// 数据经同源 HTTP 路由 /dsh-todo/api 读写 Host 半侧（见 routes.js）。
// 界面壳层只用宿主 --dsw-alias-* / 结构变量；便签纸是刻意的纸张色板与纸面墨色
// （--todo-paper-* / --todo-ink-*），用于在深色主题下也保持暖色便签观感。

window.__ModuleLoader__.load({
  id: '@wysl/dsh-sticky-wall',
  factory(require) {
    const React = require('react')
    let ReactDOM = null
    try { ReactDOM = require('react-dom') } catch { ReactDOM = null }
    const h = React.createElement

    const API = '/dsh-todo/api'
    const NS = 'wysl.dsh-sticky-wall'
    const PANEL_ID = 'todo-wall'
    const STATUSES = ['planned', 'active', 'done', 'cancelled']
    const PAPER = {
      cream: '#fdf6d9',
      lemon: '#fbf0b5',
      mint: '#dcefe1',
      sky: '#dcebf5',
      rose: '#f7dfe3',
      lilac: '#e9e2f4',
      peach: '#fbe4d2',
      kraft: '#e3cba0',
      tea: '#e6ebd3',
      fog: '#e2e7ea',
      gray: '#e8e6e1',
    }
    const PAPER_ORDER = ['cream', 'lemon', 'mint', 'sky', 'rose', 'lilac', 'peach', 'kraft', 'tea', 'fog', 'gray']
    const NOTE_W = 220
    const NOTE_H = 260
    const GAP = 20
    const POLL_MS = 5000
    const SSE_POLL_MS = 30000
    const ERROR_POLL_MS = 30000
    const LOADING_POLL_MS = 1500
