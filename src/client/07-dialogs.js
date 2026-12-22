    // ---------------------------------------------------------------- 设置弹层

    function ContextMenu({ menu, task, tasks = [], t, store, workspaces, currentSessionId, sessionsCatalog, onClose, onOpen, onOpenTask, onEditText, onCollapse, onDelete, onNotice, onToComposer, onRunSession, onRunLinkedSession, onRunNewSession, onRunExecSpace, onJumpSession, onFilterSession }) {
      const [openSub, setOpenSub] = React.useState(null)
      const menuRef = React.useRef(null)
      React.useEffect(() => {
        const onKey = (event) => { if (event.key === 'Escape') onClose() }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
      }, [onClose])
      React.useEffect(() => {
        const node = menuRef.current
        if (!node) return
        const rect = node.getBoundingClientRect()
        const x = Math.min(menu.x, Math.max(8, window.innerWidth - rect.width - 8))
        const y = Math.min(menu.y, Math.max(8, window.innerHeight - rect.height - 8))
        node.style.left = `${x}px`
        node.style.top = `${y}px`
        node.classList.toggle('flip-left', x + rect.width + 220 > window.innerWidth)
        const first = node.querySelector('button')
        if (first) first.focus()
      }, [])
      if (!task) return null
      async function patch(fields) {
        const result = await store.update(task.id, fields)
        onClose()
        if (result && !result.ok && onNotice) onNotice({ kind: 'error', text: requestErrorText(t, result) })
        else if (result && result.ok && result.data && result.data.recurred && onNotice) {
          const nextWhen = result.data.task.planStartAt || result.data.task.planEndAt
          onNotice({ kind: 'ok', text: t('recurAdvanced', { when: nextWhen ? formatWhen(nextWhen) : '—' }) })
        }
      }
      async function copy(text) {
        try { await navigator.clipboard.writeText(text || '') } catch { /* 剪贴板不可用忽略 */ }
        onClose()
      }
      function item(key, label, onClick, sub) {
        return h('button', {
          key,
          type: 'button',
          className: 'todo-ctx-item',
          role: 'menuitem',
          onClick: (event) => { event.stopPropagation(); if (sub) { setOpenSub(openSub === key ? null : key); return } onClick() },
          onMouseEnter: () => { setOpenSub(sub ? key : null) },
          onFocus: () => { if (sub) setOpenSub(key) },
        }, label, sub ? h('span', { className: 'arrow', 'aria-hidden': true }, '▸') : null,
        sub && openSub === key ? h('span', { className: 'todo-ctx-sub', role: 'menu' }, sub) : null)
      }
      const statusSub = STATUSES.map((value) => h('button', {
        key: value,
        type: 'button',
        className: 'todo-ctx-item',
        role: 'menuitem',
        onClick: (event) => { event.stopPropagation(); void patch({ status: value }) },
      }, h('i', { className: 'dot', 'data-status': value }), t('status' + value.charAt(0).toUpperCase() + value.slice(1))))
      const colorSub = PAPER_ORDER.map((id) => h('button', {
        key: id,
        type: 'button',
        className: 'todo-ctx-item',
        role: 'menuitem',
        onClick: (event) => { event.stopPropagation(); void patch({ color: id }) },
      }, h('i', { className: 'swatch', style: { '--swatch': `var(--todo-paper-${id})` } }), t('color' + id.charAt(0).toUpperCase() + id.slice(1))))
      const workspaceSub = [
        h('button', {
          key: 'none',
          type: 'button',
          className: 'todo-ctx-item',
          role: 'menuitem',
          onClick: (event) => { event.stopPropagation(); void patch({ workspaceId: null }) },
        }, t('ctxUnlink')),
        ...workspaces.map((ws) => h('button', {
          key: ws.id,
          type: 'button',
          className: 'todo-ctx-item',
          role: 'menuitem',
          onClick: (event) => { event.stopPropagation(); void patch({ workspaceId: ws.id }) },
        }, ws.title || ws.path || ws.id)),
      ]
      const sessionSub = [
        ...(task.sessionId ? [
          h('button', {
            key: '__jump',
            type: 'button',
            className: 'todo-ctx-item',
            role: 'menuitem',
            onClick: (event) => { event.stopPropagation(); onClose(); if (onJumpSession) onJumpSession(task.sessionId) },
          }, t('ctxJumpSession')),
          h('button', {
            key: '__filter',
            type: 'button',
            className: 'todo-ctx-item',
            role: 'menuitem',
            onClick: (event) => { event.stopPropagation(); onClose(); if (onFilterSession) onFilterSession(task.sessionId) },
          }, t('ctxFilterSession')),
        ] : []),
        ...(currentSessionId && task.sessionId !== currentSessionId ? [
          h('button', {
            key: '__cur',
            type: 'button',
            className: 'todo-ctx-item',
            role: 'menuitem',
            onClick: (event) => { event.stopPropagation(); void patch({ sessionId: currentSessionId }) },
          }, t('ctxLinkCurrentSession')),
        ] : []),
        h('button', {
          key: '__none',
          type: 'button',
          className: 'todo-ctx-item',
          role: 'menuitem',
          onClick: (event) => { event.stopPropagation(); void patch({ sessionId: null }) },
        }, t('ctxUnlink')),
        ...((sessionsCatalog && sessionsCatalog.items) || []).slice(0, 15).map((ses) => h('button', {
          key: ses.id,
          type: 'button',
          className: 'todo-ctx-item',
          role: 'menuitem',
          onClick: (event) => { event.stopPropagation(); void patch({ sessionId: ses.id }) },
        }, ses.id === currentSessionId ? `${ses.displayTitle} (${t('sessionCurrentTag')})` : ses.displayTitle)),
      ]
      const linkedName = task.sessionId ? resolveSessionLabel(task.sessionId, sessionsCatalog) : ''
      const quickRunSub = [
        h('button', {
          key: 'toComposer',
          type: 'button',
          className: 'todo-ctx-item',
          role: 'menuitem',
          onClick: (event) => { event.stopPropagation(); onClose(); if (onToComposer) onToComposer(task) },
        }, t('ctxToComposer')),
        h('button', {
          key: 'runCurrent',
          type: 'button',
          className: 'todo-ctx-item',
          role: 'menuitem',
          onClick: (event) => { event.stopPropagation(); onClose(); if (onRunSession) onRunSession(task) },
        }, t('ctxRunSession')),
        h('button', {
          key: 'runLinked',
          type: 'button',
          className: 'todo-ctx-item',
          role: 'menuitem',
          disabled: !task.sessionId,
          title: task.sessionId ? linkedName : t('ctxRunLinkedUnset'),
          onClick: (event) => { event.stopPropagation(); if (!task.sessionId) return; onClose(); if (onRunLinkedSession) onRunLinkedSession(task) },
        }, t('ctxRunLinkedSession')),
        h('button', {
          key: 'runNew',
          type: 'button',
          className: 'todo-ctx-item',
          role: 'menuitem',
          onClick: (event) => { event.stopPropagation(); onClose(); if (onRunNewSession) onRunNewSession(task) },
        }, t('ctxRunNewSession')),
        ...(task.recurrence ? [
          h('div', { key: '__rsep', className: 'todo-ctx-sep', 'aria-hidden': true }),
          h('button', {
            key: 'runExecSpace',
            type: 'button',
            className: 'todo-ctx-item',
            role: 'menuitem',
            onClick: (event) => { event.stopPropagation(); onClose(); if (onRunExecSpace) onRunExecSpace(task) },
          }, `${t('ctxRunExecSpace')} (${task.recurrence.execSpace === 'new_session' ? t('recurShortNew') : t('recurShortCurrent')})`),
        ] : []),
      ]
      const depIds = Array.isArray(task.blockedBy) ? task.blockedBy : []
      const blockedMe = new Set([task.id])
      let depGrew = true
      while (depGrew) {
        depGrew = false
        for (const itemTask of tasks) {
          if (Array.isArray(itemTask.blockedBy) && itemTask.blockedBy.some((bid) => blockedMe.has(bid)) && !blockedMe.has(itemTask.id)) {
            blockedMe.add(itemTask.id)
            depGrew = true
          }
        }
      }
      const depCandidates = tasks.filter((itemTask) => !itemTask.archived && !blockedMe.has(itemTask.id) && !depIds.includes(itemTask.id))
      const depsSub = [
        ...depIds.map((bid) => {
          const b = tasks.find((x) => x.id === bid)
          if (!b) return null
          return h('button', {
            key: `rm-${bid}`,
            type: 'button',
            className: 'todo-ctx-item',
            role: 'menuitem',
            onClick: (event) => { event.stopPropagation(); void patch({ blockedBy: depIds.filter((id) => id !== bid) }) },
          }, `× ${b.title || t('titlePlaceholder')}`)
        }).filter(Boolean),
        ...(depIds.length > 0 && depCandidates.length > 0 ? [h('div', { key: '__dsep', className: 'todo-ctx-sep', 'aria-hidden': true })] : []),
        ...depCandidates.slice(0, 12).map((cand) => h('button', {
          key: `add-${cand.id}`,
          type: 'button',
          className: 'todo-ctx-item',
          role: 'menuitem',
          onClick: (event) => { event.stopPropagation(); void patch({ blockedBy: depIds.concat(cand.id) }) },
        }, `+ ${cand.title || t('titlePlaceholder')}`)),
      ]
      const descendantIds = new Set([task.id])
      let grew = true
      while (grew) {
        grew = false
        for (const itemTask of tasks) {
          if (itemTask.parentId && descendantIds.has(itemTask.parentId) && !descendantIds.has(itemTask.id)) {
            descendantIds.add(itemTask.id)
            grew = true
          }
        }
      }
      const parentCandidates = tasks.filter((itemTask) => !itemTask.archived && !itemTask.parentId && !descendantIds.has(itemTask.id) && itemTask.id !== task.parentId)
      const subtaskSub = [
        ...(task.parentId ? [
          h('button', {
            key: '__openParent',
            type: 'button',
            className: 'todo-ctx-item',
            role: 'menuitem',
            onClick: (event) => { event.stopPropagation(); onClose(); if (onOpenTask) onOpenTask(task.parentId) },
          }, t('ctxOpenParent')),
          h('button', {
            key: '__detach',
            type: 'button',
            className: 'todo-ctx-item',
            role: 'menuitem',
            onClick: (event) => { event.stopPropagation(); void patch({ parentId: null }) },
          }, t('ctxDetachParent')),
          ...(parentCandidates.length > 0 ? [h('div', { key: '__sep', className: 'todo-ctx-sep', 'aria-hidden': true })] : []),
        ] : []),
        ...parentCandidates.slice(0, 15).map((p) => h('button', {
          key: p.id,
          type: 'button',
          className: 'todo-ctx-item',
          role: 'menuitem',
          onClick: (event) => { event.stopPropagation(); void patch({ parentId: p.id }) },
        }, `↳ ${p.title || t('titlePlaceholder')}`)),
      ]
      return h('div', {
        className: 'todo-ctx-overlay',
        onClick: onClose,
        onContextMenu: (event) => { event.preventDefault(); onClose() },
      },
        h('div', {
          ref: menuRef,
          className: 'todo-ctx',
          role: 'menu',
          style: { left: `${menu.x}px`, top: `${menu.y}px` },
          onClick: (event) => event.stopPropagation(),
        },
          menu.expanded
            ? item('collapse', t('ctxCollapse'), onCollapse)
            : item('open', t('ctxOpen'), onOpen),
          item('editTitle', t('ctxEditTitle'), () => onEditText('title')),
          item('editBody', t('ctxEditBody'), () => onEditText('note')),
          h('div', { className: 'todo-ctx-sep', 'aria-hidden': true }),
          item('quickRun', t('ctxQuickRun'), null, quickRunSub),
          h('div', { className: 'todo-ctx-sep', 'aria-hidden': true }),
          !task.recurrence ? item('status', t('ctxStatus'), null, statusSub) : null,
          item('color', t('ctxColor'), null, colorSub),
          item('workspace', t('ctxWorkspace'), null, workspaceSub),
          item('session', t('ctxSession'), null, sessionSub),
          subtaskSub.length > 0 ? item('subtask', t('ctxSubtask'), null, subtaskSub) : null,
          depsSub.length > 0 ? item('deps', t('ctxDeps'), null, depsSub) : null,
          item('pin', task.pinned ? t('unpinNote') : t('pinNote'), () => { void patch({ pinned: !task.pinned }) }),
          h('div', { className: 'todo-ctx-sep', 'aria-hidden': true }),
          item('copyTitle', t('ctxCopyTitle'), () => { void copy(task.title) }),
          item('copyBody', t('ctxCopyBody'), () => { void copy(task.note) }),
          h('div', { className: 'todo-ctx-sep', 'aria-hidden': true }),
          item('duplicate', t('ctxDuplicate'), () => {
            void store.duplicate(task.id).then((r) => {
              onClose()
              if (r.ok) onNotice({ kind: 'ok', text: t('duplicated', { title: r.data.task.title }) })
            })
          }),
          item('postpone1', t('ctxPostpone1'), () => {
            void store.postpone(task.id, 1).then((r) => { onClose(); if (r.ok) onNotice({ kind: 'ok', text: t('postponed', { n: 1 }) }) })
          }),
          item('postpone7', t('ctxPostpone7'), () => {
            void store.postpone(task.id, 7).then((r) => { onClose(); if (r.ok) onNotice({ kind: 'ok', text: t('postponed', { n: 7 }) }) })
          }),
          task.recurrence && !isRecurrenceEnded(task)
            ? h('button', {
              key: 'pauseRecur',
              type: 'button',
              className: 'todo-ctx-item',
              role: 'menuitem',
              onMouseEnter: () => setOpenSub(null),
              onClick: () => {
                const nextPaused = !task.recurrence.paused
                void store.update(task.id, {
                  recurrence: { ...task.recurrence, paused: nextPaused },
                }).then((r) => {
                  onClose()
                  if (!r.ok && onNotice) onNotice({ kind: 'error', text: requestErrorText(t, r) })
                })
              },
            }, task.recurrence.paused ? t('ctxResumeRecurrence') : t('ctxPauseRecurrence'))
            : null,
          task.recurrence
            ? h('button', {
              key: 'stopRecur',
              type: 'button',
              className: 'todo-ctx-item',
              role: 'menuitem',
              disabled: isRecurrenceEnded(task),
              onMouseEnter: () => setOpenSub(null),
              onClick: () => {
                if (isRecurrenceEnded(task)) return
                void store.update(task.id, {
                  recurrence: { ...task.recurrence, autoRun: false, ended: true },
                  color: 'gray',
                }).then((r) => {
                  onClose()
                  if (r.ok && onNotice) onNotice({ kind: 'ok', text: t('recurStopped') })
                  else if (!r.ok && onNotice) onNotice({ kind: 'error', text: requestErrorText(t, r) })
                })
              },
            }, t('ctxStopRecurrence'))
            : item('archive', task.archived ? t('ctxUnarchive') : t('ctxArchive'), () => {
              void (task.archived ? store.unarchive([task.id]) : store.archive([task.id])).then(() => onClose())
            }),
          h('div', { className: 'todo-ctx-sep', 'aria-hidden': true }),
          item('delete', t('ctxDelete'), () => onDelete(task.id))))
    }

    function TrashDialog({ t, store, onClose }) {
      const [items, setItems] = React.useState(null)
      const [error, setError] = React.useState(null)
      const [confirmEmpty, setConfirmEmpty] = React.useState(false)
      const dialogRef = React.useRef(null)
      useFocusTrap(dialogRef)
      React.useEffect(() => {
        const onKey = (event) => { if (event.key === 'Escape') onClose() }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
      }, [onClose])
      React.useEffect(() => {
        let alive = true
        void store.trash().then((result) => {
          if (!alive) return
          if (result.ok) setItems(result.data.items || [])
          else setError(requestErrorText(t, result))
        })
        return () => { alive = false }
      }, [])
      React.useEffect(() => {
        if (!confirmEmpty) return undefined
        const handle = setTimeout(() => setConfirmEmpty(false), 4000)
        return () => clearTimeout(handle)
      }, [confirmEmpty])
      async function restore(id) {
        const result = await store.restore(id)
        if (!result.ok) { setError(requestErrorText(t, result)); return }
        setItems((list) => (list || []).filter((entry) => entry.task.id !== id))
      }
      async function empty() {
        if (!confirmEmpty) { setConfirmEmpty(true); return }
        const result = await store.emptyTrash()
        if (!result.ok) { setError(requestErrorText(t, result)); return }
        setItems([])
        setConfirmEmpty(false)
      }
      return h('div', { className: 'todo-overlay', role: 'presentation', onClick: onClose },
        h('div', { className: 'todo-mask', 'aria-hidden': true }),
        h('div', {
          ref: dialogRef,
          className: 'todo-dialog',
          role: 'dialog',
          'aria-modal': 'true',
          onClick: (event) => event.stopPropagation(),
        },
          h('div', { className: 'todo-dialog-head' },
            h('h2', { className: 'todo-dialog-title' }, t('trashTitle')),
            h('button', { type: 'button', className: 'todo-dialog-close', 'aria-label': t('close'), onClick: onClose }, h(CloseIcon))),
          h('div', { className: 'todo-dialog-body' },
            error ? h('p', { className: 'todo-error', role: 'alert' }, error) : null,
            items === null ? h('p', null, t('loading')) : null,
            items && items.length === 0 ? h('p', null, t('trashEmpty')) : null,
            items && items.length > 0
              ? h('ul', { className: 'todo-trash-list' }, ...items.map((entry) => h('li', { key: entry.task.id, className: 'todo-trash-row' },
                h('span', { className: 'todo-trash-title' }, entry.task.title),
                h('span', { className: 'todo-trash-when' }, new Date(entry.deletedAt).toLocaleString()),
                h('button', { type: 'button', className: 'todo-mini', onClick: () => { void restore(entry.task.id) } }, t('restore')))))
              : null,
            h('div', { className: 'todo-editor-foot' },
              h('button', {
                type: 'button',
                className: 'todo-mini danger',
                disabled: !items || items.length === 0,
                onClick: () => { void empty() },
              }, confirmEmpty ? t('deleteAgain') : t('emptyTrash')),
              h('span', { className: 'spacer' }),
              h('button', { type: 'button', className: 'todo-mini', onClick: onClose }, t('close'))))))
    }

    function SyncConfigSection({ t, store, showHeading = true }) {
      const snapshot = useSnapshot(store)
      const [busy, setBusy] = React.useState(false)
      const syncCfg = {
        role: 'standalone', host: '0.0.0.0', port: 17895, token: '', serverUrl: '', readOnly: false, allowClientAutoRun: false,
        ...(snapshot.config.sync || {}),
      }
      const syncStatus = snapshot.syncStatus || { role: syncCfg.role, listening: false, connected: false, clients: 0, localUrls: [], lastSyncAt: null, error: null, localTaskCount: 0 }
      const [syncRole, setSyncRole] = React.useState(syncCfg.role)
      const [syncHost, setSyncHost] = React.useState(syncCfg.host)
      const [syncPort, setSyncPort] = React.useState(String(syncCfg.port || 17895))
      const [syncUrl, setSyncUrl] = React.useState(syncCfg.serverUrl || '')
      const [syncToken, setSyncToken] = React.useState(syncCfg.token || '')
      const [syncReadOnly, setSyncReadOnly] = React.useState(syncCfg.readOnly === true)
      const [syncAllowAuto, setSyncAllowAuto] = React.useState(syncCfg.allowClientAutoRun === true)
      const [syncNotice, setSyncNotice] = React.useState(null)
      React.useEffect(() => {
        setSyncRole(syncCfg.role)
        setSyncHost(syncCfg.host)
        setSyncPort(String(syncCfg.port || 17895))
        setSyncUrl(syncCfg.serverUrl || '')
        setSyncToken(syncCfg.token || '')
        setSyncReadOnly(syncCfg.readOnly === true)
        setSyncAllowAuto(syncCfg.allowClientAutoRun === true)
      }, [syncCfg.role, syncCfg.host, syncCfg.port, syncCfg.serverUrl, syncCfg.token, syncCfg.readOnly, syncCfg.allowClientAutoRun])

      async function copyText(val) {
        try {
          await navigator.clipboard.writeText(val || '')
          setSyncNotice({ kind: 'ok', text: t('syncTokenCopied') })
        } catch { /* ignore */ }
      }
      async function saveSyncConfig() {
        setBusy(true)
        setSyncNotice(null)
        const portNum = Number(syncPort)
        const payload = {
          role: syncRole,
          host: syncHost.trim() || '0.0.0.0',
          port: Number.isInteger(portNum) ? portNum : 17895,
          serverUrl: syncUrl.trim(),
          token: syncToken.trim(),
          readOnly: syncReadOnly,
          allowClientAutoRun: syncAllowAuto,
        }
        const result = await store.setConfig({ sync: payload })
        setBusy(false)
        if (!result.ok) {
          setSyncNotice({ kind: 'error', text: requestErrorText(t, result) })
          return
        }
        const st = result.data && result.data.syncStatus
        if (st && st.error) {
          setSyncNotice({ kind: 'error', text: st.error })
        } else {
          setSyncNotice({ kind: 'ok', text: t('configSaved') })
        }
      }
      async function testSync() {
        setBusy(true)
        setSyncNotice(null)
        const result = await store.syncTest({ serverUrl: syncUrl.trim(), token: syncToken.trim() })
        setBusy(false)
        if (!result.ok) {
          setSyncNotice({ kind: 'error', text: requestErrorText(t, result) })
          return
        }
        const d = result.data || {}
        if (d.scope || d.deviceName || d.version) {
          setSyncNotice({
            kind: 'ok',
            text: t('syncTestDetail', {
              ms: d.latencyMs ?? 0,
              scope: String(d.scope || 'rw').toUpperCase(),
              device: d.deviceName || 'Server',
              ver: d.version || '?',
              n: d.taskCount ?? 0,
            }),
          })
        } else {
          setSyncNotice({ kind: 'ok', text: t('syncTestOk', { ms: d.latencyMs ?? 0, n: d.taskCount ?? 0 }) })
        }
      }
      async function pullSyncNow() {
        setBusy(true)
        setSyncNotice(null)
        const result = await store.syncPull()
        setBusy(false)
        if (!result.ok || (result.data && result.data.ok === false)) {
          setSyncNotice({ kind: 'error', text: (result.data && result.data.error) || requestErrorText(t, result) })
          return
        }
        setSyncNotice({ kind: 'ok', text: t('syncPulled', { n: result.data.taskCount ?? 0 }) })
      }
      async function uploadLocalToServer() {
        setBusy(true)
        setSyncNotice(null)
        const result = await store.syncUploadLocal()
        setBusy(false)
        if (!result.ok) {
          setSyncNotice({ kind: 'error', text: requestErrorText(t, result) })
          return
        }
        setSyncNotice({ kind: 'ok', text: t('syncUploaded', { added: result.data.added ?? 0, skipped: result.data.skipped ?? 0 }) })
      }
      async function regenSyncToken() {
        setBusy(true)
        setSyncNotice(null)
        const result = await store.syncRegenToken()
        setBusy(false)
        if (!result.ok) {
          setSyncNotice({ kind: 'error', text: requestErrorText(t, result) })
          return
        }
        if (result.data && result.data.token) setSyncToken(result.data.token)
        setSyncNotice({ kind: 'ok', text: t('syncTokenRegened') })
      }

      return h('section', { className: 'todo-set' },
        h('div', { className: 'todo-set-head' },
          showHeading ? h('span', { className: 'todo-setting-title' }, t('syncTitle')) : null,
          h('div', { className: 'todo-sync-seg', role: 'group', 'aria-label': t('syncTitle') },
            ...['standalone', 'server', 'client'].map((r) => h('button', {
              key: r,
              type: 'button',
              'aria-pressed': syncRole === r ? 'true' : 'false',
              onClick: () => { setSyncRole(r); setSyncNotice(null) },
            }, t('syncRole' + r.charAt(0).toUpperCase() + r.slice(1)))))),
        h('p', { className: 'todo-setting-desc' }, t('syncDesc')),
        syncRole === 'server' ? h(React.Fragment, null,
          h('div', { className: 'todo-sync-grid' },
            h('label', null,
              t('syncHost'),
              h('input', { value: syncHost, placeholder: '0.0.0.0', onChange: (e) => setSyncHost(e.target.value) })),
            h('label', null,
              t('syncPort'),
              h('input', { type: 'number', min: 1024, max: 65535, value: syncPort, onChange: (e) => setSyncPort(e.target.value) }))),
          h('div', { className: 'todo-sync-field' },
            h('span', null, t('syncToken')),
            h('div', { className: 'todo-sync-row' },
              h('input', { value: syncToken, readOnly: true, placeholder: t('syncTokenAutoPh') }),
              syncToken ? h('button', { type: 'button', className: 'todo-mini', disabled: busy, onClick: () => { void copyText(syncToken) } }, t('syncTokenCopy')) : null,
              h('button', { type: 'button', className: 'todo-mini', disabled: busy, onClick: () => { void regenSyncToken() } }, t('syncTokenRegen')))),
          syncStatus.role === 'server' && syncStatus.listening && Array.isArray(syncStatus.localUrls) && syncStatus.localUrls.length > 0
            ? h('div', { className: 'todo-sync-field' },
              h('span', null, t('syncLanUrls')),
              h('div', { className: 'todo-sync-urls' },
                ...syncStatus.localUrls.map((u) => h('span', { key: u, className: 'todo-sync-url' },
                  u,
                  h('button', { type: 'button', className: 'todo-mini', style: { height: '20px', padding: '0 6px', fontSize: '11px' }, onClick: () => { void copyText(u) } }, t('syncTokenCopy'))))))
            : null,
          syncStatus.role === 'server' ? h('div', { className: 'todo-sync-status ' + (syncStatus.listening ? 'ok' : 'bad') },
            h('i', { 'aria-hidden': true }),
            syncStatus.listening
              ? t('syncStatusListening', { port: syncStatus.port, n: syncStatus.clients || 0 })
              : (syncStatus.error || t('syncStatusOffline'))) : null) : null,
        syncRole === 'client' ? h(React.Fragment, null,
          h('div', { className: 'todo-sync-field' },
            h('span', null, t('syncServerUrl')),
            h('input', { value: syncUrl, placeholder: t('syncServerUrlPh'), onChange: (e) => setSyncUrl(e.target.value) })),
          h('div', { className: 'todo-sync-field' },
            h('span', null, t('syncToken')),
            h('input', { type: 'password', value: syncToken, placeholder: t('syncTokenPh'), onChange: (e) => setSyncToken(e.target.value) })),
          h('label', { className: 'todo-sync-check' },
            h('input', { type: 'checkbox', checked: syncReadOnly, onChange: (e) => setSyncReadOnly(e.target.checked) }),
            t('syncReadOnly')),
          h('label', { className: 'todo-sync-check' },
            h('input', { type: 'checkbox', checked: syncAllowAuto, onChange: (e) => setSyncAllowAuto(e.target.checked) }),
            t('syncAllowClientAutoRun')),
          syncStatus.role === 'client' ? h('div', { className: 'todo-sync-status ' + (syncStatus.connected ? 'ok' : 'bad') },
            h('i', { 'aria-hidden': true }),
            syncStatus.connected
              ? t('syncStatusConnected', { when: syncStatus.lastSyncAt ? formatWhen(syncStatus.lastSyncAt) : '—' })
              : (syncStatus.error ? `${t('syncStatusOffline')} (${syncStatus.error})` : t('syncStatusOffline'))) : null) : null,
        h('div', { className: 'todo-set-row' },
          syncRole === 'client' ? h('button', { type: 'button', className: 'todo-mini', disabled: busy, onClick: () => { void testSync() } }, t('syncTest')) : null,
          h('button', { type: 'button', className: 'todo-mini primary', disabled: busy, onClick: () => { void saveSyncConfig() } }, t('syncSave')),
          syncStatus.role === 'client' && syncRole === 'client'
            ? h('button', { type: 'button', className: 'todo-mini', disabled: busy, onClick: () => { void pullSyncNow() } }, t('syncPullNow'))
            : null,
          syncStatus.role === 'client' && syncRole === 'client' && syncStatus.connected && !syncReadOnly && (syncStatus.localTaskCount || 0) > 0
            ? h('button', { type: 'button', className: 'todo-mini', disabled: busy, onClick: () => { void uploadLocalToServer() } }, t('syncUploadLocal', { n: syncStatus.localTaskCount }))
            : null),
        syncNotice
          ? h('p', {
            className: syncNotice.kind === 'error' ? 'todo-error' : 'todo-notice',
            role: syncNotice.kind === 'error' ? 'alert' : 'status',
          }, syncNotice.text)
          : null)
    }

    function SyncDialog({ t, store, onClose }) {
      const dialogRef = React.useRef(null)
      useFocusTrap(dialogRef)
      React.useEffect(() => {
        const onKey = (event) => { if (event.key === 'Escape') onClose() }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
      }, [onClose])
      return h('div', {
        className: 'todo-overlay',
        role: 'presentation',
        onClick: onClose,
      },
        h('div', { className: 'todo-mask', 'aria-hidden': true }),
        h('div', {
          ref: dialogRef,
          className: 'todo-dialog',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-labelledby': 'todo-sync-title',
          onClick: (event) => event.stopPropagation(),
        },
          h('div', { className: 'todo-dialog-head' },
            h('h2', { id: 'todo-sync-title', className: 'todo-dialog-title' }, t('syncDialogTitle')),
            h('button', {
              type: 'button',
              className: 'todo-dialog-close',
              'aria-label': t('close'),
              onClick: onClose,
            }, h(CloseIcon))),
          h('div', { className: 'todo-dialog-body' },
            h(SyncConfigSection, { t, store, showHeading: false })),
          h('div', { className: 'todo-dialog-foot' },
            h('button', { type: 'button', className: 'todo-btn ghost', onClick: onClose }, t('close')))))
    }

    function SettingsDialog({ t, store, onClose }) {
      const snapshot = useSnapshot(store)
      const [busy, setBusy] = React.useState(false)
      const [notice, setNotice] = React.useState(null)
      const [importMode, setImportMode] = React.useState('merge')
      const enabled = snapshot.config.llmTools === true
      const dialogRef = React.useRef(null)
      useFocusTrap(dialogRef)

      React.useEffect(() => {
        const onKey = (event) => { if (event.key === 'Escape') onClose() }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
      }, [onClose])

      async function toggle(next) {
        setBusy(true)
        setNotice(null)
        const result = await store.setConfig({ llmTools: next })
        setBusy(false)
        if (!result.ok) {
          setNotice({ kind: 'error', text: requestErrorText(t, result) })
          return
        }
        setNotice({ kind: 'ok', text: t('configSaved') })
      }

      const remind = {
        enabled: true, leadMinutes: 60, soonMin: 30, overdueMin: 10, reRemindHours: 1, checkMin: 5,
        ...(snapshot.config.remind || {}),
      }
      async function saveRemind(patchRemind) {
        const result = await store.setConfig({ remind: { ...remind, ...patchRemind } })
        setNotice(result.ok
          ? { kind: 'ok', text: t('configSaved') }
          : { kind: 'error', text: requestErrorText(t, result) })
      }

      async function doExport() {
        setBusy(true)
        const result = await store.exportWall()
        setBusy(false)
        if (!result.ok) { setNotice({ kind: 'error', text: requestErrorText(t, result) }); return }
        downloadText(`sticky-wall-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(result.data, null, 2), 'application/json')
        setNotice({ kind: 'ok', text: t('exported') })
      }
      function doExportMd() {
        downloadText(`sticky-wall-${new Date().toISOString().slice(0, 10)}.md`, exportMarkdown(snapshot.tasks, t), 'text/markdown')
        setNotice({ kind: 'ok', text: t('exportedMd') })
      }
      function doExportCsv() {
        downloadText(`sticky-wall-${new Date().toISOString().slice(0, 10)}.csv`, exportCsv(snapshot.tasks), 'text/csv')
        setNotice({ kind: 'ok', text: t('exportedCsv') })
      }
      async function doImport(file) {
        let tasks
        let labelDefs
        const text = await file.text()
        try {
          if (/\.json$/i.test(file.name)) {
            const parsed = JSON.parse(text)
            tasks = Array.isArray(parsed) ? parsed : parsed.tasks
            labelDefs = parsed && parsed.labelDefs
          } else {
            tasks = detectImport(file.name, text)
          }
        } catch { setNotice({ kind: 'error', text: t('importBadFile') }); return }
        if (!tasks) { setNotice({ kind: 'error', text: t('importBadFile') }); return }
        if (importMode === 'replace' && !window.confirm(t('importConfirm'))) return
        setBusy(true)
        const result = await store.importWall({ mode: importMode, tasks, labelDefs })
        setBusy(false)
        setNotice(result.ok
          ? { kind: 'ok', text: t('imported', { added: result.data.added, skipped: result.data.skipped }) }
          : { kind: 'error', text: requestErrorText(t, result) })
      }

      const langNow = snapshot.config.language || 'auto'
      const langOptions = [
        { value: 'auto', label: t('langAuto') },
        { value: 'zh-CN', label: t('langZhCN') },
        { value: 'zh-TW', label: t('langZhTW') },
        { value: 'en', label: t('langEn') },
      ]
      const langLabel = (langOptions.find((opt) => opt.value === langNow) || langOptions[0]).label
      async function saveLanguage(nextLang) {
        if (nextLang === langNow) return
        setBusy(true)
        setNotice(null)
        const result = await store.setConfig({ language: nextLang })
        setBusy(false)
        setNotice(result.ok
          ? { kind: 'ok', text: t('configSaved') }
          : { kind: 'error', text: requestErrorText(t, result) })
      }

      const [openSec, setOpenSec] = React.useState({})
      const toggleSec = (key) => setOpenSec((prev) => ({ ...prev, [key]: !prev[key] }))
      const syncRoleNow = (snapshot.syncStatus && snapshot.syncStatus.role) || (snapshot.config.sync && snapshot.config.sync.role) || 'standalone'
      const syncRoleLabel = t('syncRole' + syncRoleNow.charAt(0).toUpperCase() + syncRoleNow.slice(1))
      const foldSection = (key, title, extra, bodyNodes) => {
        const isOpen = openSec[key] === true
        return h('section', { key, className: 'todo-set todo-set-fold' + (isOpen ? ' open' : '') },
          h('div', { className: 'todo-set-fold-head' },
            h('button', {
              type: 'button',
              className: 'todo-set-fold-btn',
              'aria-expanded': isOpen ? 'true' : 'false',
              onClick: () => toggleSec(key),
            },
              h('svg', { className: 'todo-set-chev', viewBox: '0 0 12 12', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
                h('path', { d: 'M4.2 2.6L7.8 6L4.2 9.4' })),
              h('span', { className: 'todo-setting-title' }, title)),
            extra),
          isOpen ? h('div', { className: 'todo-set-fold-body' }, ...(Array.isArray(bodyNodes) ? bodyNodes : [bodyNodes])) : null)
      }

      const storage = snapshot.storage || {}

      return h('div', {
        className: 'todo-overlay',
        role: 'presentation',
        onClick: onClose,
      },
        h('div', { className: 'todo-mask', 'aria-hidden': true }),
        h('div', {
          ref: dialogRef,
          className: 'todo-dialog',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-labelledby': 'todo-settings-title',
          onClick: (event) => event.stopPropagation(),
        },
          h('div', { className: 'todo-dialog-head' },
            h('h2', { id: 'todo-settings-title', className: 'todo-dialog-title' }, t('settingsTitle')),
            h('button', {
              type: 'button',
              className: 'todo-dialog-close',
              'aria-label': t('close'),
              onClick: onClose,
            }, h(CloseIcon))),
          h('div', { className: 'todo-dialog-body' },
            foldSection('llm', t('llmTitle'),
              h(Switch, { checked: enabled, onChange: toggle, disabled: busy, label: t('llmTitle') }),
              [
                h('p', { key: 'desc', className: 'todo-setting-desc' }, t('llmHelp')),
                h('div', { key: 'pills', className: 'todo-tool-pills' },
                  ...[t('toolLoader'), 'todo_list', 'todo_create', 'todo_update', 'todo_split', 'todo_delete', 'todo_restore', 'todo_bulk_update', 'todo_arrange', 'todo_archive', 'todo_unarchive', 'todo_trash', 'todo_empty_trash', 'todo_export', 'todo_import', 'todo_stats', 'todo_duplicate', 'todo_postpone', 'todo_labels'].map((name) => h('code', { key: name }, name))),
              ]),
            foldSection('remind', t('remindTitle'),
              h(Switch, {
                checked: remind.enabled !== false,
                onChange: (next) => { void saveRemind({ enabled: next }) },
                disabled: busy,
                label: t('remindEnabled'),
              }),
              [
                h('p', { key: 'desc', className: 'todo-setting-desc' }, t('remindDesc')),
                h('div', { key: 'grid', className: 'todo-remind-grid' },
                  h('label', null,
                    t('remindLead'),
                    h('select', {
                      value: String(remind.leadMinutes),
                      onChange: (event) => { void saveRemind({ leadMinutes: Number(event.target.value) }) },
                    },
                      ...[15, 30, 60, 120, 1440].map((m) => h('option', { key: m, value: String(m) }, `${m} min`)))),
                  h('label', null,
                    t('remindSoon'),
                    h('input', {
                      type: 'number', min: 1, value: remind.soonMin,
                      onChange: (event) => { void saveRemind({ soonMin: Math.max(1, Number(event.target.value) || 1) }) },
                    })),
                  h('label', null,
                    t('remindOverdue'),
                    h('input', {
                      type: 'number', min: 1, value: remind.overdueMin,
                      onChange: (event) => { void saveRemind({ overdueMin: Math.max(1, Number(event.target.value) || 1) }) },
                    })),
                  h('label', null,
                    t('remindRe'),
                    h('input', {
                      type: 'number', min: 1, value: remind.reRemindHours,
                      onChange: (event) => { void saveRemind({ reRemindHours: Math.max(1, Number(event.target.value) || 1) }) },
                    })),
                  h('label', null,
                    t('remindCheck'),
                    h('input', {
                      type: 'number', min: 1, value: remind.checkMin,
                      onChange: (event) => { void saveRemind({ checkMin: Math.max(1, Number(event.target.value) || 1) }) },
                    }))),
              ]),
            foldSection('sync', t('syncTitle'),
              h('span', { className: 'todo-set-fold-tag' }, syncRoleLabel),
              h(SyncConfigSection, { t, store, showHeading: false })),
            foldSection('lang', t('langTitle'),
              h('span', { className: 'todo-set-fold-tag' }, langLabel),
              [
                h('p', { key: 'desc', className: 'todo-setting-desc' }, t('langDesc')),
                h('div', { key: 'seg', className: 'todo-sync-seg', role: 'group', 'aria-label': t('langTitle') },
                  ...langOptions.map((opt) => h('button', {
                    key: opt.value,
                    type: 'button',
                    'aria-pressed': langNow === opt.value ? 'true' : 'false',
                    disabled: busy,
                    onClick: () => { void saveLanguage(opt.value) },
                  }, opt.label))),
              ]),
            foldSection('backup', t('backupTitle'), null, [
              h('p', { key: 'desc', className: 'todo-setting-desc' }, t('backupDesc')),
              h('div', { key: 'row', className: 'todo-set-row' },
                h('button', { type: 'button', className: 'todo-mini', disabled: busy, onClick: () => { void doExport() } }, t('exportWall')),
                h('button', { type: 'button', className: 'todo-mini', disabled: busy, onClick: doExportMd }, t('exportMd')),
                h('button', { type: 'button', className: 'todo-mini', disabled: busy, onClick: doExportCsv }, t('exportCsv')),
                h('label', { className: 'todo-mini', style: { cursor: 'pointer', display: 'inline-flex', alignItems: 'center' } }, t('importWall'),
                  h('input', {
                    type: 'file',
                    accept: '.json,.md,.markdown,.csv,application/json,text/markdown,text/csv',
                    style: { display: 'none' },
                    onChange: (event) => {
                      const file = event.target.files && event.target.files[0]
                      if (file) void doImport(file)
                      event.target.value = ''
                    },
                  })),
                h('select', {
                  value: importMode,
                  'aria-label': t('importMode'),
                  onChange: (event) => setImportMode(event.target.value),
                  style: { height: '28px' },
                },
                  h('option', { value: 'merge' }, t('importMerge')),
                  h('option', { value: 'replace' }, t('importReplace')))),
            ]),
            (storage.tasksFile || storage.configFile)
              ? foldSection('storage', t('dataFile'), null, [
                storage.tasksFile ? h('div', { key: 'tasks', className: 'todo-field' },
                  h('span', null, t('dataFile')),
                  h('p', { className: 'todo-path' }, storage.tasksFile)) : null,
                storage.configFile ? h('div', { key: 'cfg', className: 'todo-field' },
                  h('span', null, t('configFile')),
                  h('p', { className: 'todo-path' }, storage.configFile)) : null,
              ])
              : null,
            notice
              ? h('p', {
                className: notice.kind === 'error' ? 'todo-error' : 'todo-notice',
                role: notice.kind === 'error' ? 'alert' : 'status',
              }, notice.text)
              : null),
          h('div', { className: 'todo-dialog-foot' },
            h('button', { type: 'button', className: 'todo-btn ghost', onClick: onClose }, t('close')))))
    }
