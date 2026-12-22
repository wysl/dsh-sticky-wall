    // ---------------------------------------------------------------- 入口按钮与右栏面板

    /** 会话标题栏右上图标排里的入口：点开右栏便签墙。 */
    function HeaderToggle(props) {
      const t = props.t || translator
      const snapshot = useSnapshot(WALL_STORE)
      const pending = snapshot.pending || 0
      const remindKey = JSON.stringify(snapshot.config.remind || {})
      const label = pending > 0 ? `${t('nav')} · ${t('pendingCount', { n: pending })}` : t('nav')
      const buttonRef = React.useRef(null)
      const bubbleRef = React.useRef(null)
      const hideTimerRef = React.useRef(null)
      const [bubble, setBubble] = React.useState(null)
      const activeRuns = React.useSyncExternalStore(ACTIVE_RECUR_STORE.subscribe, ACTIVE_RECUR_STORE.getSnapshot, ACTIVE_RECUR_STORE.getSnapshot)
      const activeRun = activeRuns.length > 0 ? activeRuns[0] : null
      const sessionsCatalog = useSessionCatalog()
      const [runPos, setRunPos] = React.useState(null)

      // 即便右栏便签墙未展开，也由顶栏入口保持单例自动循环扫描器运行。
      React.useEffect(() => retainRecurScanner(), [])

      React.useEffect(() => {
        if (!activeRun) { setRunPos(null); return undefined }
        const syncPos = () => { setRunPos(anchor()) }
        syncPos()
        window.addEventListener('resize', syncPos)
        return () => window.removeEventListener('resize', syncPos)
      }, [activeRun && activeRun.sessionId])

      function showBubble(payload, ms) {
        if (hideTimerRef.current) clearTimeout(hideTimerRef.current)
        setBubble(payload)
        hideTimerRef.current = setTimeout(() => setBubble(null), ms)
      }
      function anchor() {
        const node = buttonRef.current
        if (!node) return null
        const rect = node.getBoundingClientRect()
        if (rect.width === 0) return null
        return { left: Math.max(rect.right, 240), top: rect.bottom + 4 }
      }

      // 启动 2s 后弹一次悬浮待办框：锚按钮下方、标签条右侧空白带，不遮对话区。
      React.useEffect(() => {
        let timer = null
        let tries = 0
        if (bootBubbleDone) return undefined
        const attempt = () => {
          if (ACTIVE_RECUR_STORE.getSnapshot().length > 0) return
          const snap = WALL_STORE.getSnapshot()
          if (snap.phase !== 'ready' || !(snap.pending > 0)) {
            tries += 1
            if (tries < 4) timer = setTimeout(attempt, 1200)
            return
          }
          const pos = anchor()
          if (!pos) return
          bootBubbleDone = true
          showBubble({ kind: 'boot', n: snap.pending, ...pos }, 6000)
        }
        timer = setTimeout(attempt, 2000)
        return () => { clearTimeout(timer); if (hideTimerRef.current) clearTimeout(hideTimerRef.current) }
      }, [])

      // 到期提醒：只看一次性待完成且设了 planEndAt 的卡（排除循环卡）；阈值/时长/复检间隔读 config.remind。
      React.useEffect(() => {
        let first = null
        let interval = null
        const check = () => {
          const snap = WALL_STORE.getSnapshot()
          if (snap.phase !== 'ready') return
          const cfg = { enabled: true, leadMinutes: 60, soonMin: 30, overdueMin: 10, reRemindHours: 1, checkMin: 5, ...(snap.config.remind || {}) }
          if (cfg.enabled === false) return
          if (bubbleRef.current || ACTIVE_RECUR_STORE.getSnapshot().length > 0) return // 不与启动气泡 / 运行中循环提示同屏
          const lead = Math.max(1, Number(cfg.leadMinutes) || 60) * 60000
          const reRemind = Math.max(1, Number(cfg.reRemindHours) || 1) * 3600000
          const now = Date.now()
          let soon = 0
          let overdue = 0
          const keys = []
          for (const task of snap.tasks) {
            if (task.recurrence) continue
            if (!task.planEndAt) continue
            if (task.archived) continue
            if (task.parentId) continue
            if (task.status !== 'planned' && task.status !== 'active') continue
            const end = new Date(task.planEndAt).getTime()
            if (Number.isNaN(end)) continue
            const delta = end - now
            if (delta <= 0) {
              const key = `${task.id}:overdue`
              const last = dueReminded.get(key)
              if (last === undefined || now - last >= reRemind) { overdue += 1; keys.push(key) }
            } else if (delta <= lead) {
              const key = `${task.id}:soon`
              const last = dueReminded.get(key)
              if (last === undefined || now - last >= reRemind) { soon += 1; keys.push(key) }
            }
          }
          if (soon === 0 && overdue === 0) return
          const pos = anchor()
          if (!pos) return
          for (const key of keys) dueReminded.set(key, now)
          const ms = overdue > 0
            ? Math.max(1, Number(cfg.overdueMin) || 10) * 60000
            : Math.max(1, Number(cfg.soonMin) || 30) * 60000
          const leadMin = Math.max(1, Number(cfg.leadMinutes) || 60)
          showBubble({ kind: 'due', soon, overdue, leadMin, ...pos }, ms)
        }
        const cfg0 = { checkMin: 5, ...((WALL_STORE.getSnapshot().config || {}).remind || {}) }
        first = setTimeout(check, 9000)
        interval = setInterval(check, Math.max(1, Number(cfg0.checkMin) || 5) * 60000)
        return () => { clearTimeout(first); clearInterval(interval) }
      }, [remindKey])

      React.useEffect(() => {
        if (!bubble || activeRun) return undefined
        const onKey = (event) => { if (event.key === 'Escape') setBubble(null) }
        const onDown = (event) => {
          if (bubbleRef.current && bubbleRef.current.contains(event.target)) return
          if (buttonRef.current && buttonRef.current.contains(event.target)) return
          setBubble(null)
        }
        const onResize = () => {
          // 窗口变化只重新锚定，不关闭长显提醒。
          const pos = anchor()
          setBubble((cur) => {
            if (!cur) return cur
            if (!pos) return null
            return { ...cur, left: pos.left, top: pos.top }
          })
        }
        window.addEventListener('keydown', onKey)
        document.addEventListener('pointerdown', onDown, true)
        window.addEventListener('resize', onResize)
        return () => {
          window.removeEventListener('keydown', onKey)
          document.removeEventListener('pointerdown', onDown, true)
          window.removeEventListener('resize', onResize)
        }
      }, [bubble, activeRun])

      function open() {
        setBubble(null)
        if (typeof props.open === 'function') props.open(props.sid)
      }

      const leadLabel = (min) => {
        const lang = t('__lang')
        if (lang === 'en') return min % 60 === 0 ? `${min / 60}h` : `${min}m`
        if (lang === 'zh-TW') return min % 60 === 0 ? `${min / 60} 小時` : `${min} 分鐘`
        return min % 60 === 0 ? `${min / 60} 小时` : `${min} 分钟`
      }
      const bubbleText = !bubble ? ''
        : bubble.kind === 'due'
          ? (bubble.overdue > 0 && bubble.soon > 0
            ? t('dueBoth', { o: bubble.overdue, s: bubble.soon, lead: leadLabel(bubble.leadMin || 60) })
            : bubble.overdue > 0
              ? t('dueOverdue', { n: bubble.overdue })
              : t('dueSoon', { n: bubble.soon, lead: leadLabel(bubble.leadMin || 60) }))
          : t('bubblePending', { n: bubble.n })

      const runningSessionLabel = activeRun ? resolveSessionLabel(activeRun.sessionId, sessionsCatalog) : ''
      const bubbleNode = (activeRun && runPos)
        ? h('div', {
          ref: bubbleRef,
          className: 'todo-bubble running',
          role: 'status',
          style: { left: `${runPos.left}px`, top: `${runPos.top}px` },
        },
          h('span', { className: 'todo-bubble-arrow', 'aria-hidden': true }),
          h('span', { className: 'todo-bubble-live', 'aria-hidden': true }),
          h('span', null, t('recurRunningPrefix')),
          h('button', {
            type: 'button',
            className: 'todo-bubble-view',
            title: t('recurRunningTip', { title: activeRun.taskTitle || t('titlePlaceholder'), name: runningSessionLabel }),
            onClick: () => { openSessionById(activeRun.sessionId) },
          }, t('recurRunningLink')))
        : (bubble ? h('div', {
          ref: bubbleRef,
          className: 'todo-bubble' + (bubble.kind === 'due' && bubble.overdue > 0 ? ' overdue' : ''),
          role: 'status',
          style: { left: `${bubble.left}px`, top: `${bubble.top}px` },
        },
          h('span', { className: 'todo-bubble-arrow', 'aria-hidden': true }),
          h('span', null, bubbleText),
          h('button', { type: 'button', className: 'todo-bubble-view', onClick: open }, t('bubbleView'))) : null)

      return h(React.Fragment, null,
        h('button', {
          ref: buttonRef,
          type: 'button',
          className: 'todo-headbtn',
          title: label,
          'aria-label': label,
          onClick: open,
        }, h(NoteIcon, { size: 16 }), h(PendingBadge, { wide: false })),
        bubbleNode && ReactDOM && typeof ReactDOM.createPortal === 'function'
          ? ReactDOM.createPortal(bubbleNode, document.body)
          : bubbleNode)
    }

    /** 右栏标签体：便签墙撑满右栏面板。 */
    function PaneBody(props) {
      const rawSid = props && (props.sessionId || props.sid)
      const sid = typeof rawSid === 'string' && rawSid
        ? rawSid
        : (rawSid && typeof rawSid.sessionId === 'string' && rawSid.sessionId ? rawSid.sessionId : null)
      return h('div', { className: 'todo-pane' }, h(WallPanel, { sid }))
    }

    function PendingBadge({ wide = true }) {
      const t = translator
      const snapshot = useSnapshot(WALL_STORE)
      const pending = snapshot.pending || 0
      if (pending === 0) return null
      if (wide !== true) return h('span', { className: 'todo-pending-dot', 'aria-hidden': true })
      return h('span', { className: 'todo-pending', title: t('pendingCount', { n: pending }) }, String(pending))
    }

    /** 设置 → 通用里的一行：只有开关和说明，写入后立即生效。 */
    function GeneralSettingsRow() {
      const t = translator
      const store = WALL_STORE
      const snapshot = useSnapshot(store)
      const [busy, setBusy] = React.useState(false)
      const [notice, setNotice] = React.useState(null)
      const enabled = snapshot.config.llmTools === true

      React.useEffect(() => {
        if (!notice) return undefined
        const handle = setTimeout(() => setNotice(null), 3000)
        return () => clearTimeout(handle)
      }, [notice])

      async function toggle(next) {
        setBusy(true)
        const result = await store.setConfig({ llmTools: next })
        setBusy(false)
        setNotice(result.ok
          ? { kind: 'ok', text: t('configSaved') }
          : { kind: 'error', text: requestErrorText(t, result) })
      }

      return h('div', { className: 'todo-general-row' },
        h('div', { className: 'todo-general-copy' },
          h('div', { className: 'todo-general-title' }, t('llmTitle')),
          h('div', { className: 'todo-general-desc' }, t('llmHelp')),
          notice
            ? h('div', {
              className: notice.kind === 'error' ? 'todo-general-error' : 'todo-general-status',
              role: notice.kind === 'error' ? 'alert' : 'status',
            }, notice.text)
            : null),
        h('div', { className: 'todo-general-control' },
          h(Switch, { checked: enabled, onChange: toggle, disabled: busy, label: t('llmTitle') })))
    }

    // ---------------------------------------------------------------- 注册

    function apply(ctx) {
      let locale = null
      try {
        locale = ctx.locale || (typeof ctx.get === 'function' ? ctx.get('locale') : null)
      } catch {
        locale = null
      }

      let hostTranslator = (key, params) => formatEntry(DICT.zh[key] === undefined ? key : DICT.zh[key], params)
      if (locale && typeof locale.register === 'function' && typeof locale.bind === 'function') {
        const register = () => locale.register(NS, { zh: DICT.zh, 'zh-CN': DICT.zh, 'zh-TW': DICT['zh-TW'], en: DICT.en })
        try {
          if (typeof ctx.effect === 'function') ctx.effect(register, 'todo-wall: dictionaries')
          else register()
          const bound = locale.bind(NS)
          if (typeof bound === 'function') {
            hostTranslator = (key, params) => {
              try {
                const value = bound(key, params)
                const text = typeof value === 'string' && value !== ''
                  ? value
                  : (DICT.zh[key] === undefined ? key : DICT.zh[key])
                return formatEntry(text, params)
              } catch {
                return formatEntry(DICT.zh[key] === undefined ? key : DICT.zh[key], params)
              }
            }
          }
        } catch (error) {
          console.warn('[todo-wall] locale registration skipped', error)
        }
      }
      const t = (key, params) => {
        const lang = (WALL_STORE && typeof WALL_STORE.getSnapshot === 'function' && WALL_STORE.getSnapshot().config && WALL_STORE.getSnapshot().config.language) || 'auto'
        if (lang === 'zh-CN') return formatEntry(DICT.zh[key] === undefined ? key : DICT.zh[key], params)
        if (lang === 'zh-TW') {
          const raw = DICT['zh-TW'][key] !== undefined ? DICT['zh-TW'][key] : (DICT.zh[key] === undefined ? key : DICT.zh[key])
          return formatEntry(raw, params)
        }
        if (lang === 'en') {
          const raw = DICT.en[key] !== undefined ? DICT.en[key] : (DICT.zh[key] === undefined ? key : DICT.zh[key])
          return formatEntry(raw, params)
        }
        return hostTranslator(key, params)
      }
      translator = t

      // 桥接 DSH 可选会话/对话/导航服务：0.2.x 缺失时静默降级，不阻塞插件挂载。
      DSH_BRIDGE.ctx = ctx
      ctx.effect(() => () => {
        DSH_BRIDGE.ctx = null
        DSH_BRIDGE.sessions = null
        DSH_BRIDGE.workspaces = null
        DSH_BRIDGE.conversation = null
        DSH_BRIDGE.uiWorkspace = null
        DSH_BRIDGE.uiSession = null
        DSH_BRIDGE.layout = null
      }, 'todo-wall: bridge cleanup')
      if (typeof ctx.inject === 'function') {
        for (const svc of ['sessions', 'workspaces', 'conversation', 'uiWorkspace', 'uiSession', 'layout']) {
          try {
            ctx.inject([svc], (scope) => {
              scope.effect(() => {
                DSH_BRIDGE[svc] = (scope && scope[svc]) || null
                return () => { DSH_BRIDGE[svc] = null }
              }, `todo-wall: ${svc} ref`)
            })
          } catch { /* 可选服务不可用时忽略 */ }
        }
      }

      // 全局样式：入口按钮不依赖墙面板是否挂载。
      try { ctx.effect(() => ensureStyle(), 'todo-wall: global styles') } catch (error) { console.warn('[todo-wall] styles', error) }

      // 开墙快捷键：默认 Ctrl+Shift+T，被占则退让到备选绑定。
      if (typeof ctx.inject === 'function') {
        ctx.inject(['shortcuts'], (scope) => {
          const sc = scope.shortcuts
          if (!sc || typeof sc.register !== 'function') return
          scope.effect(() => {
            const prof = `${sc.runtime}:${sc.platform}`
            const free = (binding) => {
              try {
                const d = typeof sc.describeBinding === 'function' ? sc.describeBinding(binding) : null
                return !d || (!d.issue && !(d.conflicts || []).length)
              } catch { return false }
            }
            const cands = [
              { code: 'KeyT', modifiers: ['primary', 'shift'] },
              { code: 'KeyT', modifiers: ['primary', 'alt'] },
              { code: 'KeyW', modifiers: ['primary', 'shift'] },
            ]
            const binding = cands.find(free)
            let off = null
            try {
              off = sc.register({
                id: 'sticky-wall.open',
                label: () => t('nav'),
                aliases: ['sticky wall', 'todo wall', '便签墙', '便籤牆'],
                defaults: binding ? { [prof]: binding } : {},
                regions: ['page', 'editable'],
                modals: [],
                resolve: () => { openRight(); return { status: 'handled' } },
              })
            } catch (error) {
              console.warn('[sticky-wall] shortcut register failed', error)
              return () => {}
            }
            return () => { if (typeof off === 'function') off() }
          }, 'sticky-wall: open shortcut')
        })
      }

      const slots = ctx.slots
      if (!slots || typeof slots.inject !== 'function' || typeof slots.register !== 'function') return

      // 入口按钮：右上会话标题栏图标排。
      slots.inject('conversation.session.header.utilities', () => slots.register({
        name: 'conversation.session.header.utilities',
        id: PANEL_ID,
        order: -5,
        locale: NS,
        inject: (sessionId) => ({ sid: sessionId, t, open: openRight }),
      }, HeaderToggle))

      slots.inject('settings.general.item', () => slots.register({
        name: 'settings.general.item',
        id: 'todo-wall-llm',
        order: 42,
      }, GeneralSettingsRow))

      // 老版本 DSH（无右栏服务）降级：左导航 + 主面板，保证墙可达。
      let legacyDisposers = []
      const hasRight = typeof ctx.get === 'function' && !!ctx.get('sidebarRightTabs')
      if (!hasRight) {
        legacyDisposers.push(slots.inject('sidebar.panellist', () => slots.register({
          name: 'sidebar.panellist', id: PANEL_ID, order: 5, label: () => t('nav'),
        }, () => h(NoteIcon, { size: 16 }))))
        legacyDisposers.push(slots.inject('main', () => slots.register({ name: 'main', key: PANEL_ID }, PaneBody)))
      }
      ctx.effect(() => () => {
        legacyDisposers.forEach((d) => { try { d() } catch { /* 撤销不能抛错 */ } })
        legacyDisposers = []
      }, 'todo-wall: legacy cleanup')

      // 右栏标签页：便签墙开在右侧栏，不盖住主对话区。服务缺失时只保留入口按钮以外的贡献。
      if (typeof ctx.inject === 'function') {
        ctx.inject(['sidebarRight', 'sidebarRightTabs'], (scope) => {
          const right = scope.sidebarRight
          const tabs = scope.sidebarRightTabs
          if (!right || !tabs || typeof tabs.register !== 'function' || typeof right.openTab !== 'function') return
          legacyDisposers.forEach((d) => { try { d() } catch { /* 撤销不能抛错 */ } })
          legacyDisposers = []
          scope.effect(() => {
            openRight = () => {
              try { right.openTab(PANEL_ID) } catch (error) { console.warn('[todo-wall] open right pane', error) }
            }
            return () => { openRight = () => {} }
          }, 'todo-wall: right opener')
          scope.effect(() => tabs.register({
            id: PANEL_ID,
            kind: PANEL_ID,
            title: () => t('nav'),
            keepMounted: true,
            // 右栏「开始」引导列表里的一张卡片：点它打开便签墙标签。
            guide: [{
              id: 'open',
              order: 35,
              title: () => t('nav'),
              description: () => t('guideDesc'),
              icon: NoteIcon,
            }],
          }), 'todo-wall: right tab type')
          scope.effect(() => slots.inject('sidebar.right.pane.tab', () => slots.register({
            name: 'sidebar.right.pane.tab',
            key: PANEL_ID,
            locale: NS,
            inject: (sessionId) => ({ sid: sessionId, t }),
          }, PaneBody)), 'todo-wall: right tab body')
        })
      }
    }

    let openRight = () => {}
    let translator = (key, params) => formatEntry(DICT.zh[key] === undefined ? key : DICT.zh[key], params)

    return { inject: ['slots', 'locale'], apply }
  },
})
