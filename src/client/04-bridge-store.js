    // ---------------------------------------------------------------- DSH 会话桥接（可选服务，向下兼容 0.2.x）

    const DSH_BRIDGE = {
      ctx: null,
      sessions: null,
      workspaces: null,
      conversation: null,
      uiWorkspace: null,
      uiSession: null,
      layout: null,
    }

    function getBridgeService(name) {
      if (DSH_BRIDGE[name]) return DSH_BRIDGE[name]
      try {
        const ctx = DSH_BRIDGE.ctx
        return ctx && typeof ctx.get === 'function' ? (ctx.get(name) || null) : null
      } catch {
        return null
      }
    }

    function readSessionCatalog() {
      const sessions = getBridgeService('sessions')
      const workspacesSvc = getBridgeService('workspaces')
      const uiSession = getBridgeService('uiSession')
      const listState = sessions && sessions.list && typeof sessions.list.getSnapshot === 'function'
        ? sessions.list.getSnapshot()
        : null
      const ids = Array.isArray(listState && listState.ids) ? listState.ids : []
      const byId = (listState && listState.byId && typeof listState.byId === 'object') ? listState.byId : {}
      const items = ids
        .map((id) => byId[id])
        .filter((row) => row && typeof row.id === 'string')
        .map((row) => ({
          id: row.id,
          title: row.title || '',
          displayTitle: row.displayTitle || row.title || row.id,
          cwd: typeof row.cwd === 'string' ? row.cwd : '',
          updatedAt: row.updatedAt || 0,
          running: row.running === true,
        }))
      let mainSessionId = null
      try {
        const cur = uiSession && uiSession.adapter && uiSession.adapter.current
          && typeof uiSession.adapter.current.getSnapshot === 'function'
          ? uiSession.adapter.current.getSnapshot()
          : null
        if (cur && typeof cur.key === 'string' && cur.key) mainSessionId = cur.key
      } catch { /* ignore */ }
      if (!mainSessionId) {
        const mainRow = Object.values(byId).find((row) => row && row.retainedBy && row.retainedBy.mainView > 0)
        if (mainRow && typeof mainRow.id === 'string') mainSessionId = mainRow.id
      }
      let workspaceItems = []
      try {
        const wsSnap = workspacesSvc && workspacesSvc.list && typeof workspacesSvc.list.getSnapshot === 'function'
          ? workspacesSvc.list.getSnapshot()
          : null
        if (wsSnap && Array.isArray(wsSnap.items)) workspaceItems = wsSnap.items
      } catch { /* ignore */ }
      return { items, byId, mainSessionId, workspaceItems }
    }

    function resolveCurrentWorkspaceId(sessionId, catalog, wallWorkspaces) {
      if (!sessionId) return null
      const wsItems = (catalog && Array.isArray(catalog.workspaceItems)) ? catalog.workspaceItems : []
      for (const ws of wsItems) {
        if (ws && Array.isArray(ws.sessionIds) && ws.sessionIds.includes(sessionId)) {
          return ws.workspaceId || ws.id || null
        }
      }
      const row = catalog && catalog.byId ? catalog.byId[sessionId] : null
      const cwd = row && typeof row.cwd === 'string' ? row.cwd : ''
      if (!cwd || !Array.isArray(wallWorkspaces) || wallWorkspaces.length === 0) return null
      const norm = (value) => String(value).replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
      const target = norm(cwd)
      let best = null
      for (const option of wallWorkspaces) {
        if (!option || !option.path) continue
        const base = norm(option.path)
        if (target === base || target.startsWith(`${base}/`)) {
          if (!best || base.length > norm(best.path).length) best = option
        }
      }
      return best ? best.id : null
    }

    function useSessionCatalog() {
      const [catalog, setCatalog] = React.useState(() => readSessionCatalog())
      React.useEffect(() => {
        const unsubs = []
        const update = () => setCatalog(readSessionCatalog())
        try {
          const sessions = getBridgeService('sessions')
          if (sessions && sessions.list && typeof sessions.list.subscribe === 'function') {
            unsubs.push(sessions.list.subscribe(update))
          }
        } catch { /* ignore */ }
        try {
          const workspacesSvc = getBridgeService('workspaces')
          if (workspacesSvc && workspacesSvc.list && typeof workspacesSvc.list.subscribe === 'function') {
            unsubs.push(workspacesSvc.list.subscribe(update))
          }
        } catch { /* ignore */ }
        try {
          const uiSession = getBridgeService('uiSession')
          if (uiSession && uiSession.adapter && uiSession.adapter.current && typeof uiSession.adapter.current.subscribe === 'function') {
            unsubs.push(uiSession.adapter.current.subscribe(update))
          }
        } catch { /* ignore */ }
        update()
        return () => {
          for (const off of unsubs) {
            try { if (typeof off === 'function') off() } catch { /* ignore */ }
          }
        }
      }, [])
      return catalog
    }

    function shortSessionId(id) {
      const s = String(id || '')
      return s.length > 16 ? `${s.slice(0, 12)}…` : s
    }

    function resolveSessionLabel(sessionId, catalog) {
      if (!sessionId) return ''
      const row = catalog && catalog.byId ? catalog.byId[sessionId] : null
      if (row && (row.displayTitle || row.title)) return row.displayTitle || row.title
      return shortSessionId(sessionId)
    }

    /** 解析工作区：优先按本机 ID 精确匹配；跨机同步时按远端同名自动映射到本机工作区，未命中则显示「远端名 (服务端)」。 */
    function resolveWorkspaceInfo(workspaceId, workspaces = [], remoteWorkspaces = [], t) {
      if (!workspaceId) return null
      const localList = Array.isArray(workspaces) ? workspaces : []
      const exact = localList.find((w) => w && w.id === workspaceId)
      if (exact) {
        return { kind: 'local', localId: exact.id, title: exact.title || exact.path || exact.id, workspace: exact }
      }
      const remList = Array.isArray(remoteWorkspaces) ? remoteWorkspaces : []
      const rem = remList.find((w) => w && w.id === workspaceId)
      if (rem && rem.title) {
        const norm = String(rem.title).trim().toLowerCase()
        const sameName = localList.find((w) => w && String(w.title || '').trim().toLowerCase() === norm)
        if (sameName) {
          return {
            kind: 'matched',
            localId: sameName.id,
            title: sameName.title || sameName.path || sameName.id,
            workspace: sameName,
            remoteTitle: rem.title,
          }
        }
        const tag = typeof t === 'function' ? t('syncRemoteTag') : 'server'
        return { kind: 'remote', localId: null, title: `${rem.title} (${tag})`, workspace: null, remoteTitle: rem.title }
      }
      return {
        kind: 'removed',
        localId: null,
        title: typeof t === 'function' ? t('removedWorkspace') : 'Workspace removed',
        workspace: null,
      }
    }

    function formatTaskPrompt(task, { kids = [], workspaces = [], remoteWorkspaces = [], t, forExecute = false }) {
      const lines = []
      if (forExecute) {
        if (task.recurrence) {
          const space = task.recurrence.execSpace === 'new_session' ? t('recurExecNew') : t('recurExecCurrent')
          lines.push(t('recurPromptHead', { cron: task.recurrence.cron, space }))
        } else {
          lines.push(t('handoffPromptHead'))
        }
      }
      const statusLabel = t('status' + task.status.charAt(0).toUpperCase() + task.status.slice(1))
      lines.push(task.recurrence
        ? `[RECURRING] [${task.id}] ${task.title || t('titlePlaceholder')}`
        : `[${task.id}] ${task.title || t('titlePlaceholder')} (${statusLabel})`)
      const meta = []
      if (task.workspaceId) {
        const wsInfo = resolveWorkspaceInfo(task.workspaceId, workspaces, remoteWorkspaces, t)
        meta.push(`${t('handoffWorkspaceLabel')}: ${wsInfo ? wsInfo.title : task.workspaceId}`)
      }
      const when = timeText(task, t)
      if (when) meta.push(`${t('handoffTimeLabel')}: ${when}`)
      const labelEntries = Object.entries(task.labels || {})
      if (labelEntries.length > 0) {
        meta.push(`${t('handoffLabelsLabel')}: ${labelEntries.map(([k, v]) => (v ? `${k}=${v}` : k)).join(', ')}`)
      }
      if (Array.isArray(task.blockedBy) && task.blockedBy.length > 0) {
        meta.push(`${t('depsField')}: ${task.blockedBy.join(', ')}`)
      }
      if (task.recurrence) {
        meta.push(formatRecurrenceBadge(task.recurrence, t))
      }
      if (meta.length > 0) lines.push(meta.join(' · '))
      if (task.note && task.note.trim()) {
        lines.push('')
        lines.push(task.note.trim())
      }
      if (kids.length > 0) {
        lines.push('')
        lines.push(`${t('handoffSubtasksLabel')}:`)
        for (const c of kids) {
          const mark = c.status === 'done' ? '[x]' : c.status === 'cancelled' ? '[-]' : '[ ]'
          lines.push(`- ${mark} [${c.id}] ${c.title}`)
        }
      }
      if (Array.isArray(task.attachments) && task.attachments.length > 0) {
        lines.push('')
        lines.push(`${t('handoffAttachmentsLabel')}:`)
        for (const att of task.attachments) {
          lines.push(`- ${att.name && att.name !== att.path ? `${att.name}: ` : ''}${att.path}`)
        }
      }
      return lines.join('\n')
    }

    function openSessionById(sessionId) {
      if (!sessionId) return { ok: false, reason: 'NO_SESSION' }
      try {
        const uiWorkspace = getBridgeService('uiWorkspace')
        if (uiWorkspace && typeof uiWorkspace.openSession === 'function') {
          uiWorkspace.openSession(sessionId)
          return { ok: true }
        }
      } catch (error) {
        console.warn('[todo-wall] uiWorkspace.openSession failed', error)
      }
      try {
        if (navigator && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          void navigator.clipboard.writeText(sessionId)
        }
      } catch { /* ignore */ }
      return { ok: false, reason: 'UNAVAILABLE' }
    }

    async function insertPromptToComposer(prompt, sessionId) {
      const sessions = getBridgeService('sessions')
      const conversation = getBridgeService('conversation')
      const layout = getBridgeService('layout')
      const targetSid = sessionId || readSessionCatalog().mainSessionId
      if (targetSid && sessions && conversation && conversation.input && typeof conversation.input.for === 'function') {
        try {
          const actx = typeof sessions.scope === 'function' ? sessions.scope(targetSid) : null
          if (actx) {
            const input = conversation.input.for(actx)
            if (input && typeof input.setDraft === 'function') {
              const snap = input.state && typeof input.state.getSnapshot === 'function' ? input.state.getSnapshot() : null
              const existing = (snap && typeof snap.draft === 'string') ? snap.draft : ''
              const next = existing.trim() ? `${existing.trimEnd()}\n\n${prompt}` : prompt
              input.setDraft(next)
              if (typeof input.focus === 'function') input.focus()
              try {
                if (layout && layout.panelInfo && typeof layout.panelInfo.getSnapshot === 'function'
                  && layout.panelInfo.getSnapshot()?.activePanelId !== null
                  && typeof layout.selectPanel === 'function') {
                  layout.selectPanel(null)
                }
              } catch { /* ignore */ }
              return { ok: true, mode: 'composer', sessionId: targetSid }
            }
          }
        } catch (error) {
          console.warn('[todo-wall] conversation.input.setDraft failed, falling back to clipboard', error)
        }
      }
      try {
        if (navigator && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(prompt)
          return { ok: true, mode: 'clipboard', sessionId: targetSid || null }
        }
      } catch { /* ignore */ }
      return { ok: false, reason: targetSid ? 'UNAVAILABLE' : 'NO_SESSION' }
    }

    async function sendPromptToSession(prompt, sessionId) {
      const sessions = getBridgeService('sessions')
      const layout = getBridgeService('layout')
      const targetSid = sessionId || readSessionCatalog().mainSessionId
      if (!targetSid) return { ok: false, reason: 'NO_SESSION' }
      const revealConversation = () => {
        try {
          if (layout && layout.panelInfo && typeof layout.panelInfo.getSnapshot === 'function'
            && layout.panelInfo.getSnapshot()?.activePanelId !== null
            && typeof layout.selectPanel === 'function') {
            layout.selectPanel(null)
          }
        } catch { /* ignore */ }
      }
      if (sessions && typeof sessions.scope === 'function') {
        try {
          const scoped = sessions.scope(targetSid)
          const scopedConv = scoped && (typeof scoped.get === 'function' ? scoped.get('conversation') : scoped.conversation)
          if (scopedConv && typeof scopedConv.send === 'function') {
            await scopedConv.send(prompt)
            revealConversation()
            return { ok: true, mode: 'sent', sessionId: targetSid }
          }
        } catch (error) {
          console.warn('[todo-wall] scoped conversation.send failed', error)
        }
      }
      if (sessions && typeof sessions.binding === 'function') {
        try {
          const binding = sessions.binding(targetSid)
          if (binding && binding.session && typeof binding.session.prompt === 'function') {
            const res = await binding.session.prompt([{ type: 'text', text: prompt }], 'queue')
            if (!res || res.ok !== false) {
              revealConversation()
              return { ok: true, mode: 'sent', sessionId: targetSid }
            }
          }
        } catch (error) {
          console.warn('[todo-wall] session.prompt failed', error)
        }
      }
      if (sessions && typeof sessions.using === 'function') {
        try {
          let sent = false
          await sessions.using(targetSid, { source: 'controllerOperation' }, async (ref) => {
            const sessionFace = ref && ref.binding && ref.binding.session
            if (!sessionFace || typeof sessionFace.prompt !== 'function') return
            const res = await sessionFace.prompt([{ type: 'text', text: prompt }], 'queue')
            if (!res || res.ok !== false) sent = true
          })
          if (sent) {
            revealConversation()
            return { ok: true, mode: 'sent', sessionId: targetSid }
          }
        } catch (error) {
          console.warn('[todo-wall] sessions.using prompt failed', error)
        }
      }
      return insertPromptToComposer(prompt, targetSid)
    }

    async function sendPromptToNewSession(prompt, workspaceId) {
      const sessions = getBridgeService('sessions')
      const uiWorkspace = getBridgeService('uiWorkspace')
      let newSid = null
      if (sessions && typeof sessions.create === 'function') {
        try {
          newSid = await sessions.create(workspaceId ? { workspaceId } : {})
        } catch (error) {
          console.warn('[todo-wall] sessions.create failed', error)
        }
      }
      if (!newSid && uiWorkspace && typeof uiWorkspace.connectWorkspace === 'function' && workspaceId) {
        try {
          newSid = await uiWorkspace.connectWorkspace(workspaceId)
        } catch (error) {
          console.warn('[todo-wall] uiWorkspace.connectWorkspace failed', error)
        }
      }
      if (!newSid) return { ok: false, reason: 'NEW_SESSION_UNAVAILABLE' }
      try {
        if (uiWorkspace && typeof uiWorkspace.openSession === 'function') uiWorkspace.openSession(newSid)
      } catch { /* ignore */ }
      const sent = await sendPromptToSession(prompt, newSid)
      return { ...sent, sessionId: newSid }
    }

    // ---------------------------------------------------------------- 数据源

    function createWallStore() {
      let snapshot = {
        phase: 'loading',
        rev: 0,
        live: false,
        lastRemoteEvent: null,
        tasks: [],
        config: { llmTools: false },
        syncStatus: { role: 'standalone', listening: false, connected: false, clients: 0, localUrls: [], lastSyncAt: null, error: null, localTaskCount: 0 },
        workspaces: [],
        remoteWorkspaces: [],
        storage: null,
        pending: 0,
        trashCount: 0,
        error: null,
      }
      const listeners = new Set()
      let timer = null
      let eventSource = null
      let visHandler = null
      let inflight = false
      let queued = false
      let stopped = false
      let requestSeq = 0
      let appliedSeq = 0

      function emit(patch) {
        snapshot = { ...snapshot, ...patch }
        for (const listener of listeners) {
          try { listener() } catch (error) { console.warn('[dsh-todo] subscriber failed', error) }
        }
      }

      async function readJson(response) {
        try { return await response.json() } catch { return null }
      }

      function nextDelay() {
        if (snapshot.phase === 'ready') return snapshot.live ? SSE_POLL_MS : POLL_MS
        if (snapshot.phase === 'error') return ERROR_POLL_MS
        return LOADING_POLL_MS
      }

      async function refresh() {
        if (inflight) {
          queued = true
          return
        }
        inflight = true
        const mine = ++requestSeq
        try {
          const response = await fetch(`${API}/state`, { credentials: 'same-origin', cache: 'no-store' })
          if (mine < appliedSeq) return
          if (response.status === 401 || response.status === 403) {
            appliedSeq = mine
            emit({ phase: 'error', error: 'AUTH' })
            return
          }
          const payload = await readJson(response)
          if (mine < appliedSeq) return
          if (!payload || payload.ok !== true || !payload.data) {
            appliedSeq = mine
            emit({ phase: 'error', error: 'REQUEST' })
            return
          }
          const data = payload.data
          appliedSeq = mine
          emit({
            phase: 'ready',
            rev: typeof data.rev === 'number' ? data.rev : snapshot.rev,
            tasks: Array.isArray(data.tasks) ? data.tasks : [],
            config: data.config && typeof data.config === 'object' ? data.config : { llmTools: false },
            syncStatus: data.syncStatus && typeof data.syncStatus === 'object' ? data.syncStatus : snapshot.syncStatus,
            workspaces: Array.isArray(data.workspaces) ? data.workspaces : [],
            remoteWorkspaces: Array.isArray(data.remoteWorkspaces) ? data.remoteWorkspaces : [],
            storage: data.storage || null,
            pending: typeof data.pending === 'number' ? data.pending : 0,
            trashCount: typeof data.trashCount === 'number' ? data.trashCount : 0,
            error: null,
          })
        } catch {
          if (mine >= appliedSeq) {
            appliedSeq = mine
            emit({ phase: 'error', error: 'REQUEST' })
          }
        } finally {
          inflight = false
          if (queued) {
            queued = false
            void refresh()
          }
        }
      }

      async function post(path, body) {
        let response
        try {
          response = await fetch(`${API}${path}`, {
            method: 'POST',
            credentials: 'same-origin',
            cache: 'no-store',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(body || {}),
          })
        } catch {
          return { ok: false, error: 'REQUEST' }
        }
        if (response.status === 401 || response.status === 403) return { ok: false, error: 'AUTH', code: 'AUTH' }
        const payload = await readJson(response)
        if (!payload || payload.ok !== true) {
          return {
            ok: false,
            error: (payload && typeof payload.error === 'string' && payload.error) || 'REQUEST',
            code: payload && typeof payload.code === 'string' ? payload.code : undefined,
            ...(payload && payload.serverTask ? { serverTask: payload.serverTask } : {}),
          }
        }
        return { ok: true, data: payload.data }
      }

      async function get(path) {
        let response
        try {
          response = await fetch(`${API}${path}`, { credentials: 'same-origin', cache: 'no-store' })
        } catch {
          return { ok: false, error: 'REQUEST' }
        }
        if (response.status === 401 || response.status === 403) return { ok: false, error: 'AUTH', code: 'AUTH' }
        const payload = await readJson(response)
        if (!payload || payload.ok !== true) {
          return {
            ok: false,
            error: (payload && typeof payload.error === 'string' && payload.error) || 'REQUEST',
            code: payload && typeof payload.code === 'string' ? payload.code : undefined,
            ...(payload && payload.serverTask ? { serverTask: payload.serverTask } : {}),
          }
        }
        return { ok: true, data: payload.data }
      }

      function schedule() {
        if (stopped) return
        if (timer !== null) clearTimeout(timer)
        timer = setTimeout(async () => {
          timer = null
          if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
            schedule()
            return
          }
          await refresh()
          schedule()
        }, nextDelay())
      }

      function closeEvents() {
        if (eventSource) {
          try { eventSource.close() } catch { /* ignore */ }
          eventSource = null
        }
        if (snapshot.live) emit({ live: false })
      }

      function connectEvents() {
        if (stopped || eventSource || typeof EventSource !== 'function') return
        try {
          const es = new EventSource(`${API}/events`, { withCredentials: true })
          eventSource = es
          es.addEventListener('ready', (ev) => {
            if (eventSource !== es) return
            emit({ live: true })
            schedule()
            try {
              const info = JSON.parse(ev.data || '{}')
              if (typeof info.rev === 'number' && info.rev !== snapshot.rev) void refresh()
            } catch { /* ignore */ }
          })
          es.addEventListener('change', (ev) => {
            if (eventSource !== es) return
            let detail = null
            try { detail = JSON.parse(ev.data || '{}') } catch { detail = null }
            if (detail && (detail.source === 'agent' || detail.source === 'external')) {
              emit({ lastRemoteEvent: detail })
            }
            void refresh()
          })
          es.onopen = () => {
            if (eventSource !== es) return
            if (!snapshot.live) {
              emit({ live: true })
              schedule()
            }
          }
          es.onerror = () => {
            if (eventSource !== es) return
            if (snapshot.live) {
              emit({ live: false })
              schedule()
            }
          }
        } catch {
          eventSource = null
        }
      }

      function subscribe(listener) {
        listeners.add(listener)
        if (listeners.size === 1) {
          stopped = false
          connectEvents()
          if (typeof document !== 'undefined' && !visHandler) {
            visHandler = () => {
              if (document.visibilityState === 'visible') {
                if (!eventSource) connectEvents()
                void refresh()
              }
            }
            document.addEventListener('visibilitychange', visHandler)
          }
          void refresh().then(schedule, schedule)
        }
        return () => {
          listeners.delete(listener)
          if (listeners.size === 0) {
            stopped = true
            closeEvents()
            if (typeof document !== 'undefined' && visHandler) {
              document.removeEventListener('visibilitychange', visHandler)
              visHandler = null
            }
            if (timer !== null) {
              clearTimeout(timer)
              timer = null
            }
          }
        }
      }

      function replaceTask(task) {
        emit({
          tasks: snapshot.tasks.map((item) => (item.id === task.id ? task : item)),
          error: null,
        })
      }

      return {
        getSnapshot() { return snapshot },
        subscribe,
        refresh,
        async create(body) {
          const result = await post('/tasks', body)
          if (result.ok) {
            emit({ tasks: [...snapshot.tasks, result.data.task], phase: 'ready', error: null })
            void refresh()
          }
          return result
        },
        async update(id, patch, opts = {}) {
          const body = { id, patch }
          if (opts && typeof opts.baseUpdatedAt === 'string' && opts.baseUpdatedAt) body.baseUpdatedAt = opts.baseUpdatedAt
          if (opts && opts.force === true) body.force = true
          const result = await post('/tasks/update', body)
          if (result.ok) {
            replaceTask(result.data.task)
            void refresh()
          }
          return result
        },
        async arrangeGrid(opts = {}) {
          const result = await post('/tasks/arrange-grid', opts)
          if (result.ok) void refresh()
          return result
        },
        async pasteImage(payload) {
          return post('/attachments/paste-image', payload)
        },
        async arrange(positions) {
          const result = await post('/tasks/arrange', { positions })
          if (result.ok) {
            const next = new Map(positions.map((entry) => [entry.id, entry]))
            emit({
              tasks: snapshot.tasks.map((task) => {
                const entry = next.get(task.id)
                return entry ? { ...task, x: entry.x, y: entry.y } : task
              }),
              error: null,
            })
            void refresh()
          }
          return result
        },
        async remove(id) {
          const result = await post('/tasks/delete', { id })
          if (result.ok) {
            emit({
              tasks: snapshot.tasks.filter((task) => task.id !== id)
                .map((task) => (task.parentId === id ? { ...task, parentId: null } : task)),
              error: null,
            })
            void refresh()
          }
          return result
        },
        async setConfig(patch) {
          const result = await post('/config', patch)
          if (result.ok) {
            emit({
              config: { ...snapshot.config, ...result.data },
              ...(result.data && result.data.syncStatus ? { syncStatus: result.data.syncStatus } : {}),
              error: null,
            })
            if (patch && patch.sync) void refresh()
          }
          return result
        },
        async syncTest(payload) {
          return post('/sync/test', payload)
        },
        async syncPull() {
          const result = await post('/sync/pull', {})
          if (result.ok) {
            if (result.data && result.data.syncStatus) emit({ syncStatus: result.data.syncStatus })
            void refresh()
          }
          return result
        },
        async syncUploadLocal() {
          const result = await post('/sync/upload-local', {})
          if (result.ok) void refresh()
          return result
        },
        async syncRegenToken() {
          const result = await post('/sync/regen-token', {})
          if (result.ok) void refresh()
          return result
        },
        async open(path) {
          return post('/open', { path })
        },
        async pickFile(body) {
          return post('/pick-file', body || {})
        },
        async restore(id) {
          const result = await post('/tasks/restore', { id })
          if (result.ok) void refresh()
          return result
        },
        async emptyTrash() {
          const result = await post('/trash/empty', {})
          if (result.ok) void refresh()
          return result
        },
        async trash() {
          return get('/trash')
        },
        async exportWall() {
          return get('/export')
        },
        async importWall(payload) {
          const result = await post('/import', payload)
          if (result.ok) void refresh()
          return result
        },
        async bulk(ids, patch) {
          const result = await post('/tasks/bulk', { ids, patch })
          if (result.ok) void refresh()
          return result
        },
        async archive(ids) {
          const result = await post('/tasks/archive', { ids })
          if (result.ok) void refresh()
          return result
        },
        async unarchive(ids) {
          const result = await post('/tasks/unarchive', { ids })
          if (result.ok) void refresh()
          return result
        },
        async duplicate(id) {
          const result = await post('/tasks/duplicate', { id })
          if (result.ok) void refresh()
          return result
        },
        async postpone(id, days) {
          const result = await post('/tasks/postpone', { id, days })
          if (result.ok) void refresh()
          return result
        },
        async triggerRecurrence(id, manual = false, extra = {}) {
          const result = await post('/tasks/recur-run', { id, manual, ...(extra || {}) })
          if (result.ok) void refresh()
          return result
        },
        async recordRecurrenceRun(id, info = {}) {
          const result = await post('/tasks/recur-run', { id, recordRun: true, ...(info || {}) })
          if (result.ok) void refresh()
          return result
        },
        async serveFile(path) {
          return get(`/file?path=${encodeURIComponent(path)}`)
        },
      }
    }

    // 面板、侧栏计数与设置行共用一份快照：只开一个轮询。
    const WALL_STORE = createWallStore()

    // 正在执行的循环任务跟踪器：从任务开始派发持续跟踪到目标 session 执行结束（row.running: true -> false），
    // 供顶栏悬浮提示实时展示“正在执行循环任务，对应session”并支持点击直达对应会话。
    const ACTIVE_RECUR_STORE = (() => {
      let runs = []
      const listeners = new Set()
      let pollTimer = null
      let unsubSessions = null

      function notify() {
        for (const fn of listeners) {
          try { fn() } catch { /* ignore */ }
        }
      }

      function stopWatch() {
        if (pollTimer) { clearInterval(pollTimer); pollTimer = null }
        if (unsubSessions) { try { unsubSessions() } catch { /* ignore */ } unsubSessions = null }
      }

      function reconcile() {
        if (runs.length === 0) { stopWatch(); return }
        const catalog = readSessionCatalog()
        const now = Date.now()
        let changed = false
        const next = []
        for (const run of runs) {
          const row = catalog.byId ? catalog.byId[run.sessionId] : null
          const isRunning = Boolean(row && row.running === true)
          if (isRunning) {
            if (!run.seenRunning) { run.seenRunning = true; changed = true }
            if (now - run.startedAt < 30 * 60 * 1000) next.push(run)
            else changed = true
          } else if (run.seenRunning) {
            // 曾观察到 session 进入运行态，现已结束 → 移除提示
            changed = true
          } else if (now - run.startedAt < 12000) {
            // 等待 DSH sessions.list 同步 running=true 的宽容窗口（12s）
            next.push(run)
          } else {
            changed = true
          }
        }
        if (changed) {
          runs = next
          if (runs.length === 0) stopWatch()
          notify()
        }
      }

      function ensureWatch() {
        if (typeof window === 'undefined') return
        if (!pollTimer) pollTimer = setInterval(reconcile, 1500)
        if (!unsubSessions) {
          try {
            const sessions = getBridgeService('sessions')
            if (sessions && sessions.list && typeof sessions.list.subscribe === 'function') {
              unsubSessions = sessions.list.subscribe(reconcile)
            }
          } catch { /* ignore */ }
        }
      }

      return {
        getSnapshot: () => runs,
        subscribe(fn) {
          listeners.add(fn)
          return () => listeners.delete(fn)
        },
        start({ taskId, taskTitle, sessionId }) {
          if (!sessionId) return
          const catalog = readSessionCatalog()
          const row = catalog.byId ? catalog.byId[sessionId] : null
          const entry = {
            key: `${taskId}:${sessionId}`,
            taskId,
            taskTitle: taskTitle || '',
            sessionId,
            startedAt: Date.now(),
            seenRunning: Boolean(row && row.running === true),
          }
          runs = [entry, ...runs.filter((r) => r.sessionId !== sessionId)]
          ensureWatch()
          notify()
        },
      }
    })()

    // 记录本机降级新建的循环会话 ID（用于并发去重及只读客户端兜底，确保后续循环复用同一会话不再重复新建）
    const LOCAL_FALLBACK_SESSION = new Map()
    // 只读客户端本地循环去重：task.id -> 已触发的分钟槽（Math.floor(ms / 60000)）
    const LOCAL_RECUR_FIRED = new Map()

    /** 统一派发循环任务执行（手动/自动共用），并在派发成功后立即登记到 ACTIVE_RECUR_STORE 持续追踪至完成。 */
    async function dispatchRecurringTask(task, opts = {}) {
      const isAuto = opts.isAuto === true
      const t = opts.t || translator
      const snap = WALL_STORE.getSnapshot()
      const isReadOnlyClient = Boolean(snap.syncStatus && snap.syncStatus.role === 'client' && snap.syncStatus.readOnly)
      const execSpace = (task.recurrence && task.recurrence.execSpace) || 'current_session'
      if (!isAuto && task.recurrence && !isReadOnlyClient) {
        await WALL_STORE.triggerRecurrence(task.id, true)
      }
      const kids = (snap.tasks || []).filter((x) => x.parentId === task.id)
      const workspaces = snap.workspaces || []
      const remoteWorkspaces = snap.remoteWorkspaces || []
      const wsInfo = resolveWorkspaceInfo(task.workspaceId, workspaces, remoteWorkspaces, t)
      const localWsId = (wsInfo && wsInfo.localId) || opts.currentWorkspaceId || undefined
      const prompt = formatTaskPrompt(task, { kids, workspaces, remoteWorkspaces, t, forExecute: true })
      if (execSpace === 'new_session') {
        const res = await sendPromptToNewSession(prompt, localWsId)
        if (res.ok && res.mode === 'sent' && res.sessionId) {
          ACTIVE_RECUR_STORE.start({ taskId: task.id, taskTitle: task.title, sessionId: res.sessionId })
        }
        return { ...res, execSpace }
      }
      // execSpace === 'current_session'：若原绑定 session 在本机找不到，降级新建 session 执行并绑定到卡片，后续复用该 session 不再新建
      const catalog = readSessionCatalog()
      const byId = (catalog && catalog.byId) || {}
      const cachedFallback = LOCAL_FALLBACK_SESSION.get(task.id)
      let targetSid = ''
      if (task.sessionId) {
        if (byId[task.sessionId]) targetSid = task.sessionId
        else if (cachedFallback && byId[cachedFallback]) targetSid = cachedFallback
      } else {
        const candidate = opts.currentSessionId || catalog.mainSessionId || ''
        if (candidate && byId[candidate]) targetSid = candidate
        else if (cachedFallback && byId[cachedFallback]) targetSid = cachedFallback
      }
      let res = targetSid ? await sendPromptToSession(prompt, targetSid) : { ok: false, reason: 'NO_SESSION' }
      let fellBackToNew = false
      if (!res.ok || res.mode !== 'sent') {
        const fallbackRes = await sendPromptToNewSession(prompt, localWsId)
        if (fallbackRes.ok) {
          res = fallbackRes
          fellBackToNew = true
          if (fallbackRes.sessionId) {
            LOCAL_FALLBACK_SESSION.set(task.id, fallbackRes.sessionId)
            const isReadOnlyClient = Boolean(snap.syncStatus && snap.syncStatus.role === 'client' && snap.syncStatus.readOnly)
            if (!isReadOnlyClient) {
              void WALL_STORE.update(task.id, { sessionId: fallbackRes.sessionId })
            }
          }
        }
      }
      if (res.ok && res.mode === 'sent' && (res.sessionId || targetSid)) {
        const ranSid = res.sessionId || targetSid
        ACTIVE_RECUR_STORE.start({ taskId: task.id, taskTitle: task.title, sessionId: ranSid })
        const isReadOnlyClient = Boolean(snap.syncStatus && snap.syncStatus.role === 'client' && snap.syncStatus.readOnly)
        if (!isReadOnlyClient) {
          void WALL_STORE.recordRecurrenceRun(task.id, { sessionId: ranSid, status: 'ok' })
        }
      }
      return { ...res, execSpace, fellBackToNew }
    }

    // 单例周期自动触发扫描器：HeaderToggle 与 WallPanel 共用引用计数，即便右栏收起也能按点自动执行并弹出运行提示。
    let recurScannerRefs = 0
    let recurScannerTimer = null
    let recurScannerBoot = null
    let recurScannerBusy = false
    function retainRecurScanner() {
      if (typeof window === 'undefined') return () => {}
      recurScannerRefs += 1
      const scan = async () => {
        if (recurScannerBusy) return
        const snap = WALL_STORE.getSnapshot()
        if (snap.phase !== 'ready' || !Array.isArray(snap.tasks)) return
        // 多机同步客户端模式下默认不自动触发循环卡，避免与服务端重复执行（除非用户显式勾选允许）。
        if (snap.syncStatus && snap.syncStatus.role === 'client' && !snap.syncStatus.allowClientAutoRun) return
        const isReadOnlyClient = Boolean(snap.syncStatus && snap.syncStatus.role === 'client' && snap.syncStatus.readOnly)
        const nowMs = Date.now()
        const dueEntries = []
        for (const task of snap.tasks) {
          if (!task.recurrence || !task.recurrence.autoRun || task.recurrence.paused === true || task.archived) continue
          const ended = isRecurrenceEnded(task)
          const lastIso = task.recurrence.lastRunAt || null
          const lastMs = lastIso ? new Date(lastIso).getTime() : NaN
          if (isReadOnlyClient) {
            // 只读客户端按「分钟槽（Math.floor(ms / 60000)）」去重：
            // planStartAt (18:53:00) 与服务端同轮 lastRunAt (18:53:18) 落入同一分钟槽，绝不重复触发。
            const firedSlot = LOCAL_RECUR_FIRED.get(task.id)
            const anchor = task.planStartAt
            const anchorMs = anchor ? new Date(anchor).getTime() : NaN
            const anchorSlot = !Number.isNaN(anchorMs) ? Math.floor(anchorMs / 60_000) : null
            const endMs = task.planEndAt ? new Date(task.planEndAt).getTime() : NaN
            const withinEnd = Number.isNaN(endMs) || (anchorMs <= endMs && nowMs <= endMs + 5 * 60 * 1000)
            const anchorDue = !ended && anchorSlot !== null && nowMs >= anchorMs && withinEnd
              && (Number.isNaN(lastMs) || lastMs < anchorMs)
              && firedSlot !== anchorSlot
            if (anchorDue) {
              dueEntries.push({ task, slot: anchorSlot })
              continue
            }
            // 若服务端在同一分钟内抢先触发并推进了 planStartAt，本机该分钟槽尚未执行则补跑一次
            const lastSlot = !Number.isNaN(lastMs) ? Math.floor(lastMs / 60_000) : null
            const serverJustFired = lastSlot !== null && nowMs >= lastMs && (nowMs - lastMs) < 55_000
              && firedSlot !== lastSlot
            if (serverJustFired) {
              dueEntries.push({ task, slot: lastSlot })
            }
            continue
          }
          if (ended) continue
          const anchor = task.planStartAt
          if (!anchor) continue
          const anchorMs = new Date(anchor).getTime()
          if (Number.isNaN(anchorMs) || nowMs < anchorMs) continue
          if (task.planEndAt) {
            const endMs = new Date(task.planEndAt).getTime()
            if (!Number.isNaN(endMs) && (anchorMs > endMs || nowMs > endMs + 5 * 60 * 1000)) continue
          }
          if (Number.isNaN(lastMs) || lastMs < anchorMs) {
            dueEntries.push({ task, slot: Math.floor(anchorMs / 60_000) })
          }
        }
        if (dueEntries.length === 0) return
        recurScannerBusy = true
        try {
          for (const { task, slot } of dueEntries) {
            if (isReadOnlyClient) {
              LOCAL_RECUR_FIRED.set(task.id, slot)
              await dispatchRecurringTask(task, { isAuto: true })
            } else {
              const res = await WALL_STORE.triggerRecurrence(task.id, false)
              if (res.ok && res.data && res.data.triggered) {
                await dispatchRecurringTask(task, { isAuto: true })
              }
            }
          }
        } finally {
          recurScannerBusy = false
        }
      }
      // 对齐整分触发（每分钟 :00.4 秒扫描一次），确保服务端与客户端在几乎同一秒齐步执行
      const scheduleAligned = () => {
        const msIntoMin = Date.now() % 60_000
        const delay = Math.max(500, 60_000 - msIntoMin + 400)
        recurScannerTimer = setTimeout(() => {
          recurScannerTimer = null
          if (recurScannerRefs > 0) {
            void scan()
            scheduleAligned()
          }
        }, delay)
      }
      if (recurScannerRefs === 1) {
        recurScannerBoot = setTimeout(() => { void scan() }, 2000)
        scheduleAligned()
      }
      return () => {
        recurScannerRefs = Math.max(0, recurScannerRefs - 1)
        if (recurScannerRefs === 0) {
          if (recurScannerTimer) { clearTimeout(recurScannerTimer); recurScannerTimer = null }
          if (recurScannerBoot) { clearTimeout(recurScannerBoot); recurScannerBoot = null }
        }
      }
    }

    // Ctrl+Z 通用撤销：在 store 层记录逆操作（编辑/删除/新建/整理/批量/导入）。
    const undoStack = []
    function pushUndo(run) {
      undoStack.push(run)
      if (undoStack.length > 50) undoStack.shift()
    }
    ;(() => {
      const s = WALL_STORE
      const orig = { update: s.update, remove: s.remove, create: s.create, arrange: s.arrange, bulk: s.bulk, importWall: s.importWall, archive: s.archive, unarchive: s.unarchive, duplicate: s.duplicate, postpone: s.postpone }
      const snap = () => s.getSnapshot().tasks
      const inverse = (t) => ({
        title: t.title, note: t.note, status: t.status, archived: t.archived === true, pinned: t.pinned === true, color: t.color,
        workspaceId: t.workspaceId, sessionId: t.sessionId || null, parentId: t.parentId || null, planStartAt: t.planStartAt, planEndAt: t.planEndAt,
        x: t.x, y: t.y, attachments: t.attachments, labels: t.labels, blockedBy: t.blockedBy || [], recurrence: t.recurrence || null,
      })
      s.discardDraft = async (id) => orig.remove(id)
      s.update = async (id, patch) => {
        const prev = snap().find((t) => t.id === id)
        const r = await orig.update(id, patch)
        if (r.ok && prev) pushUndo(() => orig.update(id, inverse(prev)))
        return r
      }
      s.remove = async (id) => {
        const r = await orig.remove(id)
        if (r.ok) pushUndo(() => s.restore(id))
        return r
      }
      s.create = async (body) => {
        const r = await orig.create(body)
        if (r.ok) pushUndo(() => orig.remove(r.data.task.id))
        return r
      }
      s.arrange = async (positions) => {
        const prev = snap().filter((t) => positions.some((p) => p.id === t.id)).map((t) => ({ id: t.id, x: t.x, y: t.y }))
        const r = await orig.arrange(positions)
        if (r.ok) pushUndo(() => orig.arrange(prev))
        return r
      }
      s.bulk = async (ids, patch) => {
        const prev = snap().filter((t) => ids.includes(t.id))
        const r = await orig.bulk(ids, patch)
        if (r.ok) pushUndo(async () => { for (const t of prev) await orig.update(t.id, inverse(t)) })
        return r
      }
      s.importWall = async (payload) => {
        const prev = snap()
        const r = await orig.importWall(payload)
        if (r.ok) pushUndo(() => orig.importWall({ mode: 'replace', tasks: prev }))
        return r
      }
      s.archive = async (ids) => {
        const r = await orig.archive(ids)
        if (r.ok) pushUndo(() => orig.unarchive(ids))
        return r
      }
      s.unarchive = async (ids) => {
        const r = await orig.unarchive(ids)
        if (r.ok) pushUndo(() => orig.archive(ids))
        return r
      }
      s.duplicate = async (id) => {
        const r = await orig.duplicate(id)
        if (r.ok) pushUndo(() => orig.remove(r.data.task.id))
        return r
      }
      s.postpone = async (id, days) => {
        const prev = snap().find((t) => t.id === id)
        const r = await orig.postpone(id, days)
        if (r.ok && prev) pushUndo(() => orig.update(id, { planEndAt: prev.planEndAt }))
        return r
      }
    })()
    // 每次页面加载（UI 启动）只弹一次启动气泡；模块级标记，刷新即重置。
    let bootBubbleDone = false
    // 到期提醒去重：key → 上次提醒时间；同一卡同一阈值每 1h 才再提醒。
    const dueReminded = new Map()
