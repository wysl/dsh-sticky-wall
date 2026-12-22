    // ---------------------------------------------------------------- 主面板

    function WallPanel({ sid = null } = {}) {
      const t = translator
      const store = WALL_STORE
      const snapshot = useSnapshot(store)
      const sessionsCatalog = useSessionCatalog()
      const currentSessionId = sid || sessionsCatalog.mainSessionId || null
      const currentWorkspaceId = resolveCurrentWorkspaceId(currentSessionId, sessionsCatalog, snapshot.workspaces || [])
      const currentWorkspaceObj = currentWorkspaceId
        ? (snapshot.workspaces || []).find((w) => w.id === currentWorkspaceId)
        : null
      const currentWorkspaceTitle = currentWorkspaceObj ? (currentWorkspaceObj.title || currentWorkspaceObj.path || currentWorkspaceId) : ''
      const [remotePulseIds, setRemotePulseIds] = React.useState([])
      const [unlockedPulseIds, setUnlockedPulseIds] = React.useState([])
      const lastRemoteRevRef = React.useRef(0)

      React.useEffect(() => {
        const evt = snapshot.lastRemoteEvent
        if (!evt || typeof evt.rev !== 'number' || evt.rev === lastRemoteRevRef.current) return undefined
        lastRemoteRevRef.current = evt.rev
        const ids = Array.isArray(evt.ids) ? evt.ids : []
        if (evt.source === 'agent') {
          setNotice({ kind: 'ok', text: t('agentUpdated') })
        }
        if (ids.length === 0) return undefined
        setRemotePulseIds(ids)
        const timer = setTimeout(() => setRemotePulseIds([]), 1200)
        return () => clearTimeout(timer)
      }, [snapshot.lastRemoteEvent])

      const [query, setQuery] = React.useState('')
      const [filter, setFilter] = React.useState('all')
      const [editingId, setEditingId] = React.useState(null)
      const [settingsOpen, setSettingsOpen] = React.useState(false)
      const [syncOpen, setSyncOpen] = React.useState(false)
      const [notice, setNotice] = React.useState(null)
      const [busy, setBusy] = React.useState(false)
      const [closing, setClosing] = React.useState(false)
      const [removingIds, setRemovingIds] = React.useState([])
      const [trashOpen, setTrashOpen] = React.useState(false)
      const [ctxMenu, setCtxMenu] = React.useState(null)
      const [blankMenu, setBlankMenu] = React.useState(null)
      const [moreMenu, setMoreMenu] = React.useState(null)
      const [labelsOpen, setLabelsOpen] = React.useState(false)
      const [pendingTextEdit, setPendingTextEdit] = React.useState(null)
      const [viewport, setViewport] = React.useState({ top: 0, height: 800 })
      const [fleckSeed] = React.useState(() => Date.now() % 100000)
      const [view, setView] = React.useState('wall')
      const ZOOM_STEPS = [0.5, 0.65, 0.8, 0.9, 1, 1.15, 1.3, 1.5]
      const [zoom, setZoom] = React.useState(() => {
        try {
          const saved = Number(sessionStorage.getItem('dsh-todo:zoom'))
          if (Number.isFinite(saved) && saved >= 0.5 && saved <= 1.5) return saved
        } catch { /* ignore */ }
        return 1
      })
      React.useEffect(() => {
        try { sessionStorage.setItem('dsh-todo:zoom', String(zoom)) } catch { /* ignore */ }
      }, [zoom])
      const stepZoom = React.useCallback((dir) => {
        setZoom((prev) => {
          if (dir > 0) {
            const next = ZOOM_STEPS.find((s) => s > prev + 0.001)
            return next || ZOOM_STEPS[ZOOM_STEPS.length - 1]
          }
          const rev = ZOOM_STEPS.slice().reverse().find((s) => s < prev - 0.001)
          return rev || ZOOM_STEPS[0]
        })
      }, [])
      const [selectedIds, setSelectedIds] = React.useState([])
      const [showArchived, setShowArchived] = React.useState(false)
      const syncStatus = snapshot.syncStatus || { role: 'standalone' }
      const [onlyCurrentWorkspace, setOnlyCurrentWorkspace] = React.useState(syncStatus.role !== 'client')
      const [onlyCurrentSession, setOnlyCurrentSession] = React.useState(false)
      React.useEffect(() => {
        if (syncStatus.role === 'client') {
          setOnlyCurrentWorkspace(false)
        } else if (currentSessionId) {
          setOnlyCurrentWorkspace(true)
        }
      }, [currentSessionId, syncStatus.role])
      const [stackMode, setStackMode] = React.useState(false)
      const [pileIndex, setPileIndex] = React.useState({})
      const [groupMode, setGroupMode] = React.useState('key')
      const [hoverPile, setHoverPile] = React.useState(null)
      const [tour, setTour] = React.useState(null)
      const [hoverCard, setHoverCard] = React.useState(null)
      const [searchOpen, setSearchOpen] = React.useState(false)
      const [searchTip, setSearchTip] = React.useState(false)
      React.useEffect(() => {
        if (!searchOpen) return undefined
        const raf = requestAnimationFrame(() => { if (searchRef.current) searchRef.current.focus() })
        return () => cancelAnimationFrame(raf)
      }, [searchOpen])
      React.useEffect(() => {
        if (!searchTip) return undefined
        const hide = (event) => {
          if (event.target && event.target.closest && event.target.closest('.todo-search')) return
          setSearchTip(false)
        }
        window.addEventListener('mousemove', hide)
        return () => window.removeEventListener('mousemove', hide)
      }, [searchTip])
      React.useEffect(() => { if (query) setSearchTip(false) }, [query])
      const rootRef = React.useRef(null)
      const searchRef = React.useRef(null)
      const scrollRef = React.useRef(null)
      const pointerY = React.useRef(null)
      const autoScroll = React.useRef(null)
      const draftRef = React.useRef(null)
      const draftTouchedRef = React.useRef(false)
      const prevEditingRef = React.useRef(null)

      // 草稿便签（双击/新建产生）若关闭时没有任何编辑/选项操作，自动取消创建（不污染撤销栈）。
      React.useEffect(() => {
        const prev = prevEditingRef.current
        prevEditingRef.current = editingId
        if (prev && draftRef.current === prev && !draftTouchedRef.current) {
          draftRef.current = null
          void store.discardDraft(prev).then((result) => {
            if (result.ok) setNotice({ kind: 'ok', text: t('draftCancelled') })
          })
        }
      }, [editingId])

      // 大墙性能：只渲染视口附近（上下各留一屏余量）的便签；切回墙视图时重新绑定滚动监听。
      React.useEffect(() => {
        if (view !== 'wall') return undefined
        const node = scrollRef.current
        if (!node) return undefined
        let raf = null
        const measure = () => {
          raf = null
          setViewport({ top: node.scrollTop, height: node.clientHeight || 800 })
        }
        const onScroll = () => { if (raf === null) raf = requestAnimationFrame(measure) }
        measure()
        node.addEventListener('scroll', onScroll, { passive: true })
        window.addEventListener('resize', onScroll)
        const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(onScroll) : null
        if (ro) ro.observe(node)
        return () => {
          node.removeEventListener('scroll', onScroll)
          window.removeEventListener('resize', onScroll)
          if (ro) ro.disconnect()
          if (raf !== null) cancelAnimationFrame(raf)
        }
      }, [view])

      // Ctrl/⌘ + 滚轮缩放画布（仅墙视图生效）。
      React.useEffect(() => {
        if (view !== 'wall') return undefined
        const node = scrollRef.current
        if (!node) return undefined
        const onWheel = (event) => {
          if (!(event.ctrlKey || event.metaKey)) return
          event.preventDefault()
          stepZoom(event.deltaY < 0 ? 1 : -1)
        }
        node.addEventListener('wheel', onWheel, { passive: false })
        return () => node.removeEventListener('wheel', onWheel)
      }, [view, stepZoom])

      React.useEffect(() => {
        if (!notice) return undefined
        const handle = setTimeout(() => setNotice(null), 3000)
        return () => clearTimeout(handle)
      }, [notice])

      // 任务被删/导入替换后，剪掉已不存在的选中 id。
      React.useEffect(() => {
        setSelectedIds((list) => list.filter((id) => snapshot.tasks.some((x) => x.id === id)))
      }, [snapshot.tasks])

      React.useEffect(() => () => {
        if (autoScroll.current !== null) {
          clearInterval(autoScroll.current)
          autoScroll.current = null
        }
      }, [])

      const tasks = snapshot.tasks
      const parsed = parseQuery(query)
      const freeText = parsed.text
      const inArchiveScope = (task) => (showArchived ? task.archived === true : task.archived !== true)
      const matchesLocalWorkspace = (task, targetWsId) => {
        if (!targetWsId || !task.workspaceId) return false
        if (task.workspaceId === targetWsId) return true
        const wsInfo = resolveWorkspaceInfo(task.workspaceId, snapshot.workspaces || [], snapshot.remoteWorkspaces || [], t)
        return Boolean(wsInfo && wsInfo.localId === targetWsId)
      }
      const inWorkspaceScope = (task) => (!onlyCurrentWorkspace || !currentWorkspaceId || matchesLocalWorkspace(task, currentWorkspaceId))
      const matchWorkspace = (task) => {
        if (!inWorkspaceScope(task)) return false
        if (!parsed.workspace) return true
        if (parsed.workspace === 'current' || parsed.workspace === '本工作区' || parsed.workspace === '本工作區') {
          return Boolean(currentWorkspaceId) && matchesLocalWorkspace(task, currentWorkspaceId)
        }
        if (!task.workspaceId) return false
        if (task.workspaceId.toLowerCase() === parsed.workspace) return true
        const wsInfo = resolveWorkspaceInfo(task.workspaceId, snapshot.workspaces || [], snapshot.remoteWorkspaces || [], t)
        if (wsInfo && wsInfo.workspace && (wsInfo.workspace.title || wsInfo.workspace.path || '').toLowerCase().includes(parsed.workspace)) return true
        if (wsInfo && wsInfo.remoteTitle && wsInfo.remoteTitle.toLowerCase().includes(parsed.workspace)) return true
        return false
      }
      const matchSession = (task) => {
        if (onlyCurrentSession && currentSessionId && task.sessionId !== currentSessionId) return false
        if (!parsed.session) return true
        if (parsed.session === 'current' || parsed.session === '本会话' || parsed.session === '本會話') {
          return Boolean(currentSessionId) && task.sessionId === currentSessionId
        }
        if (!task.sessionId) return false
        if (task.sessionId.toLowerCase().includes(parsed.session)) return true
        const label = resolveSessionLabel(task.sessionId, sessionsCatalog)
        return label ? label.toLowerCase().includes(parsed.session) : false
      }
      const byFilter = tasks.filter((task) => {
        if (filter === 'recurring') {
          if (!task.recurrence) return false
        } else if (filter !== 'all') {
          if (task.recurrence || task.status !== filter) return false
        }
        if (parsed.status) {
          if (parsed.status === 'recurring' || parsed.status === '循环' || parsed.status === '循環') {
            if (!task.recurrence) return false
          } else if (task.recurrence || task.status !== parsed.status) {
            return false
          }
        }
        if (!inArchiveScope(task)) return false
        if (!matchWorkspace(task)) return false
        if (!matchSession(task)) return false
        if (parsed.label) {
          const eq = parsed.label.indexOf('=')
          const k = eq >= 0 ? parsed.label.slice(0, eq) : parsed.label
          const v = eq >= 0 ? parsed.label.slice(eq + 1) : null
          const labels = task.labels || {}
          if (!Object.prototype.hasOwnProperty.call(labels, k)) return false
          if (v !== null) {
            const actual = String(labels[k])
            if (v.endsWith('/') ? !actual.startsWith(v) : actual !== v) return false
          }
        }
        if (!freeText) return true
        const needle = freeText.toLowerCase()
        const sesLabel = task.sessionId ? resolveSessionLabel(task.sessionId, sessionsCatalog) : ''
        return task.title.toLowerCase().includes(needle)
          || (task.note || '').toLowerCase().includes(needle)
          || timeText(task, t).toLowerCase().includes(needle)
          || (sesLabel && sesLabel.toLowerCase().includes(needle))
          || Object.entries(task.labels || {}).some(([k, v]) => k.toLowerCase().includes(needle) || String(v).toLowerCase().includes(needle))
      })
      const visibleIds = new Set(byFilter.map((task) => task.id))
      const inSessionScope = (task) => (!onlyCurrentSession || !currentSessionId || task.sessionId === currentSessionId)
      const archivedCount = tasks.filter((task) => task.archived === true && inWorkspaceScope(task) && inSessionScope(task)).length
      const currentWorkspaceCount = currentWorkspaceId
        ? tasks.filter((task) => inArchiveScope(task) && inSessionScope(task) && !task.parentId && matchesLocalWorkspace(task, currentWorkspaceId)).length
        : 0
      const currentSessionCount = currentSessionId
        ? tasks.filter((task) => inArchiveScope(task) && inWorkspaceScope(task) && !task.parentId && task.sessionId === currentSessionId).length
        : 0

      const scopeTasks = tasks.filter((task) => inArchiveScope(task) && inWorkspaceScope(task) && inSessionScope(task) && !task.parentId)
      const counts = { all: scopeTasks.length, recurring: 0 }
      for (const status of STATUSES) counts[status] = 0
      for (const task of scopeTasks) {
        if (task.recurrence) counts.recurring += 1
        else counts[task.status] += 1
      }

      const canvasRef = React.useRef(null)
      const [canvasWidth, setCanvasWidth] = React.useState(900)

      React.useEffect(() => {
        const node = scrollRef.current || rootRef.current
        const measure = () => {
          const width = scrollRef.current
            ? scrollRef.current.clientWidth
            : (rootRef.current ? rootRef.current.clientWidth : 900)
          setCanvasWidth(Math.max(320, width || 900))
        }
        measure()
        window.addEventListener('resize', measure)
        const ro = node && typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null
        if (ro) ro.observe(node)
        return () => {
          window.removeEventListener('resize', measure)
          if (ro) ro.disconnect()
        }
      }, [view])

      // 各筛选视图统一使用保存的坐标，支持直接拖动卡片；不再强制紧凑重排。
      const filteredSorted = byFilter.slice().sort((left, right) => stackMode
        ? String(left.createdAt || '').localeCompare(String(right.createdAt || '')) || String(left.id).localeCompare(String(right.id))
        : String(left.updatedAt || '').localeCompare(String(right.updatedAt || '')))
      const displayPos = {}
      for (const task of filteredSorted) displayPos[task.id] = { x: task.x ?? 24, y: task.y ?? 24 }
      const inViewport = (y) => y + NOTE_H >= (viewport.top / zoom) - 240 && y <= ((viewport.top + viewport.height) / zoom) + 240
      const sortedVisible = filteredSorted.filter((task) => inViewport(displayPos[task.id].y))
      const wallAll = filteredSorted.filter((x) => !x.parentId)
      const wallSorted = sortedVisible.filter((x) => !x.parentId)
      // 组合模式先对全部非子任务、非「进行中」卡分堆，再按堆锚点做视口裁剪；避免视口外的同组卡丢失或拖堆漏移
      const pileSource = stackMode ? wallAll.filter((x) => x.status !== 'active') : []
      const pileGroups = stackMode
        ? (() => {
          const buckets = new Map()
          for (const item of pileSource) {
            const entries = Object.entries(item.labels || {})
            let bucket = ''
            if (entries.length > 0) {
              const [k, v] = entries[0]
              bucket = groupMode === 'kv' ? `${k}=${v}` : k
            }
            if (!buckets.has(bucket)) buckets.set(bucket, [])
            buckets.get(bucket).push(item)
          }
          return [...buckets.entries()].map(([value, items]) => ({
            key: value || '__none__',
            status: items[0].status,
            value,
            items,
            anchor: { x: 24, y: 24 },
          }))
        })()
        : []
      if (pileGroups.length > 0) {
        const cols = Math.max(1, Math.floor((canvasWidth - 48 + 28) / (NOTE_W + 28)))
        pileGroups.forEach((g, i) => {
          const stored = {
            x: Math.min(...g.items.map((t) => t.x ?? 24)),
            y: Math.min(...g.items.map((t) => t.y ?? 24)),
          }
          // 组内卡都还在默认坐标 = 这组从没被拖动过，给它一个网格槽位；否则用存下来的锚点，拖动才留得住
          const untouched = g.items.every((t) => (t.x ?? 24) === 24 && (t.y ?? 24) === 24)
          g.anchor = untouched
            ? { x: 24 + (i % cols) * (NOTE_W + 28), y: 24 + Math.floor(i / cols) * (NOTE_H + 28) }
            : stored
        })
      }
      const visiblePileGroups = pileGroups.filter((g) => inViewport(g.anchor.y))
      function pileMove(key, dx, dy) {
        const g = pileGroups.find((x) => x.key === key)
        if (!g) return
        const from = g.anchor || { x: 24, y: 24 }
        const nx = Math.max(0, Math.round(from.x + dx))
        const ny = Math.max(0, Math.round(from.y + dy))
        const minX = Math.min(...g.items.map((t) => t.x ?? 24))
        const minY = Math.min(...g.items.map((t) => t.y ?? 24))
        // 按组内相对偏移整体挪到新锚点：兼容首次从网格槽位拖动的 untouched 堆，也保留散开时的组内相对布局
        void store.arrange(g.items.map((t) => ({
          id: t.id,
          x: Math.max(0, Math.round(nx + ((t.x ?? 24) - minX))),
          y: Math.max(0, Math.round(ny + ((t.y ?? 24) - minY))),
        })))
      }
      const looseCards = stackMode ? wallSorted.filter((x) => x.status === 'active') : wallSorted
      const childrenOf = (id) => tasks.filter((x) => x.parentId === id)
      const progRank = { planned: 0, active: 1, done: 2, cancelled: 2 }
      const lagOf = (task) => {
        const k = childrenOf(task.id)
        return k.length > 0 && progRank[task.status] < Math.max(...k.map((c) => progRank[c.status]))
      }
      const unmetDepsOf = (task) => (task.blockedBy || []).filter((bid) => {
        const b = tasks.find((x) => x.id === bid)
        return b && b.status !== 'done' && b.status !== 'cancelled'
      }).length
      const tourKids = tour ? childrenOf(tour.parentId) : []
      function cycleTour(dir) {
        setTour((prev) => (prev && tourKids.length ? { ...prev, index: (prev.index + dir + tourKids.length + 1) % (tourKids.length + 1) } : prev))
      }
      const tourItem = (task) => [task, ...childrenOf(task.id)][tour ? tour.index : 0]
      React.useEffect(() => {
        if (!tour) return undefined
        const onDown = (event) => {
          if (event.target && event.target.closest && event.target.closest('.tour-card')) return
          setTour(null)
        }
        window.addEventListener('pointerdown', onDown, true)
        return () => window.removeEventListener('pointerdown', onDown, true)
      }, [tour])

      const canvasHeight = Math.max(
        snapshot.phase === 'loading' ? 320 : 0,
        ...filteredSorted.map((task) => displayPos[task.id].y + NOTE_H + 56),
        ...pileGroups.map((g) => g.anchor.y + NOTE_H + 56),
        360,
      )

      function beginDragScroll() {
        if (autoScroll.current !== null) return
        autoScroll.current = setInterval(() => {
          const y = pointerY.current
          const region = scrollRef.current
          if (y === null || region === null) return
          const edge = 64
          if (y < edge) region.scrollTop -= 14
          else if (y > window.innerHeight - edge) region.scrollTop += 14
        }, 40)
      }

      function endDragScroll() {
        if (autoScroll.current !== null) {
          clearInterval(autoScroll.current)
          autoScroll.current = null
        }
        pointerY.current = null
      }

      async function moveNote(id, x, y) {
        const result = await store.update(id, { x, y })
        if (!result.ok) setNotice({ kind: 'error', text: requestErrorText(t, result) })
      }

      function findSpot() {
        const width = canvasWidth
        const candidates = []
        for (let row = 0; row < 40; row += 1) {
          for (let col = 0; col === 0 || col * (NOTE_W + GAP) + 24 + NOTE_W < width - 12; col += 1) {
            candidates.push({ x: 24 + col * (NOTE_W + GAP), y: 24 + row * (NOTE_H + GAP) })
          }
        }
        const activePeers = wallSorted
        const free = candidates.find((spot) => activePeers.every((task) => (
          Math.abs((task.x ?? 0) - spot.x) > NOTE_W * 0.7 || Math.abs((task.y ?? 0) - spot.y) > NOTE_H * 0.7
        )))
        if (free) return free
        return { x: 24, y: 24 + activePeers.length * 20 }
      }

      async function createNote(coord) {
        if (busy || editingId !== null) return
        setBusy(true)
        const spot = coord || findSpot()
        const payload = { title: t('titlePlaceholder'), note: '', x: spot.x, y: spot.y, color: 'cream' }
        if (currentWorkspaceId) payload.workspaceId = currentWorkspaceId
        if (currentSessionId) payload.sessionId = currentSessionId
        const result = await store.create(payload)
        setBusy(false)
        if (!result.ok) {
          setNotice({ kind: 'error', text: requestErrorText(t, result) })
          return
        }
        draftRef.current = result.data.task.id
        draftTouchedRef.current = false
        setClosing(false)
        setEditingId(result.data.task.id)
        setNotice({ kind: 'ok', text: t('created') })
      }

      function toggleSelect(id) {
        setSelectedIds((list) => (list.includes(id) ? list.filter((x) => x !== id) : list.concat(id)))
      }
      function toggleAll() {
        setSelectedIds((list) => (byFilter.length > 0 && byFilter.every((x) => list.includes(x.id)) ? [] : byFilter.map((x) => x.id)))
      }
      async function dropStatus(id, status) {
        const result = await store.update(id, { status })
        if (result.ok) {
          if (result.data && result.data.recurred) {
            const nextWhen = result.data.task.planStartAt || result.data.task.planEndAt
            setNotice({ kind: 'ok', text: t('recurAdvanced', { when: nextWhen ? formatWhen(nextWhen) : '—' }) })
          } else {
            setNotice({ kind: 'ok', text: t('dropStatus', { status: t('status' + status.charAt(0).toUpperCase() + status.slice(1)) }) })
          }
        } else setNotice({ kind: 'error', text: requestErrorText(t, result) })
      }
      function openEditFromList(id) {
        // 列表内就地编辑（模态卡），不跳回墙视图。
        setClosing(false)
        setEditingId(id)
      }
      function locateFirst() {
        const first = byFilter[0]
        if (!first || !scrollRef.current) return
        setView('wall')
        scrollRef.current.scrollTo({ top: Math.max(0, (first.y ?? 0) - 40), behavior: 'smooth' })
      }
      function canvasDoubleClick(event) {
        if (event.target.closest('.todo-note') || event.target.closest('.todo-editor') || event.target.closest('.todo-zoom-pill')) return
        const canvas = canvasRef.current
        if (!canvas) return
        const rect = canvas.getBoundingClientRect()
        const z = zoom || 1
        const boardW = Math.max(canvasWidth, Math.round(canvasWidth / z))
        const x = Math.max(8, Math.min((event.clientX - rect.left) / z, Math.max(8, boardW - NOTE_W - 8)))
        const y = Math.max(8, (event.clientY - rect.top) / z)
        void createNote({ x, y })
      }

      /** 墙面空白右键：新建 / 粘贴为便签 / 整理。 */
      function blankContextMenu(event) {
        if (event.target.closest('.todo-note') || event.target.closest('.todo-editor') || event.target.closest('.todo-zoom-pill')) return
        event.preventDefault()
        const canvas = canvasRef.current
        let coord = null
        if (canvas) {
          const rect = canvas.getBoundingClientRect()
          const z = zoom || 1
          const boardW = Math.max(canvasWidth, Math.round(canvasWidth / z))
          coord = {
            x: Math.max(8, Math.min((event.clientX - rect.left) / z, Math.max(8, boardW - NOTE_W - 8))),
            y: Math.max(8, (event.clientY - rect.top) / z),
          }
        }
        setBlankMenu({ x: event.clientX, y: event.clientY, coord })
      }

      /** 解析粘贴文本：首行若为 Markdown 标题（# ...），提取 # 后内容为标题、其余为正文；否则首行标题、其余正文。 */
      function parsePastedNote(raw) {
        const text = String(raw || '').trim()
        if (!text) return null
        const lines = text.split(/\r?\n/)
        const firstLine = lines[0]
        const rest = lines.slice(1).join('\n').trim()
        const headingMatch = /^#{1,6}[ \t]*(.+?)\s*$/.exec(firstLine)
        if (headingMatch && headingMatch[1]) {
          return { title: headingMatch[1].trim().slice(0, 200), note: rest }
        }
        return { title: firstLine.trim().slice(0, 200), note: rest }
      }

      /** 剪贴板文本一键变便签：识别 Markdown # 标题行或默认首行标题，其余为正文。 */
      async function pasteCreate(coord) {
        let text = ''
        try { text = await navigator.clipboard.readText() } catch { setNotice({ kind: 'error', text: t('pasteFail') }); return }
        const parsed = parsePastedNote(text)
        if (!parsed) { setNotice({ kind: 'error', text: t('pasteEmpty') }); return }
        const { title, note } = parsed
        setBusy(true)
        const spot = coord || findSpot()
        const payload = { title, note, x: spot.x, y: spot.y, color: 'cream' }
        if (currentWorkspaceId) payload.workspaceId = currentWorkspaceId
        if (currentSessionId) payload.sessionId = currentSessionId
        const result = await store.create(payload)
        setBusy(false)
        if (!result.ok) { setNotice({ kind: 'error', text: requestErrorText(t, result) }); return }
        draftRef.current = result.data.task.id
        draftTouchedRef.current = true // 粘贴已有内容，不算空草稿
        setClosing(false)
        setEditingId(result.data.task.id)
        setNotice({ kind: 'ok', text: t('created') })
      }

      React.useEffect(() => {
        if (!blankMenu) return undefined
        const onKey = (event) => { if (event.key === 'Escape') setBlankMenu(null) }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
      }, [blankMenu])

      React.useEffect(() => {
        if (!moreMenu) return undefined
        const onKey = (event) => { if (event.key === 'Escape') setMoreMenu(null) }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
      }, [moreMenu])

      // 键盘流：/ 搜索、n 新建、e 编辑、Delete 删除；守卫墙可见且焦点不在输入控件。
      const keyStateRef = React.useRef(null)
      keyStateRef.current = { byFilter, renderTasks: sortedVisible, visibleIds, editingId, selectedIds, stackMode, hoverPile, piles: pileGroups.map((g) => ({ key: g.key, len: g.items.length })), tour, tourLen: tourKids.length + 1, hoverCard, hoverKids: hoverCard ? childrenOf(hoverCard).length : 0 }
      const actionsRef = React.useRef(null)
      actionsRef.current = { createNote, removeNote, arrange }
      React.useEffect(() => {
        const onKey = (event) => {
          const root = rootRef.current
          if (!root || root.getBoundingClientRect().width === 0) return
          const el = event.target
          const tag = el && el.tagName
          if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (el && el.isContentEditable)) return
          if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && (event.key === 'z' || event.key === 'Z')) {
            event.preventDefault()
            const run = undoStack.pop()
            if (run) void Promise.resolve(run()).then(() => setNotice({ kind: 'ok', text: t('undoDone') }))
            return
          }
          if ((event.ctrlKey || event.metaKey) && !event.altKey && (event.key === '=' || event.key === '+')) {
            event.preventDefault(); stepZoom(1); return
          }
          if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key === '-') {
            event.preventDefault(); stepZoom(-1); return
          }
          if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key === '0') {
            event.preventDefault(); setZoom(1); return
          }
          if (event.ctrlKey || event.metaKey || event.altKey) return
          const st = keyStateRef.current
          const act = actionsRef.current
          if (st.tour && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
            event.preventDefault()
            const dir = event.key === 'ArrowDown' ? 1 : -1
            setTour((prev) => (prev && st.tourLen ? { ...prev, index: (prev.index + dir + st.tourLen) % st.tourLen } : prev))
            return
          }
          if (st.tour && !st.editingId && event.key === 'Escape') {
            event.preventDefault()
            setTour(null)
            return
          }
          if (!st.tour && st.hoverCard && st.hoverKids > 0 && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
            event.preventDefault()
            setTour({ parentId: st.hoverCard, index: event.key === 'ArrowUp' ? 0 : 1 })
            return
          }
          if (event.key === '/') {
            event.preventDefault()
            setSearchOpen(true)
            setTimeout(() => { if (searchRef.current) searchRef.current.focus() }, 0)
          } else if (event.key === 'n') {
            event.preventDefault()
            void act.createNote()
          } else if (event.key === 'Delete') {
            const id = st.editingId || st.selectedIds[0]
            if (id) { event.preventDefault(); act.removeNote(id) }
          } else if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && st.stackMode && st.hoverPile) {
            const p = st.piles.find((x) => x.key === st.hoverPile)
            if (p) {
              event.preventDefault()
              const dir = event.key === 'ArrowRight' ? 1 : -1
              setPileIndex((prev) => ({ ...prev, [p.key]: ((prev[p.key] || 0) + dir + p.len) % p.len }))
            }
          } else if (event.key === 'r') {
            event.preventDefault()
            void act.arrange()
          }
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
      }, [])

      /** 收回展开卡：先播缩回小卡的形变，再卸载。 */
      /** 收回展开卡：缩到小卡矩形后同矩形对齐淡接，小卡常驻挂载不会重播入场动画。 */
      function collapseEditor() {
        if (editingId === null || closing) return
        setClosing(true)
      }
      function finishClose() {
        maybeCancelDraft()
        draftRef.current = null
        setClosing(false)
        setEditingId(null)
      }
      /** 草稿未做任何编辑/选项操作 → 取消创建（不污染撤销栈）。需要在清空 draftRef 之前调用。 */
      function maybeCancelDraft() {
        const id = draftRef.current
        if (id && !draftTouchedRef.current) {
          draftRef.current = null
          void store.discardDraft(id).then((result) => {
            if (result.ok) setNotice({ kind: 'ok', text: t('draftCancelled') })
          })
        }
      }
      /** 删除：先播小卡缩淡出，再真正移除（进回收站，可撤销）。 */
      function removeNote(id) {
        if (draftRef.current === id) draftRef.current = null
        setRemovingIds((list) => (list.includes(id) ? list : list.concat(id)))
        setTimeout(() => {
          void store.remove(id).then((result) => {
            if (result.ok) setNotice({ kind: 'ok', text: t('removed'), undo: id })
          })
          setRemovingIds((list) => list.filter((item) => item !== id))
          setEditingId((cur) => {
            if (cur !== id) return cur
            setClosing(false)
            return null
          })
        }, 170)
      }

      async function undoDelete(id) {
        setNotice(null)
        const result = await store.restore(id)
        if (!result.ok) setNotice({ kind: 'error', text: requestErrorText(t, result) })
      }

      function openCtx(event, taskId, expanded) {
        event.preventDefault()
        event.stopPropagation()
        setCtxMenu({ x: event.clientX, y: event.clientY, taskId, expanded })
      }
      function ctxEditText(mode) {
        const id = ctxMenu.taskId
        setCtxMenu(null)
        setPendingTextEdit(mode)
        setClosing(false)
        setEditingId(id)
      }

      async function arrange(groupBy = 'none') {
        if (editingId !== null) return
        const width = canvasWidth - 48
        const columns = Math.max(1, Math.floor((width + GAP) / (NOTE_W + GAP)))
        const result = await store.arrangeGrid({ columns, groupBy })
        if (!result.ok) setNotice({ kind: 'error', text: requestErrorText(t, result) })
      }

      function handleUnlocked(unlockedIds, autoDispatchIds = []) {
        if (!Array.isArray(unlockedIds) || unlockedIds.length === 0) return
        setUnlockedPulseIds(unlockedIds)
        setTimeout(() => setUnlockedPulseIds([]), 1800)
        const latestTasks = (store.getSnapshot && store.getSnapshot().tasks) || tasks
        for (const uid of autoDispatchIds) {
          const target = latestTasks.find((item) => item.id === uid)
          if (target) void handleRunSession(target, target.sessionId || currentSessionId)
        }
      }

      const sessionLabelOf = (sessionId) => resolveSessionLabel(sessionId, sessionsCatalog)

      function handleJumpSession(sessionId) {
        const res = openSessionById(sessionId)
        if (!res.ok) setNotice({ kind: 'error', text: t('sessionJumpFail') })
      }

      async function handleToggleCheck(task, lineIdx) {
        const nextNote = toggleChecklistLine(task.note || '', lineIdx)
        if (nextNote === (task.note || '')) return
        const result = await store.update(task.id, { note: nextNote })
        if (!result.ok) setNotice({ kind: 'error', text: requestErrorText(t, result) })
      }

      async function handleToComposer(task) {
        const prompt = formatTaskPrompt(task, { kids: childrenOf(task.id), workspaces: snapshot.workspaces || [], t, forExecute: false })
        const res = await insertPromptToComposer(prompt, currentSessionId)
        if (res.ok) {
          if (!task.sessionId && res.sessionId) void store.update(task.id, { sessionId: res.sessionId })
          setNotice({ kind: 'ok', text: res.mode === 'clipboard' ? t('sentToComposerCopied') : t('sentToComposer') })
        } else {
          setNotice({ kind: 'error', text: res.reason === 'NO_SESSION' ? t('sessionNotFound') : t('sendFailed') })
        }
      }

      async function handleRunSession(task) {
        const prompt = formatTaskPrompt(task, { kids: childrenOf(task.id), workspaces: snapshot.workspaces || [], t, forExecute: true })
        const res = await sendPromptToSession(prompt, currentSessionId)
        if (res.ok) {
          if (!task.sessionId && res.sessionId) void store.update(task.id, { sessionId: res.sessionId })
          if (task.recurrence && res.mode === 'sent' && (res.sessionId || currentSessionId)) {
            ACTIVE_RECUR_STORE.start({ taskId: task.id, taskTitle: task.title, sessionId: res.sessionId || currentSessionId })
          }
          setNotice({
            kind: 'ok',
            text: res.mode === 'sent'
              ? t('sentToSession')
              : res.mode === 'composer'
                ? t('sentToComposer')
                : t('sentToComposerCopied'),
          })
        } else {
          setNotice({ kind: 'error', text: res.reason === 'NO_SESSION' ? t('sessionNotFound') : t('sendFailed') })
        }
      }

      async function handleRunLinkedSession(task) {
        if (!task.sessionId) {
          setNotice({ kind: 'error', text: t('ctxRunLinkedUnset') })
          return
        }
        const prompt = formatTaskPrompt(task, { kids: childrenOf(task.id), workspaces: snapshot.workspaces || [], t, forExecute: true })
        const res = await sendPromptToSession(prompt, task.sessionId)
        if (res.ok) {
          if (task.recurrence && res.mode === 'sent') {
            ACTIVE_RECUR_STORE.start({ taskId: task.id, taskTitle: task.title, sessionId: res.sessionId || task.sessionId })
          }
          const name = sessionLabelOf(task.sessionId)
          setNotice({
            kind: 'ok',
            text: res.mode === 'sent'
              ? t('sentToLinkedSession', { name })
              : res.mode === 'composer'
                ? t('sentToComposer')
                : t('sentToComposerCopied'),
          })
        } else {
          setNotice({ kind: 'error', text: t('sendFailed') })
        }
      }

      async function handleRunNewSession(task) {
        const prompt = formatTaskPrompt(task, { kids: childrenOf(task.id), workspaces: snapshot.workspaces || [], t, forExecute: true })
        const res = await sendPromptToNewSession(prompt, task.workspaceId || currentWorkspaceId || undefined)
        if (res.ok) {
          if (task.recurrence && res.mode === 'sent' && res.sessionId) {
            ACTIVE_RECUR_STORE.start({ taskId: task.id, taskTitle: task.title, sessionId: res.sessionId })
          }
          setNotice({
            kind: 'ok',
            text: res.mode === 'sent'
              ? t('sentToNewSession')
              : res.mode === 'composer'
                ? t('sentToComposer')
                : t('sentToComposerCopied'),
          })
        } else {
          setNotice({ kind: 'error', text: res.reason === 'NEW_SESSION_UNAVAILABLE' ? t('newSessionFail') : t('sendFailed') })
        }
      }

      async function handleRunExecSpace(task, isAuto = false) {
        const res = await dispatchRecurringTask(task, { isAuto, currentSessionId, currentWorkspaceId, t })
        if (res.ok) {
          if (res.execSpace === 'new_session') {
            setNotice({ kind: 'ok', text: isAuto ? t('recurAutoFired', { title: task.title }) : t('sentToNewSession') })
          } else if (res.fellBackToNew) {
            setNotice({ kind: 'ok', text: isAuto ? t('recurAutoFired', { title: task.title }) : t('recurFallbackNewSession') })
          } else {
            const name = sessionLabelOf(res.sessionId || task.sessionId || currentSessionId)
            setNotice({
              kind: 'ok',
              text: isAuto
                ? t('recurAutoFired', { title: task.title })
                : (task.sessionId ? t('sentToLinkedSession', { name }) : t('sentToSession')),
            })
          }
        } else {
          setNotice({
            kind: 'error',
            text: res.reason === 'NEW_SESSION_UNAVAILABLE'
              ? t('newSessionFail')
              : res.reason === 'NO_SESSION'
                ? t('sessionNotFound')
                : t('sendFailed'),
          })
        }
      }

      // 挂载共享周期任务定时自动触发器（与 HeaderToggle 共用单例引用计数）。
      React.useEffect(() => retainRecurScanner(), [])

      const editing = editingId ? tasks.find((task) => task.id === editingId) : null

      const chips = [
        { status: 'all', label: t('filterAll') },
        ...STATUSES.map((status) => ({ status, label: t('status' + status.charAt(0).toUpperCase() + status.slice(1)) })),
        { status: 'recurring', label: t('filterRecurring') },
      ]

      const topbar = h('div', { className: 'todo-topbar' },
        h('div', { className: 'todo-tools' },
          h('button', {
            type: 'button',
            className: 'todo-search-btn' + (query.trim() ? ' has-query' : ''),
            'aria-label': t('search'),
            'aria-expanded': searchOpen ? 'true' : 'false',
            title: t('search') + ' (/)',
            onClick: () => setSearchOpen((prev) => !prev),
          }, h(SearchIcon)),
          h('div', { className: 'todo-chips', role: 'group', 'aria-label': t('statusField') },
            ...chips.map((chip) => h('button', {
              key: chip.status,
              type: 'button',
              className: 'todo-chip',
              'data-status': chip.status === 'all' ? undefined : chip.status,
              'aria-pressed': filter === chip.status ? 'true' : 'false',
              onClick: () => setFilter(chip.status),
            },
              chip.status === 'all' ? null : h('i', { className: 'dot' }),
              chip.label,
              h('span', { className: 'n' }, String(counts[chip.status] || 0)))),
            h('span', { className: 'todo-chip-sep', 'aria-hidden': true }),
            currentWorkspaceId ? h('button', {
              type: 'button',
              className: 'todo-chip',
              'aria-pressed': onlyCurrentWorkspace ? 'true' : 'false',
              title: (onlyCurrentWorkspace ? t('workspaceAllTip') : t('workspaceOnlyTip', { name: currentWorkspaceTitle })) + ` (${currentWorkspaceCount})`,
              onClick: () => setOnlyCurrentWorkspace(!onlyCurrentWorkspace),
            }, t('workspaceOnly'), h('span', { className: 'n' }, String(currentWorkspaceCount))) : null,
            currentSessionId ? h('button', {
              type: 'button',
              className: 'todo-chip',
              'aria-pressed': onlyCurrentSession ? 'true' : 'false',
              title: (onlyCurrentSession ? t('sessionAllTip') : t('sessionOnlyTip')) + ` (${currentSessionCount})`,
              onClick: () => setOnlyCurrentSession(!onlyCurrentSession),
            }, t('sessionOnly'), h('span', { className: 'n' }, String(currentSessionCount))) : null,
            h('button', {
              type: 'button',
              className: 'todo-chip todo-chip-archive',
              'aria-pressed': showArchived ? 'true' : 'false',
              title: (showArchived ? t('archiveBackTip') : t('archiveViewTip')) + ` (${archivedCount})`,
              onClick: () => setShowArchived(!showArchived),
            }, t('archive'), h('span', { className: 'n' }, String(archivedCount)))),
          h('button', {
            type: 'button',
            className: 'todo-btn ghost icon',
            style: { marginLeft: 'auto' },
            'aria-label': t('more'),
            title: t('more'),
            onClick: (event) => {
              const r = event.currentTarget.getBoundingClientRect()
              setMoreMenu({ x: r.right, y: r.bottom + 4 })
            },
          }, h(MoreIcon))))

      const maxCardRight = Math.max(
        canvasWidth,
        Math.round(canvasWidth / (zoom || 1)),
        ...filteredSorted.map((task) => (displayPos[task.id].x ?? 24) + NOTE_W + 48),
        ...pileGroups.map((g) => (g.anchor.x ?? 24) + NOTE_W + 64),
      )
      const boardH = Math.max(canvasHeight, Math.round(viewport.height / (zoom || 1)))

      const wall = h('div', { className: 'todo-wall-wrap' },
        h('div', {
          ref: scrollRef,
          className: 'todo-scroll todo-board-bg',
          // 点空白墙面（非便签、非展开卡）收回小卡面；未提交文本由 NoteEditor 卸载时落盘。
          onClick: (event) => {
            if (editingId === null) return
            if (event.target.closest('.todo-editor') || event.target.closest('.todo-note') || event.target.closest('.todo-zoom-pill')) return
            collapseEditor()
          },
        },
          h('div', {
            className: 'todo-canvas-sizer',
            style: zoom === 1 ? undefined : { width: `${Math.ceil(maxCardRight * zoom)}px`, height: `${Math.ceil(boardH * zoom)}px` },
          },
            h('div', {
              ref: canvasRef,
              className: 'todo-canvas',
              style: {
                minHeight: `${boardH}px`,
                ...(zoom === 1 ? {} : { width: `${maxCardRight}px`, transform: `scale(${zoom})`, transformOrigin: '0 0' }),
              },
              onDoubleClick: canvasDoubleClick,
              onContextMenu: blankContextMenu,
            },
              h(Flecks, { width: maxCardRight, height: boardH, seed: fleckSeed }),
              !stackMode ? h(DependencyLayer, { tasks: wallAll, allTasks: tasks, displayPos, hoverCard, width: maxCardRight, height: boardH }) : null,
              ...looseCards.map((task) => (tour && tour.parentId === task.id && childrenOf(task.id).length > 0 ? h(NoteCard, {
            key: `tourcard-${task.id}`,
            task: { ...tourItem(task), x: displayPos[task.id].x, y: displayPos[task.id].y, hidden: false },
            t,
            canvasWidth: maxCardRight,
            zoom,
            draggingEnabled: false,
            noAnim: true,
            tourCard: true,
            forcePin: true,
            cornerBadge: tour.index === 0 ? null : `${tour.index}/${childrenOf(task.id).length}`,
            onWheelCycle: (dir) => cycleTour(dir),
            suppressed: editingId === tourItem(task).id,
            children: childrenOf(tourItem(task).id),
            onPin: () => cycleTour(1),
            lag: lagOf(tourItem(task)),
            unmetDepsCount: unmetDepsOf(tourItem(task)),
            onHover: setHoverCard,
            removing: removingIds.includes(tourItem(task).id),
            remotePulse: remotePulseIds.includes(tourItem(task).id),
            unlockedPulse: unlockedPulseIds.includes(tourItem(task).id),
            sessionLabel: sessionLabelOf(tourItem(task).sessionId),
            onJumpSession: handleJumpSession,
            onToggleCheck: handleToggleCheck,
            query: freeText,
            selected: selectedIds.includes(tourItem(task).id),
            onToggleSelect: toggleSelect,
            onDropStatus: dropStatus,
            onOpen: () => { setClosing(false); setEditingId(tourItem(task).id) },
            onContextMenu: (event) => openCtx(event, tourItem(task).id, false),
            onMove: moveNote,
            onDragY: (y) => { pointerY.current = y },
            onDragStart: beginDragScroll,
            onDragEnd: endDragScroll,
          }) : h(NoteCard, {
            key: task.id,
            task: { ...task, x: displayPos[task.id].x, y: displayPos[task.id].y, hidden: !visibleIds.has(task.id) },
            t,
            canvasWidth: maxCardRight,
            zoom,
            draggingEnabled: editingId === null,
            suppressed: editingId === task.id,
            children: childrenOf(task.id),
            onPin: (id) => setTour({ parentId: id, index: 1 }),
            lag: lagOf(task),
            unmetDepsCount: unmetDepsOf(task),
            onHover: setHoverCard,
            onCardHover: setHoverCard,
            getChildren: childrenOf,
            getLag: lagOf,
            removing: removingIds.includes(task.id),
            remotePulse: remotePulseIds.includes(task.id),
            unlockedPulse: unlockedPulseIds.includes(task.id),
            sessionLabel: sessionLabelOf(task.sessionId),
            onJumpSession: handleJumpSession,
            onToggleCheck: handleToggleCheck,
            query: freeText,
            selected: selectedIds.includes(task.id),
            onToggleSelect: toggleSelect,
            onDropStatus: dropStatus,
            onOpen: () => { setClosing(false); setEditingId(task.id) },
            onContextMenu: (event) => openCtx(event, task.id, false),
            onMove: moveNote,
            onDragY: (y) => { pointerY.current = y },
            onDragStart: beginDragScroll,
            onDragEnd: endDragScroll,
          }))),
          ...visiblePileGroups.map((g) => h(NotePile, {
            key: `pile-${g.key}`,
            status: g.status,
            pileKey: g.key,
            groupLabel: g.value || t('noLabel'),
            items: g.items.map((t) => ({ ...t, x: displayPos[t.id].x, y: displayPos[t.id].y })),
            index: pileIndex[g.key] || 0,
            onCycle: (dir) => setPileIndex((prev) => ({ ...prev, [g.key]: ((prev[g.key] || 0) + dir + g.items.length) % g.items.length })),
            t,
            canvasWidth: maxCardRight,
            zoom,
            query: freeText,
            selectedIds,
            onToggleSelect: toggleSelect,
            removingIds,
            remotePulseIds,
            getSessionLabel: sessionLabelOf,
            onJumpSession: handleJumpSession,
            onToggleCheck: handleToggleCheck,
            editingId,
            onOpen: (id) => { setClosing(false); setEditingId(id) },
            onContextMenu: (event, id) => openCtx(event, id, false),
            anchor: g.anchor,
            getChildren: childrenOf,
            getLag: lagOf,
            getUnmetDeps: unmetDepsOf,
            onCardHover: setHoverCard,
            onPinCard: (id) => setTour({ parentId: id, index: 1 }),
            tour,
            onCycleTour: cycleTour,
            onMovePile: pileMove,
            onHover: setHoverPile,
            draggingEnabled: editingId === null,
          })),
          editing ? h(NoteEditor, {
            key: `editor-${editing.id}`,
            task: (() => {
              const p = (editing.parentId && displayPos[editing.parentId])
                ? displayPos[editing.parentId]
                : (tour && (editing.id === tour.parentId || childrenOf(tour.parentId).some((c) => c.id === editing.id)))
                  ? displayPos[tour.parentId]
                  : stackMode
                    ? (pileGroups.find((g) => g.items.some((t) => t.id === editing.id)) || {}).anchor
                    : null
              return p ? { ...editing, x: p.x - 12, y: p.y } : editing
            })(),
            t,
            canvasWidth: maxCardRight,
            zoom,
            store,
            closing,
            query: freeText,
            initialTextMode: pendingTextEdit,
            onConsumeText: () => setPendingTextEdit(null),
            onContextMenu: (event) => openCtx(event, editing.id, true),
            onClose: collapseEditor,
            onOpenChild: (id) => { setClosing(false); setEditingId(id) },
            onExited: finishClose,
            onRemove: removeNote,
            onChanged: (message) => setNotice({ kind: 'ok', text: message }),
            onTouched: () => { draftTouchedRef.current = true },
            currentSessionId,
            sessionsCatalog,
            onToComposer: handleToComposer,
            onRunSession: handleRunSession,
            onRunExecSpace: handleRunExecSpace,
            onJumpSession: handleJumpSession,
            onUnlocked: handleUnlocked,
          }) : null,
          (snapshot.phase === 'ready' && byFilter.length === 0) || (snapshot.phase === 'ready' && tasks.length === 0)
            ? h('div', { className: 'todo-wallhint' },
              h('strong', null, tasks.length === 0 ? t('wallEmpty') : t('noMatch')),
              h('span', null, tasks.length === 0 ? t('wallEmptyHint') : t('noMatchHint')))
            : null,
          snapshot.phase === 'loading' ? h('div', { className: 'todo-wallhint' }, h('strong', null, t('loading'))) : null,
          snapshot.phase === 'error'
            ? h('div', { className: 'todo-wallhint' },
              h('strong', null, snapshot.error === 'AUTH' ? t('authError') : t('errorTitle')),
              h('button', {
                type: 'button',
                className: 'todo-btn ghost outline',
                style: { marginTop: '10px', pointerEvents: 'auto' },
                onClick: () => { void store.refresh() },
              }, t('retry')))
            : null))),
        h('div', { className: 'todo-zoom-pill', role: 'group', 'aria-label': t('zoomReset') },
          h('button', { type: 'button', title: t('zoomOut'), 'aria-label': t('zoomOut'), disabled: zoom <= ZOOM_STEPS[0], onClick: () => stepZoom(-1) },
            h('svg', { width: 11, height: 11, viewBox: '0 0 11 11', fill: 'currentColor', 'aria-hidden': true },
              h('rect', { x: 1, y: 5, width: 9, height: 1 }))),
          h('span', { className: 'todo-zoom-sep', 'aria-hidden': true }),
          h('button', { type: 'button', title: t('zoomReset'), onClick: () => setZoom(1) }, `${Math.round(zoom * 100)}%`),
          h('span', { className: 'todo-zoom-sep', 'aria-hidden': true }),
          h('button', { type: 'button', title: t('zoomIn'), 'aria-label': t('zoomIn'), disabled: zoom >= ZOOM_STEPS[ZOOM_STEPS.length - 1], onClick: () => stepZoom(1) },
            h('svg', { width: 11, height: 11, viewBox: '0 0 11 11', fill: 'currentColor', 'aria-hidden': true },
              h('rect', { x: 5, y: 1, width: 1, height: 9 }),
              h('rect', { x: 1, y: 5, width: 9, height: 1 })))))

      const statusbar = h('div', { className: 'todo-statusbar' },
        h('span', { className: 'todo-status-hint' }, t('wallHint')),
        h('span', { className: 'sep', 'aria-hidden': true }),
        h('span', { className: 'todo-status-hint' }, t('kbdHint')),
        h('span', { className: 'spacer' }),
        h('div', { className: 'todo-status-right' },
          h('span', {
            className: 'todo-live-dot' + (snapshot.live ? ' on' : ''),
            title: snapshot.live ? t('liveOn') : t('liveOff'),
          }, h('i', { 'aria-hidden': true }), t('liveLabel')),
          h('button', {
            type: 'button',
            className: 'todo-btn todo-toggle',
            'data-on': snapshot.config.llmTools === true ? 'true' : 'false',
            title: snapshot.config.llmTools === true ? t('llmBadgeOn') : t('llmBadgeOff'),
            onClick: () => setSettingsOpen(true),
          }, h('span', { className: 'dot' }), t('llmLabel')),
          h('button', {
            type: 'button',
            className: 'todo-sync-pill role-' + (syncStatus.role || 'standalone')
              + (syncStatus.role === 'server'
                ? (syncStatus.listening ? ' ok' : ' bad')
                : syncStatus.role === 'client'
                  ? (syncStatus.connected ? ' ok' : ' bad')
                  : ''),
            title: syncStatus.role === 'server'
              ? (syncStatus.listening ? t('syncStatusListening', { port: syncStatus.port, n: syncStatus.clients || 0 }) : (syncStatus.error || t('syncStatusOffline')))
              : syncStatus.role === 'client'
                ? (syncStatus.connected ? t('syncStatusConnected', { when: syncStatus.lastSyncAt ? formatWhen(syncStatus.lastSyncAt) : '—' }) : (syncStatus.error || t('syncStatusOffline')))
                : t('syncTitle'),
            onClick: () => setSyncOpen(true),
          },
            h('i', { 'aria-hidden': true }),
            syncStatus.role === 'server'
              ? (syncStatus.listening ? `Server (${syncStatus.clients || 0})` : 'Server')
              : syncStatus.role === 'client'
                ? (syncStatus.readOnly ? 'Client · S' : 'Client · M')
                : 'Host')))

      const searchbar = searchOpen ? h('div', { className: 'todo-searchbar' },
        h('div', {
          className: 'todo-search',
          onMouseEnter: () => { if (!query) setSearchTip(true) },
          onMouseLeave: () => setSearchTip(false),
        },
          h(SearchIcon),
          h('input', {
            ref: searchRef,
            value: query,
            placeholder: t('searchHint'),
            'aria-label': t('search'),
            onChange: (event) => { setQuery(event.target.value); setSearchTip(false) },
            onKeyDown: (event) => {
              if (event.key === 'Enter') { event.preventDefault(); locateFirst() }
              else if (event.key === 'Escape') {
                event.preventDefault()
                if (query) setQuery('')
                else setSearchOpen(false)
              }
            },
          }),
          query ? h('button', {
            type: 'button',
            className: 'todo-search-clear',
            'aria-label': t('clearSelect'),
            onClick: () => { setQuery(''); if (searchRef.current) searchRef.current.focus() },
          }, '×') : null,
          h('div', { className: 'todo-search-tip' + (searchTip ? ' show' : ''), role: 'tooltip' }, t('searchTip'))),
        h('button', {
          type: 'button',
          className: 'todo-dialog-close',
          'aria-label': t('close'),
          title: t('close'),
          onClick: () => setSearchOpen(false),
        }, h(CloseIcon))) : null

      return h('div', { ref: rootRef, className: 'todo-root' },
        topbar,
        searchbar,
        selectedIds.length > 0 ? h(BulkBar, {
          t,
          store,
          ids: selectedIds,
          workspaces: snapshot.workspaces || [],
          archivedView: showArchived,
          onClear: () => setSelectedIds([]),
          onDone: (msg, err) => setNotice(err ? { kind: 'error', text: err } : { kind: 'ok', text: msg }),
        }) : null,
        view === 'list' ? h(ListView, {
          t,
          store,
          tasks: byFilter,
          selectedIds,
          onToggleSelect: toggleSelect,
          onToggleAll: toggleAll,
          onOpenEdit: openEditFromList,
          onRemove: removeNote,
          workspaces: snapshot.workspaces || [],
          remoteWorkspaces: snapshot.remoteWorkspaces || [],
          sessionsCatalog,
          onJumpSession: handleJumpSession,
          onRunSession: handleRunSession,
          boardWidth: canvasWidth,
          boardHeight: Math.max(canvasHeight, viewport.height),
          boardSeed: fleckSeed,
        }) : view === 'schedule' ? h(ScheduleView, {
          t,
          store,
          tasks: byFilter,
          allTasks: tasks,
          onOpenEdit: openEditFromList,
          sessionsCatalog,
          onJumpSession: handleJumpSession,
          onRunSession: handleRunSession,
          onRunExecSpace: handleRunExecSpace,
          onNotice: setNotice,
          boardWidth: canvasWidth,
          boardHeight: Math.max(canvasHeight, viewport.height),
          boardSeed: fleckSeed,
        }) : wall,
        (view === 'list' || view === 'schedule') && editing ? h('div', {
          className: 'todo-overlay',
          role: 'presentation',
          onClick: () => collapseEditor(),
        },
          h('div', { className: 'todo-mask', 'aria-hidden': true }),
          h('div', { className: 'todo-editor-modal', onClick: (event) => event.stopPropagation() },
            h(NoteEditor, {
              key: `modal-editor-${editing.id}`,
              task: (() => {
              const p = (editing.parentId && displayPos[editing.parentId])
                ? displayPos[editing.parentId]
                : (tour && (editing.id === tour.parentId || childrenOf(tour.parentId).some((c) => c.id === editing.id)))
                  ? displayPos[tour.parentId]
                  : stackMode
                    ? (pileGroups.find((g) => g.items.some((t) => t.id === editing.id)) || {}).anchor
                    : null
              return p ? { ...editing, x: p.x - 12, y: p.y } : editing
            })(),
              t,
              canvasWidth,
              store,
              closing,
              modal: true,
              query: freeText,
              initialTextMode: pendingTextEdit,
              onConsumeText: () => setPendingTextEdit(null),
              onContextMenu: (event) => openCtx(event, editing.id, true),
              onClose: collapseEditor,
            onOpenChild: (id) => { setClosing(false); setEditingId(id) },
              onExited: finishClose,
              onRemove: removeNote,
              onChanged: (message) => setNotice({ kind: 'ok', text: message }),
            onTouched: () => { draftTouchedRef.current = true },
              currentSessionId,
              sessionsCatalog,
              onToComposer: handleToComposer,
              onRunSession: handleRunSession,
              onRunExecSpace: handleRunExecSpace,
              onJumpSession: handleJumpSession,
            }))) : null,
        statusbar,
        settingsOpen ? h(SettingsDialog, { t, store, onClose: () => setSettingsOpen(false) }) : null,
        syncOpen ? h(SyncDialog, { t, store, onClose: () => setSyncOpen(false) }) : null,
        labelsOpen ? h(LabelSettingsDialog, { t, store, onClose: () => setLabelsOpen(false) }) : null,
        trashOpen ? h(TrashDialog, { t, store, onClose: () => setTrashOpen(false) }) : null,
        ctxMenu ? h(ContextMenu, {
          menu: ctxMenu,
          task: tasks.find((item) => item.id === ctxMenu.taskId) || null,
          tasks,
          t,
          store,
          workspaces: snapshot.workspaces || [],
          currentSessionId,
          sessionsCatalog,
          onToComposer: handleToComposer,
          onRunSession: handleRunSession,
          onRunLinkedSession: handleRunLinkedSession,
          onRunNewSession: handleRunNewSession,
          onRunExecSpace: handleRunExecSpace,
          onJumpSession: handleJumpSession,
          onFilterSession: (sessionId) => { setOnlyCurrentSession(false); setQuery(`session:${sessionId}`) },
          onClose: () => setCtxMenu(null),
          onOpen: () => { const id = ctxMenu.taskId; setCtxMenu(null); setClosing(false); setEditingId(id) },
          onOpenTask: (id) => { setClosing(false); setEditingId(id) },
          onEditText: ctxEditText,
          onCollapse: () => { setCtxMenu(null); collapseEditor() },
          onDelete: (id) => { setCtxMenu(null); removeNote(id) },
          onNotice: setNotice,
        }) : null,
        blankMenu ? h('div', {
          className: 'todo-ctx-overlay',
          onClick: () => setBlankMenu(null),
          onContextMenu: (event) => { event.preventDefault(); setBlankMenu(null) },
        },
          h('div', {
            className: 'todo-ctx',
            role: 'menu',
            style: { left: `${Math.min(blankMenu.x, Math.max(8, window.innerWidth - 200))}px`, top: `${Math.min(blankMenu.y, Math.max(8, window.innerHeight - 150))}px` },
            onClick: (event) => event.stopPropagation(),
          },
            h('button', { type: 'button', className: 'todo-ctx-item', role: 'menuitem', onClick: () => { const c = blankMenu.coord; setBlankMenu(null); void createNote(c) } }, t('blankNew')),
            h('button', { type: 'button', className: 'todo-ctx-item', role: 'menuitem', onClick: () => { const c = blankMenu.coord; setBlankMenu(null); void pasteCreate(c) } }, t('blankPaste')),
            h('div', { className: 'todo-ctx-sep', 'aria-hidden': true }),
            h('button', { type: 'button', className: 'todo-ctx-item', role: 'menuitem', onClick: () => { setBlankMenu(null); void arrange('none') } }, t('arrangeGrid')),
            h('button', { type: 'button', className: 'todo-ctx-item', role: 'menuitem', onClick: () => { setBlankMenu(null); void arrange('status') } }, t('arrangeByStatus')),
            h('button', { type: 'button', className: 'todo-ctx-item', role: 'menuitem', onClick: () => { setBlankMenu(null); void arrange('workspace') } }, t('arrangeByWorkspace')))) : null,
        moreMenu ? h('div', {
          className: 'todo-ctx-overlay',
          onClick: () => setMoreMenu(null),
          onContextMenu: (event) => { event.preventDefault(); setMoreMenu(null) },
        },
          h('div', {
            className: 'todo-ctx',
            role: 'menu',
            style: { left: `${Math.max(8, moreMenu.x - 200)}px`, top: `${moreMenu.y}px`, minWidth: '196px' },
            onClick: (event) => event.stopPropagation(),
          },
            h('button', { type: 'button', className: 'todo-ctx-item', role: 'menuitemradio', 'aria-checked': view === 'wall' ? 'true' : 'false', onClick: () => { setMoreMenu(null); setView('wall') } },
              h('span', { className: 'todo-ctx-check', 'aria-hidden': true }, view === 'wall' ? '✓' : ''),
              t('menuViewWall')),
            h('button', { type: 'button', className: 'todo-ctx-item', role: 'menuitemradio', 'aria-checked': view === 'list' ? 'true' : 'false', onClick: () => { setMoreMenu(null); setView('list') } },
              h('span', { className: 'todo-ctx-check', 'aria-hidden': true }, view === 'list' ? '✓' : ''),
              t('menuViewList')),
            h('button', { type: 'button', className: 'todo-ctx-item', role: 'menuitemradio', 'aria-checked': view === 'schedule' ? 'true' : 'false', onClick: () => { setMoreMenu(null); setView('schedule') } },
              h('span', { className: 'todo-ctx-check', 'aria-hidden': true }, view === 'schedule' ? '✓' : ''),
              t('menuViewSchedule')),
            h('div', { className: 'todo-ctx-sep', 'aria-hidden': true }),
            h('button', { type: 'button', className: 'todo-ctx-item', role: 'menuitemradio', 'aria-checked': !stackMode ? 'true' : 'false', onClick: () => { setMoreMenu(null); setView('wall'); setStackMode(false) } },
              h('span', { className: 'todo-ctx-check', 'aria-hidden': true }, !stackMode ? '✓' : ''),
              t('menuLayoutScatter')),
            h('button', { type: 'button', className: 'todo-ctx-item', role: 'menuitemradio', 'aria-checked': (stackMode && groupMode === 'key') ? 'true' : 'false', onClick: () => { setMoreMenu(null); setView('wall'); setStackMode(true); setGroupMode('key') } },
              h('span', { className: 'todo-ctx-check', 'aria-hidden': true }, (stackMode && groupMode === 'key') ? '✓' : ''),
              t('menuLayoutKey')),
            h('button', { type: 'button', className: 'todo-ctx-item', role: 'menuitemradio', 'aria-checked': (stackMode && groupMode === 'kv') ? 'true' : 'false', onClick: () => { setMoreMenu(null); setView('wall'); setStackMode(true); setGroupMode('kv') } },
              h('span', { className: 'todo-ctx-check', 'aria-hidden': true }, (stackMode && groupMode === 'kv') ? '✓' : ''),
              t('menuLayoutKv')),
            h('div', { className: 'todo-ctx-sep', 'aria-hidden': true }),
            h('button', { type: 'button', className: 'todo-ctx-item', role: 'menuitem', onClick: () => { setMoreMenu(null); void arrange('none') } },
              t('arrangeGrid'), h('span', { className: 'arrow' }, 'R')),
            h('button', { type: 'button', className: 'todo-ctx-item', role: 'menuitem', onClick: () => { setMoreMenu(null); void arrange('status') } },
              t('arrangeByStatus')),
            h('button', { type: 'button', className: 'todo-ctx-item', role: 'menuitem', onClick: () => { setMoreMenu(null); void arrange('workspace') } },
              t('arrangeByWorkspace')),
            h('button', { type: 'button', className: 'todo-ctx-item', role: 'menuitem', onClick: () => { setMoreMenu(null); setLabelsOpen(true) } }, t('labelSettings')),
            h('button', { type: 'button', className: 'todo-ctx-item', role: 'menuitem', onClick: () => { setMoreMenu(null); setTrashOpen(true) } },
              t('trash'), snapshot.trashCount ? h('span', { className: 'n' }, String(snapshot.trashCount)) : null),
            h('button', { type: 'button', className: 'todo-ctx-item', role: 'menuitem', onClick: () => { setMoreMenu(null); setSettingsOpen(true) } }, t('settings')))) : null)
    }
