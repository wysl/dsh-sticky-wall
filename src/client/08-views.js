    // ---------------------------------------------------------------- 附件缩略图 / 预览 / 批量 / 列表

    function b64ToText(base64) {
      return new TextDecoder().decode(Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)))
    }

    function AttachmentThumb({ store, entry, onPreview }) {
      const [url, setUrl] = React.useState(null)
      React.useEffect(() => {
        let alive = true
        setUrl(null)
        void store.serveFile(entry.path).then((result) => {
          if (!alive || !result.ok) return
          setUrl(`data:${result.data.contentType || 'image/png'};base64,${result.data.base64}`)
        })
        return () => { alive = false }
      }, [entry.path])
      if (!url) return h('span', { className: 'todo-attach-thumb', 'aria-hidden': true })
      return h('img', {
        className: 'todo-attach-thumb',
        src: url,
        alt: entry.name || entry.path,
        onClick: (event) => { event.stopPropagation(); onPreview(entry) },
      })
    }

    function PreviewDialog({ t, store, entry, onClose }) {
      const [data, setData] = React.useState(null)
      const [error, setError] = React.useState(null)
      const dialogRef = React.useRef(null)
      useFocusTrap(dialogRef)
      React.useEffect(() => {
        const onKey = (event) => { if (event.key === 'Escape') onClose() }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
      }, [onClose])
      React.useEffect(() => {
        let alive = true
        setData(null)
        setError(null)
        void store.serveFile(entry.path).then((result) => {
          if (!alive) return
          if (result.ok) setData(result.data)
          else setError(requestErrorText(t, result))
        })
        return () => { alive = false }
      }, [entry.path])
      let body
      if (error) body = h('p', { className: 'todo-error', role: 'alert' }, error)
      else if (!data) body = h('p', null, t('previewLoad'))
      else if (isImagePath(entry.path)) body = h('img', { className: 'todo-preview-img', src: `data:${data.contentType || 'image/png'};base64,${data.base64}`, alt: data.name || entry.path })
      else if (isMdPath(entry.path)) body = h('div', { className: 'todo-preview-md' }, renderMarkdown(b64ToText(data.base64), '', 'pv'))
      else body = h('pre', { className: 'todo-preview-pre' }, b64ToText(data.base64))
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
            h('h2', { className: 'todo-dialog-title' }, t('previewTitle')),
            h('button', { type: 'button', className: 'todo-dialog-close', 'aria-label': t('close'), onClick: onClose }, h(CloseIcon))),
          h('div', { className: 'todo-dialog-body' }, body)))
    }

    function LabelSettingsDialog({ t, store, onClose }) {
      const snapshot = useSnapshot(store)
      const [rows, setRows] = React.useState(() => Object.entries(snapshot.config.labelDefs || {}).map(([k, v]) => [k, (v || []).join(', ')]))
      const [notice, setNotice] = React.useState(null)
      const dialogRef = React.useRef(null)
      useFocusTrap(dialogRef)
      React.useEffect(() => {
        const onKey = (event) => { if (event.key === 'Escape') onClose() }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
      }, [onClose])
      async function save() {
        const defs = {}
        for (const [k, v] of rows) {
          const key = String(k).trim().replace(/\s+/g, '_').replace(/[=:,，]/g, '').slice(0, 40)
          if (!key) continue
          defs[key] = String(v).split(/[,，]/).map((s) => s.trim()).filter(Boolean)
        }
        const result = await store.setConfig({ labelDefs: defs })
        if (result.ok) { setNotice({ kind: 'ok', text: t('labelSaved') }); onClose() }
        else setNotice({ kind: 'error', text: requestErrorText(t, result) })
      }
      return h('div', { className: 'todo-overlay', role: 'presentation', onClick: onClose },
        h('div', { className: 'todo-mask', 'aria-hidden': true }),
        h('div', {
          ref: dialogRef,
          className: 'todo-dialog',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-labelledby': 'todo-labels-title',
          onClick: (event) => event.stopPropagation(),
        },
          h('div', { className: 'todo-dialog-head' },
            h('h2', { id: 'todo-labels-title', className: 'todo-dialog-title' }, t('labelSettings')),
            h('button', { type: 'button', className: 'todo-dialog-close', 'aria-label': t('close'), onClick: onClose }, h(CloseIcon))),
          h('div', { className: 'todo-dialog-body' },
            h('p', { className: 'todo-setting-desc' }, t('labelSettingsDesc')),
            h('div', { className: 'todo-labelrows' },
              ...rows.map(([k, v], i) => h('div', { key: i, className: 'todo-labelrow' },
                h('input', {
                  className: 'k', value: k, placeholder: t('labelKeyPh'), 'aria-label': t('labelKeyPh'),
                  onChange: (e) => { const r = rows.slice(); r[i] = [e.target.value, v]; setRows(r) },
                }),
                h('input', {
                  className: 'v', value: v, placeholder: t('labelDefsValues'), 'aria-label': t('labelDefsValues'),
                  onChange: (e) => { const r = rows.slice(); r[i] = [k, e.target.value]; setRows(r) },
                }),
                h('button', { type: 'button', className: 'todo-mini danger', onClick: () => setRows(rows.filter((_, j) => j !== i)) }, t('labelRemove')))),
              h('button', { type: 'button', className: 'todo-mini', onClick: () => setRows(rows.concat([['', '']])) }, t('labelDefsAdd'))),
            notice ? h('p', { className: notice.kind === 'error' ? 'todo-error' : 'todo-notice', role: notice.kind === 'error' ? 'alert' : 'status' }, notice.text) : null),
          h('div', { className: 'todo-dialog-foot' },
            h('button', { type: 'button', className: 'todo-btn', onClick: () => { void save() } }, t('save')),
            h('button', { type: 'button', className: 'todo-btn ghost', onClick: onClose }, t('close')))))
    }

    function BulkBar({ t, store, ids, workspaces, archivedView, onClear, onDone }) {
      const [busy, setBusy] = React.useState(false)
      const [bulkK, setBulkK] = React.useState('')
      const [bulkV, setBulkV] = React.useState('')
      function chunkIds(list, size = 50) {
        const out = []
        for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size))
        return out
      }
      async function applyLabels(clear) {
        if (busy) return
        const key = bulkK.trim().replace(/\s+/g, '_').replace(/[=:,，]/g, '').slice(0, 40)
        if (!clear && !key) return
        setBusy(true)
        let updated = 0
        let err = null
        for (const batch of chunkIds(ids)) {
          const result = await store.bulk(batch, { labels: clear ? {} : { [key]: bulkV } })
          if (result.ok) updated += result.data.updated
          else { err = requestErrorText(t, result); break }
        }
        setBusy(false)
        if (!err) onDone(t('bulkDone', { n: updated }))
        else onDone(null, err)
      }
      async function applyPatch(patch) {
        if (busy) return
        setBusy(true)
        let updated = 0
        let err = null
        for (const batch of chunkIds(ids)) {
          const result = await store.bulk(batch, patch)
          if (result.ok) updated += result.data.updated
          else { err = requestErrorText(t, result); break }
        }
        setBusy(false)
        if (!err) onDone(t('bulkDone', { n: updated }))
        else onDone(null, err)
      }
      async function del() {
        if (busy) return
        setBusy(true)
        let n = 0
        for (const id of ids) {
          const result = await store.remove(id)
          if (result.ok) n += 1
        }
        setBusy(false)
        onDone(t('bulkDeleted', { n }))
        onClear()
      }
      async function arch() {
        if (busy) return
        setBusy(true)
        let count = 0
        let err = null
        for (const batch of chunkIds(ids)) {
          const result = archivedView ? await store.unarchive(batch) : await store.archive(batch)
          if (result.ok) count += result.data.count
          else { err = requestErrorText(t, result); break }
        }
        setBusy(false)
        if (!err) { onDone(t('bulkArchived', { n: count })); onClear() }
        else onDone(null, err)
      }
      return h('div', { className: 'todo-bulkbar', role: 'toolbar', 'aria-label': t('selectedN', { n: ids.length }) },
        h('span', { className: 'n' }, t('selectedN', { n: ids.length })),
        h('select', {
          'aria-label': t('bulkStatus'), value: '', disabled: busy,
          onChange: (event) => { const v = event.target.value; event.target.value = ''; if (v) void applyPatch({ status: v }) },
        },
          h('option', { value: '' }, t('bulkStatus')),
          ...STATUSES.map((s) => h('option', { key: s, value: s }, t('status' + s.charAt(0).toUpperCase() + s.slice(1))))),
        h('select', {
          'aria-label': t('bulkColor'), value: '', disabled: busy,
          onChange: (event) => { const v = event.target.value; event.target.value = ''; if (v) void applyPatch({ color: v }) },
        },
          h('option', { value: '' }, t('bulkColor')),
          ...PAPER_ORDER.map((c) => h('option', { key: c, value: c }, t('color' + c.charAt(0).toUpperCase() + c.slice(1))))),
        h('select', {
          'aria-label': t('bulkWorkspace'), value: '', disabled: busy,
          onChange: (event) => { const v = event.target.value; event.target.value = ''; if (v) void applyPatch({ workspaceId: v === '__none' ? null : v }) },
        },
          h('option', { value: '' }, t('bulkWorkspace')),
          h('option', { value: '__none' }, t('unlinked')),
          ...workspaces.map((w) => h('option', { key: w.id, value: w.id }, w.title || w.path || w.id))),
        h('details', { className: 'todo-details', style: { display: 'inline-block' } },
          h('summary', { style: { cursor: 'pointer', fontSize: 12 } }, t('bulkLabels')),
          h('div', { className: 'todo-labelrow', style: { marginTop: 6 } },
            h('input', { className: 'k', value: bulkK, placeholder: t('labelKeyPh'), 'aria-label': t('labelKeyPh'), onChange: (e) => setBulkK(e.target.value) }),
            h('input', { className: 'v', value: bulkV, placeholder: t('labelValuePh'), 'aria-label': t('labelValuePh'), onChange: (e) => setBulkV(e.target.value) }),
            h('button', { type: 'button', className: 'todo-mini', disabled: busy, onClick: () => { void applyLabels(false) } }, t('bulkLabelApply')),
            h('button', { type: 'button', className: 'todo-mini danger', disabled: busy, onClick: () => { void applyLabels(true) } }, t('bulkLabelClear')))),
        h('button', { type: 'button', className: 'todo-mini', disabled: busy, onClick: () => { void arch() } }, archivedView ? t('bulkUnarchive') : t('bulkArchive')),
        h('button', { type: 'button', className: 'todo-mini danger', disabled: busy, onClick: () => { void del() } }, t('bulkDelete')),
        h('button', { type: 'button', className: 'todo-mini', onClick: onClear }, t('clearSelect')))
    }

    function ListView({ t, store, tasks, selectedIds, onToggleSelect, onToggleAll, onOpenEdit, onRemove, workspaces, remoteWorkspaces = [], boardWidth, boardHeight, boardSeed, sessionsCatalog, onJumpSession, onRunSession }) {
      const recurringItems = tasks.filter((x) => Boolean(x.recurrence))
      const oneOffTasks = tasks.filter((x) => !x.recurrence)
      const groups = [
        ...(recurringItems.length > 0 ? [{ status: 'recurring', label: t('listGroupRecurring'), items: recurringItems }] : []),
        ...STATUSES
          .map((s) => {
            const inStatus = oneOffTasks.filter((x) => x.status === s)
            const ordered = []
            for (const p of inStatus.filter((x) => !x.parentId)) {
              ordered.push(p)
              for (const c of inStatus.filter((x) => x.parentId === p.id)) ordered.push(c)
            }
            for (const c of inStatus.filter((x) => x.parentId && !inStatus.some((p) => p.id === x.parentId))) ordered.push(c)
            return { status: s, label: t('status' + s.charAt(0).toUpperCase() + s.slice(1)), items: ordered }
          })
          .filter((g) => g.items.length > 0),
      ]
      const allSelected = tasks.length > 0 && tasks.every((x) => selectedIds.includes(x.id))
      return h('div', { className: 'todo-listview todo-board-bg' },
        h(Flecks, { width: boardWidth, height: boardHeight, seed: boardSeed }),
        h('div', { className: 'todo-list-inner' },
        h('label', { style: { display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, marginBottom: 8, cursor: 'pointer' } },
          h('input', { type: 'checkbox', className: 'todo-check', checked: allSelected, onChange: () => onToggleAll() }),
          t('selectAll')),
        ...groups.map((g) => {
          const rows = g.items.map((task) => {
            const cells = [
              h('td', null, h('input', {
                type: 'checkbox',
                className: 'todo-check',
                checked: selectedIds.includes(task.id),
                onChange: () => onToggleSelect(task.id),
                'aria-label': task.title,
              })),
              h('td', null,
                h('button', { type: 'button', className: 'todo-list-title', title: task.title, onClick: () => onOpenEdit(task.id) },
                  task.pinned ? h('span', { className: 'todo-pinned-badge', title: t('pinnedBadge') }, h(PinTackIcon, { size: 11, filled: true })) : null,
                  (task.parentId ? '↳ ' : '') + (task.title || t('titlePlaceholder'))),
                task.recurrence ? h('span', { className: 'todo-label-chip recur', style: { marginLeft: 6, verticalAlign: 'middle' } }, formatRecurrenceBadge(task.recurrence, t)) : null,
                task.sessionId ? h('button', {
                  type: 'button',
                  className: 'todo-list-session',
                  title: t('sessionJumpTip', { name: resolveSessionLabel(task.sessionId, sessionsCatalog) }),
                  onClick: () => { if (onJumpSession) onJumpSession(task.sessionId) },
                }, `↗ ${resolveSessionLabel(task.sessionId, sessionsCatalog)}`) : null,
                Object.keys(task.labels || {}).length > 0 ? h('span', { className: 'todo-note-labels', style: { display: 'inline-flex', marginLeft: 6, height: 14, verticalAlign: 'middle' } },
                  ...Object.entries(task.labels).slice(0, 2).map(([k, v]) => h('span', { key: k, className: 'todo-label-chip', title: `${k}=${v}` }, v ? `${k}:${v}` : k))) : null),
              h('td', null, task.recurrence
                ? (isRecurrenceEnded(task)
                  ? h('span', { className: 'todo-label-chip', title: t('recurEnded') }, `${t('recurCornerEnded')} ${t('recurEnded')}`)
                  : h('button', {
                    type: 'button',
                    className: 'todo-recur-run',
                    title: t('recurAutoRunHint'),
                    onClick: () => {
                      void store.update(task.id, {
                        recurrence: {
                          cron: legacyCronOf(task.recurrence) || '0 9 * * *',
                          execSpace: task.recurrence.execSpace || 'current_session',
                          autoRun: !task.recurrence.autoRun,
                          lastRunAt: task.recurrence.lastRunAt || null,
                        },
                      })
                    },
                  }, task.recurrence.autoRun ? t('recurCornerAuto') : t('recurCornerLoop')))
                : h('select', {
                  value: task.status,
                  'aria-label': t('listStatus'),
                  onChange: (event) => { void store.update(task.id, { status: event.target.value }) },
                }, ...STATUSES.map((s) => h('option', { key: s, value: s }, t('status' + s.charAt(0).toUpperCase() + s.slice(1)))))),
              h('td', null, (() => {
                const wsInfo = resolveWorkspaceInfo(task.workspaceId, workspaces, remoteWorkspaces, t)
                const selectVal = wsInfo && wsInfo.localId ? wsInfo.localId : (task.workspaceId || '')
                const needsFallbackOpt = Boolean(task.workspaceId && (!wsInfo || !wsInfo.localId))
                return h('select', {
                  value: selectVal,
                  'aria-label': t('listWorkspace'),
                  onChange: (event) => { void store.update(task.id, { workspaceId: event.target.value || null }) },
                },
                  h('option', { value: '' }, t('unlinked')),
                  ...workspaces.map((w) => h('option', { key: w.id, value: w.id }, w.title || w.path || w.id)),
                  needsFallbackOpt ? h('option', { value: task.workspaceId }, wsInfo ? wsInfo.title : t('removedWorkspace')) : null)
              })()),
              h('td', { className: 'todo-list-when' + (isOverdue(task) && !task.archived ? ' overdue' : '') }, task.planEndAt ? formatWhen(task.planEndAt) : '—'),
              h('td', null, h('div', { className: 'todo-list-actions' },
                h('button', {
                  type: 'button',
                  className: 'todo-mini primary',
                  style: { height: '24px', padding: '0 6px', fontSize: '11px' },
                  title: t('ctxRunSession'),
                  onClick: () => { if (onRunSession) onRunSession(task) },
                }, '↗'),
                h('button', { type: 'button', className: 'todo-mini danger', style: { height: '24px', padding: '0 6px', fontSize: '11px' }, onClick: () => onRemove(task.id) }, t('delete')))),
            ]
            return h('tr', { key: task.id, className: (selectedIds.includes(task.id) ? 'selected' : '') + (task.parentId ? ' child' : '') + (task.recurrence ? ' recurring' + (isRecurrenceEnded(task) ? ' ended' : (task.recurrence.autoRun ? ' auto' : '')) : '') }, ...cells)
          })
          const ths = ['', t('listTitle'), t('listStatus'), t('listWorkspace'), t('listEnd'), t('listActions')]
            .map((label, i) => h('th', { key: i }, label))
          // 每组一张表：用同一套 <col> 固定列宽，各组才对齐（否则列宽随内容自动撑开）
          const cols = ['c-check', 'c-title', 'c-status', 'c-workspace', 'c-end', 'c-actions']
            .map((c) => h('col', { key: c, className: c }))
          return h('div', { key: g.status, className: 'todo-list-group' },
            h('h3', null, g.label || t('status' + g.status.charAt(0).toUpperCase() + g.status.slice(1)), ` · ${g.items.length}`),
            h('table', { className: 'todo-list-table' },
              h('colgroup', null, ...cols),
              h('thead', null, h('tr', null, ...ths)),
              h('tbody', null, ...rows)))
        })))
    }

    // ---------------------------------------------------------------- 日程 / 排期视图

    function ScheduleView({ t, store, tasks, allTasks, onOpenEdit, sessionsCatalog, onJumpSession, onRunSession, onRunExecSpace, onNotice, boardWidth, boardHeight, boardSeed }) {
      const nowMs = Date.now()
      const buckets = { overdue: [], today: [], week: [], later: [], unscheduled: [] }
      for (const task of tasks) {
        if (task.parentId) continue
        const key = classifyScheduleBucket(task, nowMs)
        buckets[key].push(task)
      }
      const sortSched = (a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1
        const ta = a.planEndAt || a.planStartAt ? new Date(a.planEndAt || a.planStartAt).getTime() : Infinity
        const tb = b.planEndAt || b.planStartAt ? new Date(b.planEndAt || b.planStartAt).getTime() : Infinity
        if (ta !== tb) return ta - tb
        return compareStatusThenRecent(a, b)
      }
      for (const k of Object.keys(buckets)) buckets[k].sort(sortSched)

      const sections = [
        { key: 'overdue', label: t('schedOverdue'), always: buckets.overdue.length > 0 },
        { key: 'today', label: t('schedToday'), always: true },
        { key: 'week', label: t('schedWeek'), always: true },
        { key: 'later', label: t('schedLater'), always: buckets.later.length > 0 },
        { key: 'unscheduled', label: t('schedUnscheduled'), always: true },
      ].filter((s) => s.always)

      const unmetCountOf = (task) => (task.blockedBy || []).filter((bid) => {
        const b = allTasks.find((x) => x.id === bid)
        return b && b.status !== 'done' && b.status !== 'cancelled'
      }).length

      async function setToday(task) {
        const d = new Date()
        d.setHours(18, 0, 0, 0)
        const r = await store.update(task.id, { planEndAt: d.toISOString() })
        if (!r.ok && onNotice) onNotice({ kind: 'error', text: requestErrorText(t, r) })
      }

      async function changeStatus(task, status) {
        const r = await store.update(task.id, { status })
        if (!r.ok && onNotice) onNotice({ kind: 'error', text: requestErrorText(t, r) })
        else if (r.ok && r.data && r.data.recurred && onNotice) {
          const nextWhen = r.data.task.planStartAt || r.data.task.planEndAt
          onNotice({ kind: 'ok', text: t('recurAdvanced', { when: nextWhen ? formatWhen(nextWhen) : '—' }) })
        }
      }

      return h('div', { className: 'todo-listview todo-board-bg' },
        h(Flecks, { width: boardWidth, height: boardHeight, seed: boardSeed }),
        h('div', { className: 'todo-list-inner' },
          ...sections.map((sec) => {
            const list = buckets[sec.key]
            return h('section', { key: sec.key, className: 'todo-sched-group' },
              h('h3', { className: `todo-sched-head ${sec.key}` },
                sec.label,
                h('span', { className: 'n' }, `· ${list.length}`)),
              list.length === 0
                ? h('div', { style: { fontSize: '12px', color: 'var(--dsw-alias-label-tertiary)', padding: '2px 2px 6px' } }, t('schedEmpty'))
                : h('div', { className: 'todo-sched-list' },
                  ...list.map((task) => {
                    const recurEnded = isRecurrenceEnded(task)
                    const quiet = task.archived || recurEnded || (!task.recurrence && (task.status === 'done' || task.status === 'cancelled'))
                    const when = timeText(task, t)
                    const unmet = unmetCountOf(task)
                    return h('div', {
                      key: task.id,
                      className: 'todo-sched-row' + (quiet ? ' quiet' : '') + (task.recurrence ? ' recurring' + (recurEnded ? ' ended' : (task.recurrence.autoRun ? ' auto' : '')) : ''),
                      style: { '--todo-paper': paperOf(task) },
                    },
                      h('div', { className: 'todo-sched-main' },
                        h('div', { className: 'todo-sched-top' },
                          h('button', {
                            type: 'button',
                            className: 'todo-sched-title',
                            title: task.title,
                            onClick: () => onOpenEdit(task.id),
                          },
                            task.pinned ? h('span', { className: 'todo-pinned-badge', title: t('pinnedBadge') }, h(PinTackIcon, { size: 11, filled: true })) : null,
                            task.title || t('titlePlaceholder'))),
                        h('div', { className: 'todo-sched-meta' },
                          when ? h('span', { className: !task.recurrence && isOverdue(task) && !task.archived ? 'overdue' : undefined }, when) : null,
                          unmet > 0 ? h('span', { className: 'todo-label-chip dep' }, `⏳ ${t('depBlockedChip', { n: unmet })}`) : null,
                          task.recurrence ? h('span', { className: 'todo-label-chip recur' }, formatRecurrenceBadge(task.recurrence, t)) : null,
                          task.sessionId ? h('button', {
                            type: 'button',
                            className: 'todo-list-session',
                            style: { marginLeft: 0 },
                            title: t('sessionJumpTip', { name: resolveSessionLabel(task.sessionId, sessionsCatalog) }),
                            onClick: () => { if (onJumpSession) onJumpSession(task.sessionId) },
                          }, `↗ ${resolveSessionLabel(task.sessionId, sessionsCatalog)}`) : null)),
                      h('div', { className: 'todo-sched-actions' },
                        task.recurrence
                          ? (recurEnded
                            ? h('span', { className: 'todo-label-chip', title: t('recurEnded') }, `${t('recurCornerEnded')} ${t('recurEnded')}`)
                            : h('button', {
                              type: 'button',
                              className: 'todo-recur-run',
                              title: t('recurAutoRunHint'),
                              onClick: () => {
                                void store.update(task.id, {
                                  recurrence: {
                                    cron: legacyCronOf(task.recurrence) || '0 9 * * *',
                                    execSpace: task.recurrence.execSpace || 'current_session',
                                    autoRun: !task.recurrence.autoRun,
                                    lastRunAt: task.recurrence.lastRunAt || null,
                                  },
                                })
                              },
                            }, task.recurrence.autoRun ? t('recurCornerAuto') : t('recurCornerLoop')))
                          : h('select', {
                            value: task.status,
                            'aria-label': t('listStatus'),
                            onChange: (event) => { void changeStatus(task, event.target.value) },
                          }, ...STATUSES.map((s) => h('option', { key: s, value: s }, t('status' + s.charAt(0).toUpperCase() + s.slice(1))))),
                        sec.key === 'unscheduled'
                          ? h('button', { type: 'button', className: 'todo-sched-btn', onClick: () => { void setToday(task) } }, t('schedSetToday'))
                          : h('button', {
                            type: 'button',
                            className: 'todo-sched-btn',
                            title: t('ctxPostpone1'),
                            onClick: () => {
                              void store.postpone(task.id, 1).then((r) => {
                                if (r.ok && onNotice) onNotice({ kind: 'ok', text: t('postponed', { n: 1 }) })
                              })
                            },
                          }, '+1d'),
                        h('button', {
                          type: 'button',
                          className: 'todo-sched-btn',
                          title: task.recurrence ? t('recurRunNow') : t('ctxRunSession'),
                          onClick: () => {
                            if (task.recurrence && onRunExecSpace) void onRunExecSpace(task)
                            else if (onRunSession) void onRunSession(task)
                          },
                        }, '↗')))
                  })))
          })))
    }

    // ---------------------------------------------------------------- 便签间依赖连线层（SVG）

    function DependencyLayer({ tasks, allTasks, displayPos, hoverCard, width, height }) {
      const edges = []
      const byId = new Map(allTasks.map((x) => [x.id, x]))
      for (const target of tasks) {
        if (!Array.isArray(target.blockedBy) || target.blockedBy.length === 0) continue
        const toPos = displayPos[target.id]
        if (!toPos) continue
        for (const depId of target.blockedBy) {
          const fromPos = displayPos[depId]
          if (!fromPos) continue
          const depTask = byId.get(depId)
          const done = Boolean(depTask && (depTask.status === 'done' || depTask.status === 'cancelled'))
          edges.push({ key: `${depId}->${target.id}`, fromId: depId, toId: target.id, from: fromPos, to: toPos, done })
        }
      }
      if (edges.length === 0) return null
      const hoverHasEdge = Boolean(hoverCard && edges.some((e) => e.fromId === hoverCard || e.toId === hoverCard))
      const makeCurve = (from, to) => {
        const fcx = from.x + NOTE_W / 2
        const fcy = from.y + NOTE_H / 2
        const tcx = to.x + NOTE_W / 2
        const tcy = to.y + NOTE_H / 2
        const dx = tcx - fcx
        const dy = tcy - fcy
        let x1, y1, x2, y2, cx1, cy1, cx2, cy2
        if (Math.abs(dx) >= Math.abs(dy)) {
          const right = dx >= 0
          x1 = right ? from.x + NOTE_W : from.x
          y1 = fcy
          x2 = right ? to.x : to.x + NOTE_W
          y2 = tcy
          const bend = Math.max(36, Math.min(120, Math.abs(x2 - x1) * 0.45))
          cx1 = right ? x1 + bend : x1 - bend
          cy1 = y1
          cx2 = right ? x2 - bend : x2 + bend
          cy2 = y2
        } else {
          const down = dy >= 0
          x1 = fcx
          y1 = down ? from.y + NOTE_H : from.y
          x2 = tcx
          y2 = down ? to.y : to.y + NOTE_H
          const bend = Math.max(36, Math.min(120, Math.abs(y2 - y1) * 0.45))
          cx1 = x1
          cy1 = down ? y1 + bend : y1 - bend
          cx2 = x2
          cy2 = down ? y2 - bend : y2 + bend
        }
        return `M ${x1} ${y1} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${x2} ${y2}`
      }
      return h('svg', { className: 'todo-dep-svg', width, height, 'aria-hidden': true },
        h('defs', null,
          h('marker', { id: 'todo-dep-arrow-pending', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' },
            h('path', { d: 'M 1 1.5 L 9 5 L 1 8.5 z', fill: '#c4783c' })),
          h('marker', { id: 'todo-dep-arrow-done', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' },
            h('path', { d: 'M 1 1.5 L 9 5 L 1 8.5 z', fill: '#5f8c60' }))),
        ...edges.map((edge) => {
          const connected = hoverCard && (edge.fromId === hoverCard || edge.toId === hoverCard)
          const cls = `todo-dep-path ${edge.done ? 'done' : 'pending'}${connected ? ' hi' : (hoverHasEdge ? ' dim' : '')}`
          return h('path', {
            key: edge.key,
            className: cls,
            d: makeCurve(edge.from, edge.to),
            markerEnd: edge.done ? 'url(#todo-dep-arrow-done)' : 'url(#todo-dep-arrow-pending)',
          })
        }))
    }

    // ---------------------------------------------------------------- 同状态牌堆（组合模式）

    function NotePile({ status, pileKey, groupLabel, items, index, onCycle, t, canvasWidth, zoom = 1, query, selectedIds, onToggleSelect, removingIds, editingId, onOpen, onContextMenu, anchor: anchorProp, onMovePile, draggingEnabled, onHover, onCardHover, getChildren, getLag, getUnmetDeps, badgeBottom, onPinCard, forcePin, isTour, tour, onCycleTour, remotePulseIds, getSessionLabel, onJumpSession, onToggleCheck }) {
      const ref = React.useRef(null)
      const [drag, setDrag] = React.useState(null)
      const dragRef = React.useRef(null)
      const cleanupDragRef = React.useRef(null)
      const suppressClickRef = React.useRef(0)
      // 松手后到新锚点回来之间，继续维持位移，避免「先弹回原处再跳过去」的闪烁
      const [flushing, setFlushing] = React.useState(null)
      const anchorRef = React.useRef(null)
      const len = items.length
      const idx = ((index % len) + len) % len
      const top = items[idx]
      const topKids = getChildren ? getChildren(top.id) : []
      const tourActive = Boolean(tour && tour.parentId === top.id && topKids.length > 0)
      const shownTop = tourActive ? ([top, ...topKids][tour.index] || top) : top
      const anchor = anchorProp || { x: items[0].x ?? 24, y: items[0].y ?? 24 }
      anchorRef.current = anchor
      React.useEffect(() => () => {
        if (cleanupDragRef.current) cleanupDragRef.current()
      }, [])
      React.useEffect(() => {
        if (!flushing) return undefined
        if (Math.round(anchor.x) === flushing.targetX && Math.round(anchor.y) === flushing.targetY) {
          setFlushing(null)
          return undefined
        }
        const timer = setTimeout(() => setFlushing(null), 1500)
        return () => clearTimeout(timer)
      }, [flushing, anchor.x, anchor.y])
      function pilePointerDown(event) {
        if (!draggingEnabled || event.button !== 0) return
        if (event.target.closest('input,select,textarea,button')) return
        if (cleanupDragRef.current) cleanupDragRef.current()
        const startId = event.pointerId
        const d = { sx: event.clientX, sy: event.clientY, dx: 0, dy: 0, active: false }
        dragRef.current = d
        const detach = () => {
          window.removeEventListener('pointermove', move)
          window.removeEventListener('pointerup', up)
          window.removeEventListener('pointercancel', cancel)
          cleanupDragRef.current = null
        }
        const move = (e) => {
          if (e.pointerId !== undefined && startId !== undefined && e.pointerId !== startId) return
          const z = zoom || 1
          d.dx = (e.clientX - d.sx) / z
          d.dy = (e.clientY - d.sy) / z
          if (!d.active && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 4) {
            d.active = true
            try { ref.current.setPointerCapture(e.pointerId) } catch { /* 捕获失败不影响拖拽 */ }
          }
          if (d.active) setDrag({ dx: d.dx, dy: d.dy })
        }
        const cancel = (e) => {
          if (e && e.pointerId !== undefined && startId !== undefined && e.pointerId !== startId) return
          detach()
          dragRef.current = null
          setDrag(null)
        }
        const up = (e) => {
          if (e && e.pointerId !== undefined && startId !== undefined && e.pointerId !== startId) return
          detach()
          dragRef.current = null
          setDrag(null)
          if (d.active) {
            suppressClickRef.current = Date.now()
            const rdx = Math.round(d.dx)
            const rdy = Math.round(d.dy)
            const from = anchorRef.current || { x: 24, y: 24 }
            const targetX = Math.max(0, Math.round(from.x + rdx))
            const targetY = Math.max(0, Math.round(from.y + rdy))
            setFlushing({ dx: targetX - Math.round(from.x), dy: targetY - Math.round(from.y), targetX, targetY })
            if (onMovePile) onMovePile(pileKey || status, rdx, rdy)
          }
        }
        cleanupDragRef.current = detach
        window.addEventListener('pointermove', move)
        window.addEventListener('pointerup', up)
        window.addEventListener('pointercancel', cancel)
      }
      React.useEffect(() => {
        const node = ref.current
        if (!node) return undefined
        const onWheel = (event) => {
          if (event.target.closest('input,select,textarea')) return
          event.preventDefault()
          const dir = event.deltaY > 0 ? 1 : -1
          if (tourActive && onCycleTour) onCycleTour(dir)
          else onCycle(dir)
        }
        node.addEventListener('wheel', onWheel, { passive: false })
        return () => node.removeEventListener('wheel', onWheel)
      }, [onCycle, tourActive, onCycleTour])
      const backs = [items[(idx + 1) % len], items[(idx + 2) % len]].filter((task, i, arr) => task && task.id !== top.id && arr.findIndex((x) => x && x.id === task.id) === i)
      return h('div', {
        ref,
        className: 'todo-pile' + (drag ? ' dragging' : '') + (isTour ? ' tour-pile' : ''),
        tabIndex: 0,
        role: 'group',
        'aria-label': groupLabel || t('pileTip'),
        onKeyDown: (event) => {
          if (event.key === 'ArrowRight') { event.preventDefault(); onCycle(1) }
          else if (event.key === 'ArrowLeft') { event.preventDefault(); onCycle(-1) }
        },
        onMouseEnter: () => { if (onHover) onHover(pileKey || status) },
        onMouseLeave: () => { if (onHover) onHover(null) },
        style: {
          left: `${anchor.x}px`,
          top: `${anchor.y}px`,
          width: `${NOTE_W + 14}px`,
          height: `${NOTE_H + 14}px`,
          transform: drag
            ? `translate(${drag.dx}px, ${drag.dy}px)`
            : flushing
              ? `translate(${flushing.dx}px, ${flushing.dy}px)`
              : undefined,
        },
        onPointerDown: pilePointerDown,
      },
        ...backs.map((task, i) => h('div', {
          key: task.id,
          className: 'todo-pile-back',
          style: { left: `${(i + 1) * 6}px`, top: `${(i + 1) * 6}px`, '--todo-paper': paperOf(task), transform: `rotate(${(i + 1) * 1.1}deg)` },
        })),
        h('div', { className: 'todo-pile-top' },
          h(NoteCard, {
            task: { ...shownTop, x: 0, y: 0, hidden: false },
            sideBadge: len > 1 ? `${idx + 1}/${len}` : null,
            sideStatus: status,
            t,
            canvasWidth,
            draggingEnabled: false,
            noAnim: true,
            tourCard: tourActive,
            cornerBadge: tourActive && tour.index > 0 ? `${tour.index}/${topKids.length}` : null,
            suppressed: editingId === shownTop.id,
            children: getChildren(shownTop.id),
            onPin: tourActive && onCycleTour ? () => onCycleTour(1) : onPinCard,
            forcePin: forcePin || tourActive,
            lag: getLag(shownTop),
            unmetDepsCount: getUnmetDeps ? getUnmetDeps(shownTop) : 0,
            zoom,
            onHover: onCardHover,
            removing: removingIds.includes(shownTop.id),
            remotePulse: Array.isArray(remotePulseIds) && remotePulseIds.includes(shownTop.id),
            sessionLabel: getSessionLabel ? getSessionLabel(shownTop.sessionId) : '',
            onJumpSession,
            onToggleCheck,
            query,
            selected: selectedIds.includes(shownTop.id),
            onToggleSelect: () => onToggleSelect(shownTop.id),
            onDropStatus: () => {},
            onOpen: () => { if (Date.now() - suppressClickRef.current < 300) return; onOpen(shownTop.id) },
            onContextMenu: (event) => onContextMenu(event, shownTop.id),
            onMove: () => {},
            onDragY: () => {},
            onDragStart: () => {},
            onDragEnd: () => {},
          })))
    }
