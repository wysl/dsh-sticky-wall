    // ---------------------------------------------------------------- 原地编辑

    /** 纸张主题自定义日期时间选择器：严格跟随插件多语言，替代原生 datetime-local。 */
    function DateTimePicker({ value, onChange, t, ariaLabel, inputRef }) {
      const [open, setOpen] = React.useState(false)
      const [popPos, setPopPos] = React.useState(null)
      const wrapRef = React.useRef(null)
      const popRef = React.useRef(null)

      const parseLocal = (str) => {
        const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(String(str || '').trim())
        if (!m) return null
        return { y: Number(m[1]), mo: Number(m[2]) - 1, d: Number(m[3]), h: Number(m[4]), mi: Number(m[5]) }
      }
      const parsed = parseLocal(value)
      const now = new Date()
      const [viewYear, setViewYear] = React.useState(() => (parsed ? parsed.y : now.getFullYear()))
      const [viewMonth, setViewMonth] = React.useState(() => (parsed ? parsed.mo : now.getMonth()))

      const computePos = React.useCallback(() => {
        const el = wrapRef.current
        if (!el) return null
        const rect = el.getBoundingClientRect()
        const editorEl = el.closest('.todo-editor')
        const cardRect = editorEl ? editorEl.getBoundingClientRect() : rect
        const width = 276
        const estH = 316
        const gap = 8
        let left
        let top
        if (cardRect.right + gap + width <= window.innerWidth - 8) {
          left = cardRect.right + gap
          top = Math.max(8, Math.min(rect.top, window.innerHeight - estH - 8))
        } else if (cardRect.left - gap - width >= 8) {
          left = cardRect.left - gap - width
          top = Math.max(8, Math.min(rect.top, window.innerHeight - estH - 8))
        } else {
          left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))
          const spaceBelow = window.innerHeight - rect.bottom
          top = spaceBelow >= estH + 8 || spaceBelow >= rect.top
            ? Math.min(window.innerHeight - estH - 8, rect.bottom + 4)
            : Math.max(8, rect.top - estH - 4)
        }
        let paper = '#fdf6d9'
        try {
          const v = getComputedStyle(el).getPropertyValue('--todo-paper').trim()
          if (v) paper = v
        } catch { /* ignore */ }
        return { top: Math.max(8, Math.round(top)), left: Math.round(left), width, paper }
      }, [])

      React.useEffect(() => {
        if (!open) { setPopPos(null); return undefined }
        const p = parseLocal(value)
        if (p) {
          setViewYear(p.y)
          setViewMonth(p.mo)
        } else {
          const d = new Date()
          setViewYear(d.getFullYear())
          setViewMonth(d.getMonth())
        }
        setPopPos(computePos())
        const sync = () => setPopPos(computePos())
        window.addEventListener('resize', sync)
        window.addEventListener('scroll', sync, true)
        return () => {
          window.removeEventListener('resize', sync)
          window.removeEventListener('scroll', sync, true)
        }
      }, [open, value, computePos])

      React.useEffect(() => {
        if (!open) return undefined
        const onDocDown = (event) => {
          const inWrap = wrapRef.current && wrapRef.current.contains(event.target)
          const inPop = popRef.current && popRef.current.contains(event.target)
          if (!inWrap && !inPop) setOpen(false)
        }
        const onKey = (event) => {
          if (event.key === 'Escape') {
            event.stopPropagation()
            setOpen(false)
          }
        }
        document.addEventListener('pointerdown', onDocDown, true)
        window.addEventListener('keydown', onKey, true)
        return () => {
          document.removeEventListener('pointerdown', onDocDown, true)
          window.removeEventListener('keydown', onKey, true)
        }
      }, [open])

      const emit = (y, mo, d, hh, mm) => {
        onChange(`${y}-${pad(mo + 1)}-${pad(d)}T${pad(hh)}:${pad(mm)}`)
      }

      const shiftMonth = (delta) => {
        const dt = new Date(viewYear, viewMonth + delta, 1)
        setViewYear(dt.getFullYear())
        setViewMonth(dt.getMonth())
      }

      const lang = t('__lang')
      const isEn = lang === 'en'
      const monthNamesEn = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
      const monthLabel = isEn ? `${monthNamesEn[viewMonth]} ${viewYear}` : `${viewYear}年${viewMonth + 1}月`
      const weekdays = isEn ? ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'] : ['一', '二', '三', '四', '五', '六', '日']

      const firstDay = new Date(viewYear, viewMonth, 1)
      const startOffset = (firstDay.getDay() + 6) % 7 // 周一为 0
      const cells = []
      for (let i = 0; i < 42; i += 1) {
        const dt = new Date(viewYear, viewMonth, 1 - startOffset + i)
        cells.push({
          y: dt.getFullYear(),
          mo: dt.getMonth(),
          d: dt.getDate(),
          out: dt.getMonth() !== viewMonth,
        })
      }

      const todayY = now.getFullYear()
      const todayM = now.getMonth()
      const todayD = now.getDate()
      const curH = parsed ? parsed.h : now.getHours()
      const curMi = parsed ? parsed.mi : now.getMinutes()
      const displayText = parsed ? `${parsed.y}-${pad(parsed.mo + 1)}-${pad(parsed.d)} ${pad(parsed.h)}:${pad(parsed.mi)}` : ''

      const popNode = (open && popPos)
        ? h('div', {
          ref: popRef,
          className: 'todo-dt-pop',
          role: 'dialog',
          'aria-label': ariaLabel,
          style: {
            top: `${popPos.top}px`,
            left: `${popPos.left}px`,
            width: `${popPos.width}px`,
            '--todo-paper': popPos.paper,
            '--todo-ink': '#2b271f',
            '--todo-ink-soft': '#5d5648',
            '--todo-ink-faint': '#6f6858',
          },
          onClick: (e) => e.stopPropagation(),
          onPointerDown: (e) => e.stopPropagation(),
        },
            h('div', { className: 'todo-dt-head' },
              h('span', { className: 'todo-dt-month' }, monthLabel),
              h('div', { className: 'todo-dt-nav' },
                h('button', { type: 'button', 'aria-label': t('dtPrevMonth'), onClick: () => shiftMonth(-1) }, '‹'),
                h('button', { type: 'button', 'aria-label': t('dtNextMonth'), onClick: () => shiftMonth(1) }, '›'))),
            h('div', { className: 'todo-dt-grid' },
              ...weekdays.map((w) => h('span', { key: w, className: 'todo-dt-wd' }, w)),
              ...cells.map((c) => {
                const isSel = parsed && parsed.y === c.y && parsed.mo === c.mo && parsed.d === c.d
                const isToday = c.y === todayY && c.mo === todayM && c.d === todayD
                const cls = 'todo-dt-day' + (c.out ? ' out' : '') + (isToday ? ' today' : '') + (isSel ? ' sel' : '')
                return h('button', {
                  key: `${c.y}-${c.mo}-${c.d}`,
                  type: 'button',
                  className: cls,
                  onClick: () => emit(c.y, c.mo, c.d, curH, curMi),
                }, String(c.d))
              })),
            h('div', { className: 'todo-dt-time' },
              h('span', null, t('dtTime')),
              h('div', { className: 'todo-dt-hm' },
                h('select', {
                  'aria-label': 'Hour',
                  value: String(curH),
                  onChange: (e) => {
                    const hh = Number(e.target.value)
                    const base = parsed || { y: todayY, mo: todayM, d: todayD, mi: curMi }
                    emit(base.y, base.mo, base.d, hh, base.mi)
                  },
                }, ...Array.from({ length: 24 }, (_, i) => h('option', { key: i, value: String(i) }, pad(i)))),
                h('span', { className: 'sep' }, ':'),
                h('select', {
                  'aria-label': 'Minute',
                  value: String(curMi),
                  onChange: (e) => {
                    const mm = Number(e.target.value)
                    const base = parsed || { y: todayY, mo: todayM, d: todayD, h: curH }
                    emit(base.y, base.mo, base.d, base.h, mm)
                  },
                }, ...Array.from({ length: 60 }, (_, i) => h('option', { key: i, value: String(i) }, pad(i)))))),
            h('div', { className: 'todo-dt-foot' },
              h('button', {
                type: 'button',
                className: 'todo-dt-act',
                onClick: () => { onChange(''); setOpen(false) },
              }, t('clearTime')),
              h('div', { className: 'todo-dt-foot-r' },
                h('button', {
                  type: 'button',
                  className: 'todo-dt-act',
                  onClick: () => {
                    const d = new Date()
                    emit(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes())
                  },
                }, t('dtNow')),
                h('button', {
                  type: 'button',
                  className: 'todo-dt-act primary',
                  onClick: () => setOpen(false),
                }, t('dtDone')))))
        : null

      return h('div', {
        ref: wrapRef,
        className: 'todo-dt',
        onClick: (e) => e.stopPropagation(),
        onPointerDown: (e) => e.stopPropagation(),
      },
        h('button', {
          ref: inputRef,
          type: 'button',
          className: 'todo-dt-btn',
          'aria-label': ariaLabel,
          'aria-expanded': open ? 'true' : 'false',
          onClick: () => setOpen((v) => !v),
        },
          displayText
            ? h('span', { className: 'val' }, displayText)
            : h('span', { className: 'ph' }, t('dtPlaceholder')),
          h('span', { className: 'ico' },
            displayText
              ? h('span', {
                className: 'todo-dt-x',
                role: 'button',
                title: t('clearTime'),
                onClick: (e) => {
                  e.stopPropagation()
                  onChange('')
                },
              }, '×')
              : null,
            h('svg', { width: 13, height: 13, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.35, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
              h('rect', { x: 2.2, y: 3.2, width: 11.6, height: 10.6, rx: 1.8 }),
              h('path', { d: 'M5.2 1.8v2.6M10.8 1.8v2.6M2.2 6.8h11.6' })))),
        popNode && ReactDOM && typeof ReactDOM.createPortal === 'function'
          ? ReactDOM.createPortal(popNode, document.body)
          : popNode)
    }

    function NoteEditor({ task, t, canvasWidth = 900, zoom = 1, store, closing, query, initialTextMode, onConsumeText, onClose, onHandoff, onExited, onRemove, onChanged, onContextMenu, modal = false, onTouched, onOpenChild, currentSessionId, sessionsCatalog, onToComposer, onRunSession, onRunExecSpace, onJumpSession, onUnlocked }) {
      const snapshotState = useSnapshot(store)
      // null = 查看/快捷改态；'title' / 'note' = 该文本字段进入编辑。
      const [textMode, setTextMode] = React.useState(initialTextMode || null)
      const [title, setTitle] = React.useState(task.title)
      const [body, setBody] = React.useState(task.note || '')
      const [showEnd, setShowEnd] = React.useState(Boolean(task.planEndAt))
      const [draftPath, setDraftPath] = React.useState('')
      const [pickingFile, setPickingFile] = React.useState(false)
      const [draftChildTitle, setDraftChildTitle] = React.useState('')
      const [showAddChild, setShowAddChild] = React.useState(false)
      const [draftCron, setDraftCron] = React.useState(() => legacyCronOf(task.recurrence))
      const savedCronRef = React.useRef(legacyCronOf(task.recurrence))
      React.useEffect(() => {
        const c = legacyCronOf(task.recurrence)
        savedCronRef.current = c
        setDraftCron(c)
      }, [task.id, task.recurrence && task.recurrence.cron, task.recurrence && task.recurrence.freq])
      const childInputRef = React.useRef(null)
      const childrenDetailsRef = React.useRef(null)
      const [previewEntry, setPreviewEntry] = React.useState(null)
      const [error, setError] = React.useState(null)
      const [confirmDelete, setConfirmDelete] = React.useState(false)
      const [position, setPosition] = React.useState({ x: task.x ?? 8, y: task.y ?? 8 })
      const [maxH, setMaxH] = React.useState(null)
      const [labelRows, setLabelRows] = React.useState(() => Object.entries(task.labels || {}))
      const kids = (snapshotState.tasks || []).filter((x) => x.parentId === task.id)
      React.useEffect(() => {
        if (childrenDetailsRef.current && kids.length > 0) childrenDetailsRef.current.open = true
      }, [task.id])
      const parentTask = task.parentId ? (snapshotState.tasks || []).find((x) => x.id === task.parentId) : null
      const ancestorIds = React.useMemo(() => {
        const set = new Set([task.id])
        let pid = task.parentId
        while (pid && !set.has(pid)) {
          set.add(pid)
          const p = (snapshotState.tasks || []).find((x) => x.id === pid)
          pid = p ? p.parentId : null
        }
        return set
      }, [snapshotState.tasks, task.id, task.parentId])
      const mountCandidates = (snapshotState.tasks || []).filter((x) => !x.archived && !x.parentId && !ancestorIds.has(x.id))
      const progRank = { planned: 0, active: 1, done: 2, cancelled: 2 }
      const kidLag = kids.length > 0 && progRank[task.status] < Math.max(...kids.map((c) => progRank[c.status]))
      React.useEffect(() => {
        if (task.planEndAt) setShowEnd(true)
      }, [task.planEndAt])
      function commitLabels(rows) {
        const obj = {}
        for (const [k, v] of rows) {
          const key = String(k).trim().replace(/\s+/g, '_').replace(/[=:,，]/g, '').slice(0, 40)
          if (key) obj[key] = v
        }
        void patch({ labels: obj })
      }
      const labelFocusRef = React.useRef(false)
      const labelsDetailsRef = React.useRef(null)
      const labelsJson = JSON.stringify(task.labels || {})
      React.useEffect(() => {
        if (labelFocusRef.current) return
        setLabelRows((cur) => (JSON.stringify(Object.fromEntries(cur.filter(([k]) => String(k).trim()))) === labelsJson ? cur : Object.entries(task.labels || {})))
      }, [labelsJson])
      const [dragging, setDragging] = React.useState(false)
      const dragRef = React.useRef(null)
      const suppressClickRef = React.useRef(0)
      const cardRef = React.useRef(null)
      const titleRef = React.useRef(null)
      const bodyRef = React.useRef(null)
      const viewBodyRef = React.useRef(null)
      const endRef = React.useRef(null)
      const draftRef = React.useRef(null)
      draftRef.current = {
        mode: textMode,
        title,
        body,
        taskId: task.id,
        taskTitle: task.title,
        taskNote: task.note || '',
        taskRecurrence: task.recurrence || null,
        draftCron,
        onTouched,
      }
      useFocusTrap(cardRef)

      function flushCronDraft(d) {
        if (!d || !d.taskRecurrence) return
        const p = parseCron(d.draftCron)
        if (!p || p.normalized === savedCronRef.current) return
        savedCronRef.current = p.normalized
        const nextAt = nextCronIso(p.normalized)
        const fields = {
          recurrence: {
            cron: p.normalized,
            execSpace: d.taskRecurrence.execSpace || 'current_session',
            autoRun: Boolean(d.taskRecurrence.autoRun),
            lastRunAt: d.taskRecurrence.lastRunAt || null,
          },
        }
        if (nextAt) fields.planStartAt = nextAt
        if (typeof d.onTouched === 'function') d.onTouched()
        void store.update(d.taskId, fields)
      }

      // 收起 / 切换便签时把未提交的文本草稿与 Crontab 草稿落盘，避免丢改。
      React.useEffect(() => () => {
        const d = draftRef.current
        if (!d) return
        flushCronDraft(d)
        if (!d.mode) return
        if (d.mode === 'title') {
          const next = d.title.trim() || t('titlePlaceholder')
          if (next !== d.taskTitle) {
            if (typeof d.onTouched === 'function') d.onTouched()
            void store.update(d.taskId, { title: next })
          }
        } else if (d.body !== d.taskNote) {
          if (typeof d.onTouched === 'function') d.onTouched()
          void store.update(d.taskId, { note: d.body })
        }
      }, [])

      React.useEffect(() => {
        if (!confirmDelete) return undefined
        const handle = setTimeout(() => setConfirmDelete(false), 4000)
        return () => clearTimeout(handle)
      }, [confirmDelete])

      React.useEffect(() => {
        const onKey = (event) => {
          if (event.key !== 'Escape' || previewEntry) return
          commitText()
          flushCronDraft(draftRef.current)
          onClose()
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
      }, [textMode, title, body, draftCron, previewEntry])

      React.useEffect(() => {
        if (textMode === 'title' && titleRef.current) {
          titleRef.current.focus()
          titleRef.current.select()
        }
        if (textMode === 'note' && bodyRef.current) {
          bodyRef.current.focus()
          autosize()
        }
      }, [textMode])

      React.useEffect(() => {
        if (initialTextMode && typeof onConsumeText === 'function') onConsumeText()
      }, [])

      // 展开卡和小卡一样可拖：外部位置变化时同步（拖动中不覆盖）。
      React.useEffect(() => {
        if (dragRef.current === null) setPosition({ x: clampX(task.x ?? 8), y: task.y ?? 8 })
      }, [task.x, task.y, canvasWidth])

      // 矮右栏时限制展开卡高度，内容在卡内滚动，不溢出视口。
      React.useEffect(() => {
        const measure = () => {
          const sc = cardRef.current && cardRef.current.closest('.todo-scroll')
          if (sc) setMaxH(Math.max(160, sc.clientHeight - 16))
        }
        measure()
        window.addEventListener('resize', measure)
        return () => window.removeEventListener('resize', measure)
      }, [])

      // 查看态正文溢出时底部淡出，提示还有内容可滚。
      React.useEffect(() => {
        const body = viewBodyRef.current
        if (!body) return undefined
        const sync = () => {
          const overflowing = body.scrollHeight > body.clientHeight + 2
          const atEnd = body.scrollTop + body.clientHeight >= body.scrollHeight - 2
          body.classList.toggle('can-scroll', overflowing && !atEnd)
        }
        body.addEventListener('scroll', sync, { passive: true })
        sync()
        return () => body.removeEventListener('scroll', sync)
      }, [task.note, textMode])

      function clampX(x) {
        const w = cardRef.current ? cardRef.current.offsetWidth : 340
        return Math.max(8, Math.min(x, Math.max(8, canvasWidth - w - 8)))
      }
      function isControl(event) {
        return Boolean(event.target.closest('button, input, textarea, select, summary, label, a, details'))
      }
      function handlePointerDown(event) {
        if (modal || event.button !== 0 || isControl(event)) return
        const node = cardRef.current
        if (!node) return
        dragRef.current = {
          pointerId: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          origX: position.x,
          origY: position.y,
          moved: false,
        }
        // 不在这里捕获指针 / preventDefault：否则 click、dblclick 会被重定向到卡根，
        // 双击编辑失效、单击误触「点空白收起」。越过拖动阈值后才捕获。
      }
      function handlePointerMove(event) {
        const drag = dragRef.current
        if (!drag || drag.pointerId !== event.pointerId) return
        const z = modal ? 1 : (zoom || 1)
        const dx = (event.clientX - drag.startX) / z
        const dy = (event.clientY - drag.startY) / z
        if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > 5) {
          drag.moved = true
          setDragging(true)
          const node = cardRef.current
          if (node) {
            try { node.setPointerCapture(event.pointerId) } catch { /* 捕获失败不阻塞拖动 */ }
          }
        }
        if (!drag.moved) return
        setPosition({ x: clampX(drag.origX + dx), y: Math.max(8, drag.origY + dy) })
      }
      function handlePointerUp(event) {
        const drag = dragRef.current
        if (!drag || drag.pointerId !== event.pointerId) return
        dragRef.current = null
        if (!drag.moved) return
        setDragging(false)
        suppressClickRef.current = Date.now()
        const z = modal ? 1 : (zoom || 1)
        const x = clampX(drag.origX + (event.clientX - drag.startX) / z)
        const y = Math.max(8, drag.origY + (event.clientY - drag.startY) / z)
        void store.update(task.id, { x, y })
      }
      function handlePointerCancel(event) {
        const drag = dragRef.current
        if (!drag || drag.pointerId !== event.pointerId) return
        dragRef.current = null
        if (!drag.moved) return
        setDragging(false)
        setPosition({ x: clampX(task.x ?? 8), y: task.y ?? 8 })
      }

      function reducedMotion() {
        return typeof window !== 'undefined' && window.matchMedia
          && window.matchMedia('(prefers-reduced-motion: reduce)').matches
      }
      /** 小卡矩形（canvas 坐标 + 滚动偏移），供展开/收回形变对齐。 */
      function noteRect() {
        const node = cardRef.current
        const canvas = node && node.parentElement
        if (!canvas) return null
        const z = modal ? 1 : (zoom || 1)
        const r = canvas.getBoundingClientRect()
        return { left: r.left + (task.x ?? 8) * z, top: r.top + (task.y ?? 8) * z, width: NOTE_W * z, height: NOTE_H * z }
      }
      // 入场：从小卡矩形“长大”到展开卡（FLIP），观感是同一张纸。
      React.useEffect(() => {
        const node = cardRef.current
        if (modal || !node || reducedMotion()) return undefined
        const from = noteRect()
        const to = node.getBoundingClientRect()
        if (!from || !to.width || !to.height) return undefined
        const z = zoom || 1
        const dx = (from.left - to.left) / z
        const dy = (from.top - to.top) / z
        node.style.transformOrigin = 'top left'
        node.style.transform = `translate(${dx}px, ${dy}px) scale(${from.width / to.width}, ${from.height / to.height})`
        node.style.opacity = '0.5'
        const raf = requestAnimationFrame(() => {
          node.style.transition = 'transform .22s cubic-bezier(.2,.8,.2,1), opacity .22s ease'
          node.style.transform = 'translate(0px, 0px) scale(1, 1)'
          node.style.opacity = '1'
        })
        const timer = setTimeout(() => {
          node.style.transition = ''
          node.style.transform = ''
          node.style.opacity = ''
        }, 260)
        return () => { cancelAnimationFrame(raf); clearTimeout(timer) }
      }, [])
      // 收回：缩回小卡矩形后通知父级卸载。
      React.useEffect(() => {
        if (!closing) return undefined
        if (modal) { onExited(); return undefined }
        const node = cardRef.current
        if (!node || reducedMotion()) { onExited(); return undefined }
        const from = node.getBoundingClientRect()
        const to = noteRect()
        if (!to || !from.width || !from.height) { onExited(); return undefined }
        const dx = to.left - from.left
        const dy = to.top - from.top
        node.style.transformOrigin = 'top left'
        node.style.transition = 'transform .18s cubic-bezier(.4,0,.6,1), opacity .08s ease .19s'
        node.style.transform = `translate(${dx}px, ${dy}px) scale(${to.width / from.width}, ${to.height / from.height})`
        node.style.opacity = '0'
        const t1 = setTimeout(() => { if (onHandoff) onHandoff() }, 190)
        const t2 = setTimeout(onExited, 280)
        return () => { clearTimeout(t1); clearTimeout(t2) }
      }, [closing])
      function autosize() {
        const node = bodyRef.current
        if (!node) return
        node.style.height = 'auto'
        node.style.height = `${Math.min(240, Math.max(88, node.scrollHeight))}px`
      }

      const [conflictState, setConflictState] = React.useState(null)

      /** 控件即改即存：纸色 / 时间 / 状态 / 工作区 / 附件 / 依赖 / 周期（带乐观锁冲突检测）。 */
      async function patch(fields, opts = {}) {
        const updateOpts = opts.force ? { force: true } : { baseUpdatedAt: task.updatedAt }
        const result = await store.update(task.id, fields, updateOpts)
        if (!result.ok) {
          if (result.code === 'CONFLICT') {
            setConflictState({ fields, serverTask: result.serverTask || null })
            setError(null)
          } else {
            setError(requestErrorText(t, result))
          }
        } else {
          setConflictState(null)
          setError(null)
          if (typeof onTouched === 'function') onTouched()
          if (result.data && result.data.recurred && typeof onChanged === 'function') {
            const nextWhen = result.data.task.planStartAt || result.data.task.planEndAt
            onChanged(t('recurAdvanced', { when: nextWhen ? formatWhen(nextWhen) : '—' }))
          }
          if (result.data && Array.isArray(result.data.unlockedIds) && result.data.unlockedIds.length > 0 && typeof onUnlocked === 'function') {
            onUnlocked(result.data.unlockedIds, result.data.autoDispatchIds || [])
          }
        }
        return result.ok
      }

      /** 剪贴板图片直接粘贴为本卡附件（Ctrl+V 截屏即存即挂）。 */
      function handlePaste(event) {
        const items = event.clipboardData && event.clipboardData.items
        if (!items) return
        let imgItem = null
        for (let i = 0; i < items.length; i += 1) {
          if (items[i] && items[i].kind === 'file' && /^image\/(png|jpeg|jpg|webp|gif)$/i.test(items[i].type)) {
            imgItem = items[i]
            break
          }
        }
        if (!imgItem) return
        const file = imgItem.getAsFile()
        if (!file) return
        event.preventDefault()
        const reader = new FileReader()
        reader.onload = () => {
          const dataUrl = typeof reader.result === 'string' ? reader.result : ''
          if (!dataUrl) return
          void store.pasteImage({ dataUrl, name: file.name || '' }).then((res) => {
            if (!res.ok || !res.data || !res.data.path) {
              setError(requestErrorText(t, res))
              return
            }
            void patch({ addAttachments: [res.data.path] }).then((ok) => {
              if (ok && typeof onChanged === 'function') onChanged(t('pasteImageOk', { name: res.data.name || res.data.path }))
            })
          })
        }
        reader.readAsDataURL(file)
      }

      /** 提交当前文本草稿并回到查看态；与现值相同则不算修改。 */
      function commitText() {
        const d = draftRef.current
        if (!d || !d.mode) return
        const mode = d.mode
        setTextMode(null)
        if (mode === 'title') {
          const next = d.title.trim() || t('titlePlaceholder')
          if (next !== task.title) void patch({ title: next })
        } else if (d.body !== (task.note || '')) {
          void patch({ note: d.body })
        }
      }

      function collapse() {
        commitText()
        flushCronDraft(draftRef.current)
        onClose()
      }

      /** 空白区域 = 非控件、非文本展示区；点它收回小卡面。 */
      function isBlank(event) {
        return !event.target.closest('button, input, textarea, select, summary, label, a, .todo-textview, .todo-md-cb')
      }

      async function addSubtask() {
        const nextTitle = draftChildTitle.trim()
        if (!nextTitle) return
        setDraftChildTitle('')
        const result = await store.create({
          title: nextTitle,
          note: '',
          parentId: task.id,
          status: task.status,
          workspaceId: task.workspaceId || undefined,
          sessionId: task.sessionId || currentSessionId || undefined,
          color: task.color || 'cream',
        })
        if (!result.ok) setError(requestErrorText(t, result))
        else if (typeof onTouched === 'function') onTouched()
      }

      async function mountSubtask(childId) {
        if (!childId) return
        const result = await store.update(childId, { parentId: task.id })
        if (!result.ok) setError(requestErrorText(t, result))
        else if (typeof onTouched === 'function') onTouched()
      }

      async function detachSubtask(childId) {
        const result = await store.update(childId, { parentId: null })
        if (!result.ok) setError(requestErrorText(t, result))
        else if (typeof onTouched === 'function') onTouched()
      }

      async function remove() {
        if (!confirmDelete) {
          setConfirmDelete(true)
          return
        }
        onRemove(task.id)
      }

      function addAttachment() {
        const raw = draftPath.trim()
        if (!raw) return
        const separator = raw.indexOf('::')
        const name = separator > 0 ? raw.slice(0, separator).trim() : ''
        const path = separator > 0 ? raw.slice(separator + 2).trim() : raw
        if (!path) return
        setDraftPath('')
        void patch({ addAttachments: [{ name, path }] })
      }

      async function pickLocalFiles() {
        if (pickingFile) return
        setPickingFile(true)
        const result = await store.pickFile({ workspaceId: task.workspaceId || undefined })
        setPickingFile(false)
        if (!result.ok) {
          setError(requestErrorText(t, result))
          return
        }
        const paths = Array.isArray(result.data && result.data.paths) ? result.data.paths : []
        if (paths.length > 0) {
          void patch({ addAttachments: paths.map((path) => ({ path })) })
        }
      }

      function handleDropAttachment(event) {
        const bridge = typeof globalThis !== 'undefined' ? globalThis.__DSH_HOST_PATHS__ : null
        const files = event.dataTransfer && event.dataTransfer.files
        if (!bridge || typeof bridge.pathFor !== 'function' || !files || files.length === 0) return
        const paths = []
        for (const file of files) {
          try {
            const p = bridge.pathFor(file)
            if (typeof p === 'string' && p.trim()) paths.push(p.trim())
          } catch { /* ignore */ }
        }
        if (paths.length === 0) return
        event.preventDefault()
        event.stopPropagation()
        void patch({ addAttachments: paths.map((path) => ({ path })) })
      }

      const attachments = task.attachments || []
      async function openAttachment(entry) {
        const result = await store.open(entry.path)
        if (!result.ok) setError(requestErrorText(t, result))
      }
      const attachmentsRows = attachments.map((entry) => h('li', {
        key: entry.id,
        className: 'todo-attach openable',
        role: 'button',
        tabIndex: 0,
        title: t('openAttachment'),
        onClick: () => { void openAttachment(entry) },
        onKeyDown: (event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            void openAttachment(entry)
          }
        },
      },
        entry.kind !== 'link' && !/^https?:\/\//i.test(entry.path) && isImagePath(entry.path) ? h(AttachmentThumb, { store, entry, onPreview: setPreviewEntry }) : null,
        h('span', { className: 'todo-attach-name' }, entry.name || entry.path),
        h('span', { className: 'todo-attach-path' }, entry.path),
        entry.missing ? h('span', { className: 'todo-attach-warn' }, t('missingFile')) : null,
        (entry.kind !== 'link' && !/^https?:\/\//i.test(entry.path) && (isImagePath(entry.path) || isMdPath(entry.path) || isTxtPath(entry.path)))
          ? h('button', {
            type: 'button',
            className: 'todo-attach-remove',
            onClick: (event) => { event.stopPropagation(); setPreviewEntry(entry) },
          }, t('preview'))
          : null,
        h('button', {
          type: 'button',
          className: 'todo-attach-remove',
          onClick: (event) => { event.stopPropagation(); void patch({ removeAttachments: [entry.id] }) },
        }, t('remove'))))

      const start = toLocalInput(task.planStartAt)
      const end = toLocalInput(task.planEndAt)

      function latestTask() {
        const d = draftRef.current
        if (!d || !d.mode) return task
        if (d.mode === 'title') return { ...task, title: d.title.trim() || task.title }
        if (d.mode === 'note') return { ...task, note: d.body }
        return task
      }

      return h('div', {
        ref: cardRef,
        className: 'todo-editor' + (task.recurrence ? ' recurring' + (isRecurrenceEnded(task) ? ' ended' : (task.recurrence.autoRun ? ' auto' : '')) : '') + (dragging ? ' dragging' : '') + (closing ? ' closing' : ''),
        role: 'dialog',
        'aria-label': t('edit'),
        style: modal
          ? { position: 'relative', left: 'auto', top: 'auto', width: 'min(440px, calc(100vw - 48px))', maxHeight: 'min(82vh, 680px)', overflow: 'auto', '--todo-paper': `var(--todo-paper-${PAPER[task.color] ? task.color : 'cream'})` }
          : { left: `${position.x}px`, top: `${position.y}px`, maxHeight: maxH ? `${maxH}px` : undefined, '--todo-paper': `var(--todo-paper-${PAPER[task.color] ? task.color : 'cream'})` },
        onPointerDown: (event) => { event.stopPropagation(); handlePointerDown(event) },
        onPointerMove: handlePointerMove,
        onPointerUp: handlePointerUp,
        onPointerCancel: handlePointerCancel,
        onContextMenu: (event) => { if (onContextMenu) onContextMenu(event) },
        onPaste: handlePaste,
        onClick: (event) => {
          if (Date.now() - suppressClickRef.current < 300) return
          if (isBlank(event)) collapse()
        },
      },
        h('button', {
          type: 'button',
          className: 'todo-editor-pin',
          title: task.pinned ? t('unpinNote') : t('pinNote'),
          'aria-label': task.pinned ? t('unpinNote') : t('pinNote'),
          'aria-pressed': task.pinned ? 'true' : 'false',
          onClick: () => { void patch({ pinned: !task.pinned }) },
        }, h(PinTackIcon, { size: 13, filled: Boolean(task.pinned) })),
        h('button', {
          type: 'button',
          className: 'todo-collapse',
          title: t('collapse'),
          'aria-label': t('collapse'),
          onClick: collapse,
        }, h(CollapseIcon)),
        h('div', { className: 'todo-editor-body' },
        parentTask ? h('div', { className: 'todo-parent-bar' },
          h('button', {
            type: 'button',
            className: 'todo-parent-jump',
            title: parentTask.title,
            onClick: () => { if (onOpenChild) onOpenChild(parentTask.id) },
          }, `↳ ${t('parentBack', { title: parentTask.title || t('titlePlaceholder') })}`),
          h('button', {
            type: 'button',
            className: 'todo-time-clear',
            title: t('detachSubtaskTip'),
            onClick: () => { void patch({ parentId: null }) },
          }, t('detachSubtask'))) : null,
        textMode === 'title'
          ? h('input', {
            ref: titleRef,
            className: 'title',
            value: title,
            maxLength: 200,
            placeholder: t('titlePlaceholder'),
            'aria-label': t('titleField'),
            onChange: (event) => setTitle(event.target.value),
            onBlur: commitText,
            onKeyDown: (event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                commitText()
              }
            },
          })
          : h('h2', {
            className: 'todo-textview todo-view-title',
            title: t('dblEdit'),
            onDoubleClick: () => {
              if (Date.now() - suppressClickRef.current < 300) return
              setTitle(task.title)
              setTextMode('title')
            },
          }, highlightNodes(task.title || t('titlePlaceholder'), query, `et-${task.id}`)),
        textMode === 'note'
          ? h('textarea', {
            ref: bodyRef,
            value: body,
            maxLength: 4000,
            placeholder: t('bodyPlaceholder'),
            'aria-label': t('noteField'),
            onChange: (event) => { setBody(event.target.value); autosize() },
            onBlur: commitText,
            onKeyDown: (event) => {
              if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                event.preventDefault()
                commitText()
              }
            },
          })
          : h('div', {
            ref: viewBodyRef,
            className: 'todo-textview todo-view-body',
            title: t('dblEdit'),
            onDoubleClick: () => {
              if (Date.now() - suppressClickRef.current < 300) return
              setBody(task.note || '')
              setTextMode('note')
            },
          }, task.note ? renderMarkdown(task.note, query, `eb-${task.id}`, (lineIdx) => {
            const next = toggleChecklistLine(task.note || '', lineIdx)
            if (next !== (task.note || '')) void patch({ note: next })
          }) : h('span', { className: 'todo-empty-hint' }, t('emptyBodyHint'))),
        h('div', { className: 'todo-editor-row' },
          h('span', { className: 'label' }, t('paperColor')),
          h('div', { className: 'todo-palette', role: 'group', 'aria-label': t('paperColor') },
            ...PAPER_ORDER.map((id) => h('button', {
              key: id,
              type: 'button',
              className: 'todo-swatch',
              style: { '--swatch': `var(--todo-paper-${id})` },
              'aria-label': t('color' + id.charAt(0).toUpperCase() + id.slice(1)),
              'aria-pressed': (task.color || 'cream') === id ? 'true' : 'false',
              title: t('color' + id.charAt(0).toUpperCase() + id.slice(1)),
              onClick: () => { void patch({ color: id }) },
            })))),
        h('div', { className: 'todo-time-row' },
          h('div', { className: 'todo-field' },
            h('span', null, t('planStartField')),
            h(DateTimePicker, {
              value: start,
              t,
              ariaLabel: t('planStartField'),
              onChange: (nextVal) => { void patch({ planStartAt: fromLocalInput(nextVal) }) },
            })),
          h('div', { className: 'todo-field todo-end-field' },
            h('div', { className: 'todo-field-head' },
              h('span', null, t('planEndField')),
              showEnd
                ? h('button', {
                    type: 'button',
                    className: 'todo-time-clear',
                    onClick: () => {
                      setShowEnd(false)
                      void patch({ planEndAt: null })
                    },
                  }, t('clearTime'))
                : null),
            showEnd
              ? h(DateTimePicker, {
                  inputRef: endRef,
                  value: end,
                  t,
                  ariaLabel: t('planEndField'),
                  onChange: (nextVal) => { void patch({ planEndAt: fromLocalInput(nextVal) }) },
                })
              : h('button', {
                  type: 'button',
                  className: 'todo-add-end',
                  onClick: () => {
                    setShowEnd(true)
                    requestAnimationFrame(() => {
                      if (endRef.current) endRef.current.focus()
                    })
                  },
                }, t('addEnd')))),
        h('p', { className: 'todo-time-hint' }, task.recurrence ? t('recurTimeHint') : t('timeOptionalHint')),
        (task.planStartAt && task.planEndAt && new Date(task.planEndAt) < new Date(task.planStartAt))
          ? h('p', { className: 'todo-invalid' }, t('timeWarning'))
          : null,
        (() => {
          const rec = task.recurrence || null
          const linkedLabel = task.sessionId ? resolveSessionLabel(task.sessionId, sessionsCatalog) : ''
          const parsedCron = parseCron(draftCron)
          const updateRec = (changes) => {
            if (!changes) {
              savedCronRef.current = ''
              setDraftCron('')
              void patch({ recurrence: null })
              return
            }
            const effectiveCron = (parsedCron && parsedCron.normalized) || (rec && rec.cron) || '0 9 * * *'
            const next = {
              cron: effectiveCron,
              execSpace: (rec && rec.execSpace) || 'current_session',
              autoRun: Boolean(rec && rec.autoRun),
              lastRunAt: (rec && rec.lastRunAt) || null,
              ...changes,
            }
            const cronChanged = next.cron !== savedCronRef.current
            savedCronRef.current = next.cron
            const fields = { recurrence: next }
            if (cronChanged) {
              const nextAt = nextCronIso(next.cron)
              if (nextAt) {
                const endMs = task.planEndAt ? new Date(task.planEndAt).getTime() : NaN
                fields.planStartAt = (!Number.isNaN(endMs) && new Date(nextAt).getTime() > endMs) ? null : nextAt
              }
            }
            void patch(fields)
          }
          if (!rec) {
            return h('div', { className: 'todo-field' },
              h('button', {
                type: 'button',
                className: 'todo-add-end',
                onClick: () => {
                  const defCron = '0 9 * * *'
                  savedCronRef.current = defCron
                  setDraftCron(defCron)
                  const nextAt = nextCronIso(defCron)
                  const fields = { recurrence: { cron: defCron, execSpace: 'current_session', autoRun: false, lastRunAt: null } }
                  if (!task.planStartAt && !task.planEndAt && nextAt) fields.planStartAt = nextAt
                  void patch(fields)
                },
              }, t('addRecur')))
          }
          const previewNext = parsedCron
            ? (parsedCron.normalized === rec.cron ? task.planStartAt : nextCronIso(parsedCron.normalized))
            : null
          const recurEnded = parsedCron && parsedCron.normalized === rec.cron && isRecurrenceEnded(task)
          const commitCron = (notify = false) => {
            const p = parseCron(draftCron)
            if (!p) return
            if (p.normalized !== savedCronRef.current) {
              savedCronRef.current = p.normalized
              setDraftCron(p.normalized)
              const nextAt = nextCronIso(p.normalized)
              const fields = {
                recurrence: {
                  cron: p.normalized,
                  execSpace: rec.execSpace || 'current_session',
                  autoRun: Boolean(rec.autoRun),
                  lastRunAt: rec.lastRunAt || null,
                },
              }
              if (nextAt) {
                const endMs = task.planEndAt ? new Date(task.planEndAt).getTime() : NaN
                fields.planStartAt = (!Number.isNaN(endMs) && new Date(nextAt).getTime() > endMs) ? null : nextAt
              }
              void patch(fields).then((ok) => {
                if (ok && notify && typeof onChanged === 'function') onChanged(t('saved'))
              })
            }
          }
          return h('div', { className: 'todo-field' },
            h('div', { className: 'todo-field-head' },
              h('span', null, t('recurField')),
              h('button', {
                type: 'button',
                className: 'todo-time-clear',
                onClick: () => updateRec(null),
              }, t('clearTime'))),
            h('div', { className: 'todo-recur-box' },
              h('input', {
                className: 'todo-recur-cron' + (!parsedCron ? ' bad' : ''),
                value: draftCron,
                maxLength: 80,
                placeholder: t('recurCronPh'),
                'aria-label': t('recurField'),
                onChange: (event) => setDraftCron(event.target.value),
                onBlur: () => commitCron(false),
                onKeyDown: (event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    commitCron(true)
                    event.currentTarget.blur()
                  }
                },
              }),
              h('p', { className: 'todo-recur-meta' + (!parsedCron ? ' bad' : '') },
                parsedCron
                  ? [
                    recurEnded ? t('recurEnded') : (previewNext ? t('recurNext', { when: formatWhen(previewNext) }) : ''),
                    describeCron(parsedCron.normalized, t),
                    task.planEndAt ? t('recurEndAt', { when: formatWhen(task.planEndAt) }) : t('recurNoEnd'),
                  ].filter(Boolean).join(' · ')
                  : t('recurCronInvalid')),
              h('div', { className: 'todo-recur-bar' },
                h('div', { className: 'todo-exec-seg', role: 'group', 'aria-label': t('recurExecSpace') },
                  h('button', {
                    type: 'button',
                    title: task.sessionId ? t('recurExecCurrentHint', { name: linkedLabel }) : t('recurExecCurrentUnset'),
                    'aria-pressed': rec.execSpace !== 'new_session' ? 'true' : 'false',
                    onClick: () => updateRec({ execSpace: 'current_session' }),
                  }, t('recurExecCurrent')),
                  h('button', {
                    type: 'button',
                    title: t('recurExecNewHint'),
                    'aria-pressed': rec.execSpace === 'new_session' ? 'true' : 'false',
                    onClick: () => updateRec({ execSpace: 'new_session' }),
                  }, t('recurExecNew'))),
                h('div', { className: 'todo-recur-right' },
                  onRunExecSpace ? h('button', {
                    type: 'button',
                    className: 'todo-recur-run',
                    title: `${t('recurRunNow')} (${rec.execSpace === 'new_session' ? t('recurExecNew') : t('recurExecCurrent')})`,
                    onClick: () => {
                      commitCron(false)
                      const p = parseCron(draftCron)
                      const nextTask = p
                        ? { ...latestTask(), recurrence: { ...rec, cron: p.normalized } }
                        : latestTask()
                      void onRunExecSpace(nextTask)
                    },
                  }, t('recurRunNow')) : null,
                  h('label', { className: 'todo-recur-check', title: t('recurAutoRunHint') },
                    h('input', {
                      type: 'checkbox',
                      checked: Boolean(rec.autoRun),
                      onChange: (event) => updateRec({ autoRun: event.target.checked }),
                    }),
                    t('recurAutoRun')),
                  !isRecurrenceEnded(task) ? h('button', {
                    type: 'button',
                    className: 'todo-recur-run',
                    onClick: () => updateRec({ paused: !rec.paused }),
                  }, rec.paused ? t('ctxResumeRecurrence') : t('ctxPauseRecurrence')) : null)),
              Array.isArray(rec.history) && rec.history.length > 0 ? h('details', { className: 'todo-details', style: { marginTop: '6px' } },
                h('summary', { className: 'todo-details-head' },
                  h('span', null, `${t('recurHistoryTitle')} · ${rec.history.length}`)),
                h('ul', { className: 'todo-recur-hist-list', style: { marginTop: '4px' } },
                  ...[...rec.history].reverse().slice(0, 8).map((entry, idx) => {
                    const sLabel = entry.sessionId ? resolveSessionLabel(entry.sessionId, sessionsCatalog) : ''
                    return h('li', { key: `${entry.at}-${idx}`, className: 'todo-recur-hist-item' },
                      h('i', { className: 'dot' + (entry.status === 'error' ? ' err' : ''), 'aria-hidden': true }),
                      h('span', { className: 'ts' }, formatWhen(entry.at)),
                      entry.sessionId && onJumpSession
                        ? h('button', {
                          type: 'button',
                          title: sLabel || entry.sessionId,
                          onClick: () => onJumpSession(entry.sessionId),
                        }, sLabel || entry.sessionId)
                        : null)
                  }))) : null))
        })(),
        !task.recurrence ? h('div', { className: 'todo-status-row', role: 'group', 'aria-label': t('statusField') },
          ...STATUSES.map((value) => h('button', {
            key: value,
            type: 'button',
            className: 'todo-status-btn',
            'data-status': value,
            'aria-pressed': task.status === value ? 'true' : 'false',
            onClick: () => { void patch({ status: value }) },
          }, h('i', { className: 'dot' }), t('status' + value.charAt(0).toUpperCase() + value.slice(1))))) : null,
        h('details', { ref: childrenDetailsRef, className: 'todo-details' },
          h('summary', { className: 'todo-details-head' },
            h('span', null, kids.length > 0
              ? `${t('childrenField')} · ${kids.filter((c) => c.status === 'done' || c.status === 'cancelled').length}/${kids.length}`
              : t('childrenField')),
            h('button', {
              type: 'button',
              className: 'todo-label-plus',
              title: t('addSubtask'),
              'aria-label': t('addSubtask'),
              onClick: (event) => {
                event.preventDefault()
                event.stopPropagation()
                if (childrenDetailsRef.current) childrenDetailsRef.current.open = true
                setShowAddChild(true)
                requestAnimationFrame(() => { if (childInputRef.current) childInputRef.current.focus() })
              },
            }, h('svg', { width: 11, height: 11, viewBox: '0 0 11 11', fill: 'currentColor', 'aria-hidden': true },
              h('rect', { x: 5, y: 1, width: 1, height: 9 }),
              h('rect', { x: 1, y: 5, width: 9, height: 1 })))),
          kids.length > 0 ? h('div', { className: 'todo-children' },
            ...kids.map((c) => {
              const cap = c.status.charAt(0).toUpperCase() + c.status.slice(1)
              return h('div', { key: c.id, className: 'todo-child-item' },
                h('button', {
                  type: 'button',
                  className: 'todo-child-row',
                  'data-status': c.status,
                  title: `${t('status' + cap)} · ${c.title || t('titlePlaceholder')}`,
                  onClick: () => { if (onOpenChild) onOpenChild(c.id) },
                },
                  h('span', { className: 'todo-child-tag' }, t('statusShort' + cap)),
                  h('span', { className: 't' }, c.title || t('titlePlaceholder'))),
                h('button', {
                  type: 'button',
                  className: 'todo-child-detach',
                  title: t('detachSubtaskTip'),
                  'aria-label': t('detachSubtask'),
                  onClick: (event) => { event.stopPropagation(); void detachSubtask(c.id) },
                }, '×'))
            })) : null,
          (showAddChild || kids.length === 0) ? h('div', { className: 'todo-child-add' },
            h('input', {
              ref: childInputRef,
              value: draftChildTitle,
              maxLength: 200,
              placeholder: t('subtaskPh'),
              'aria-label': t('addSubtask'),
              onChange: (event) => setDraftChildTitle(event.target.value),
              onKeyDown: (event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  void addSubtask()
                }
              },
            }),
            mountCandidates.length > 0 ? h('select', {
              value: '',
              'aria-label': t('mountSubtask'),
              onChange: (event) => {
                const picked = event.target.value
                event.target.value = ''
                if (picked) void mountSubtask(picked)
              },
            },
              h('option', { value: '' }, t('mountSubtask')),
              ...mountCandidates.slice(0, 30).map((cand) => h('option', { key: cand.id, value: cand.id }, cand.title || t('titlePlaceholder')))) : null) : null,
          kidLag ? h('p', { className: 'todo-setting-desc', style: { color: '#a4643c', margin: '6px 0 0' } }, t('childLag')) : null),
        h('details', { ref: labelsDetailsRef, className: 'todo-details' },
          h('summary', { className: 'todo-details-head' },
            h('span', null, t('labelsField')),
            h('button', {
              type: 'button',
              className: 'todo-label-plus',
              title: t('labelAdd'),
              'aria-label': t('labelAdd'),
              onClick: (event) => {
                event.preventDefault()
                event.stopPropagation()
                setLabelRows((rows) => rows.concat([['', '']]))
              },
            }, h('svg', { width: 11, height: 11, viewBox: '0 0 11 11', fill: 'currentColor', 'aria-hidden': true },
              h('rect', { x: 5, y: 1, width: 1, height: 9 }),
              h('rect', { x: 1, y: 5, width: 9, height: 1 })))),
          h('p', { className: 'todo-setting-desc', style: { margin: '0 0 6px' } }, t('labelsHint')),
          h('div', { className: 'todo-labelrows' },
            ...labelRows.map(([k, v], i) => h('div', { key: i, className: 'todo-labelrow' },
              h(LabelCombo, {
                className: 'k', value: k, placeholder: t('labelKeyPh'), ariaLabel: t('labelKeyPh'),
                options: Object.keys(snapshotState.config.labelDefs || {}),
                onChange: (val) => { const rows = labelRows.slice(); rows[i] = [val, v]; setLabelRows(rows) },
                onSelect: (val) => { const rows = labelRows.slice(); rows[i] = [val, v]; setLabelRows(rows); commitLabels(rows) },
                onFocus: () => { labelFocusRef.current = true },
                onBlur: () => { labelFocusRef.current = false; commitLabels(labelRows) },
              }),
              h(LabelCombo, {
                className: 'v', value: v, placeholder: t('labelValuePh'), ariaLabel: t('labelValuePh'),
                options: (snapshotState.config.labelDefs || {})[k] || [],
                onChange: (val) => { const rows = labelRows.slice(); rows[i] = [k, val]; setLabelRows(rows) },
                onSelect: (val) => { const rows = labelRows.slice(); rows[i] = [k, val]; setLabelRows(rows); commitLabels(rows) },
                onFocus: () => { labelFocusRef.current = true },
                onBlur: () => { labelFocusRef.current = false; commitLabels(labelRows) },
              }),
              h('button', { type: 'button', className: 'todo-mini danger', onClick: () => { const rows = labelRows.filter((_, j) => j !== i); setLabelRows(rows); commitLabels(rows) } }, t('labelRemove')))))),
        h('details', { className: 'todo-details' },
          h('summary', null, t('moreFields')),
          (() => {
            const allTasks = snapshotState.tasks || []
            const depIds = Array.isArray(task.blockedBy) ? task.blockedBy : []
            const depTasks = depIds.map((id) => allTasks.find((x) => x.id === id)).filter(Boolean)
            const blockedMe = new Set([task.id])
            let grew = true
            while (grew) {
              grew = false
              for (const candidate of allTasks) {
                if (Array.isArray(candidate.blockedBy) && candidate.blockedBy.some((bid) => blockedMe.has(bid)) && !blockedMe.has(candidate.id)) {
                  blockedMe.add(candidate.id)
                  grew = true
                }
              }
            }
            const depCandidates = allTasks.filter((x) => !x.archived && !blockedMe.has(x.id) && !depIds.includes(x.id))
            return h('div', { className: 'todo-field', style: { marginBottom: '7px' } },
              h('span', null, depIds.length > 0 ? `${t('depsField')} · ${depIds.length}` : t('depsField')),
              depTasks.length > 0 ? h('div', { className: 'todo-children', style: { marginBottom: '4px' } },
                ...depTasks.map((b) => {
                  const cap = b.status.charAt(0).toUpperCase() + b.status.slice(1)
                  return h('div', { key: b.id, className: 'todo-child-item' },
                    h('button', {
                      type: 'button',
                      className: 'todo-child-row',
                      'data-status': b.status,
                      title: `${t('status' + cap)} · ${b.title || t('titlePlaceholder')}`,
                      onClick: () => { if (onOpenChild) onOpenChild(b.id) },
                    },
                      h('span', { className: 'todo-child-tag' }, t('statusShort' + cap)),
                      h('span', { className: 't' }, b.title || t('titlePlaceholder'))),
                    h('button', {
                      type: 'button',
                      className: 'todo-child-detach',
                      title: t('depRemove'),
                      'aria-label': t('depRemove'),
                      onClick: (event) => {
                        event.stopPropagation()
                        void patch({ blockedBy: depIds.filter((id) => id !== b.id) })
                      },
                    }, '×'))
                })) : null,
              depCandidates.length > 0 ? h('select', {
                value: '',
                'aria-label': t('depAddPh'),
                onChange: (event) => {
                  const picked = event.target.value
                  event.target.value = ''
                  if (picked) void patch({ blockedBy: depIds.concat(picked) })
                },
              },
                h('option', { value: '' }, t('depAddPh')),
                ...depCandidates.slice(0, 30).map((cand) => h('option', { key: cand.id, value: cand.id }, cand.title || t('titlePlaceholder')))) : null,
              depIds.length > 0 ? h('label', { className: 'todo-recur-check', style: { marginTop: '5px' } },
                h('input', {
                  type: 'checkbox',
                  checked: Boolean(task.autoDispatchOnUnlock),
                  onChange: (event) => { void patch({ autoDispatchOnUnlock: event.target.checked }) },
                }),
                t('autoDispatchUnlock')) : null)
          })(),
          (() => {
            const wsInfo = resolveWorkspaceInfo(task.workspaceId, snapshotState.workspaces || [], snapshotState.remoteWorkspaces || [], t)
            const selectVal = wsInfo && wsInfo.localId ? wsInfo.localId : (task.workspaceId || '')
            const needsFallbackOpt = Boolean(task.workspaceId && (!wsInfo || !wsInfo.localId))
            return h('label', { className: 'todo-field', style: { marginBottom: '7px' } },
              h('span', null, t('workspaceField')),
              h('select', {
                value: selectVal,
                'aria-label': t('workspaceField'),
                onChange: (event) => { void patch({ workspaceId: event.target.value || null }) },
              },
                h('option', { value: '' }, t('unlinked')),
                ...(snapshotState.workspaces || []).map((item) => h('option', { key: item.id, value: item.id }, item.title || item.path || item.id)),
                needsFallbackOpt
                  ? h('option', { value: task.workspaceId }, wsInfo ? wsInfo.title : t('removedWorkspace'))
                  : null))
          })(),
          h('label', { className: 'todo-field', style: { marginBottom: '7px' } },
            h('span', null, t('sessionField')),
            h('select', {
              value: task.sessionId || '',
              'aria-label': t('sessionField'),
              onChange: (event) => { void patch({ sessionId: event.target.value || null }) },
            },
              h('option', { value: '' }, t('sessionUnlinked')),
              ...((sessionsCatalog && sessionsCatalog.items) || []).map((item) => h('option', {
                key: item.id,
                value: item.id,
              }, item.id === currentSessionId ? `${item.displayTitle} (${t('sessionCurrentTag')})` : item.displayTitle)),
              currentSessionId && !((sessionsCatalog && sessionsCatalog.items) || []).some((item) => item.id === currentSessionId)
                ? h('option', { value: currentSessionId }, `${shortSessionId(currentSessionId)} (${t('sessionCurrentTag')})`)
                : null,
              task.sessionId
                && task.sessionId !== currentSessionId
                && !((sessionsCatalog && sessionsCatalog.items) || []).some((item) => item.id === task.sessionId)
                ? h('option', { value: task.sessionId }, shortSessionId(task.sessionId))
                : null)),
          h('div', {
            className: 'todo-field',
            onDragOver: (event) => {
              if (typeof globalThis !== 'undefined' && globalThis.__DSH_HOST_PATHS__) event.preventDefault()
            },
            onDrop: handleDropAttachment,
          },
            h('div', { className: 'todo-field-head' },
              h('span', null, t('attachmentsField')),
              h('button', {
                type: 'button',
                className: 'todo-time-clear',
                disabled: pickingFile,
                onClick: () => { void pickLocalFiles() },
              }, pickingFile ? t('pickingFile') : t('pickLocalFile'))),
            attachmentsRows.length > 0 ? h('ul', { className: 'todo-attach-list' }, ...attachmentsRows) : null,
            h('input', {
              value: draftPath,
              placeholder: t('attachmentPlaceholder'),
              'aria-label': t('attachmentPlaceholder'),
              onChange: (event) => setDraftPath(event.target.value),
              onKeyDown: (event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  addAttachment()
                }
              },
            }),
            h('p', { style: { margin: '0', fontSize: '11px', lineHeight: '16px', color: 'var(--todo-ink-faint)' } }, `${t('attachmentHint')} ${t('pasteImageHint')}`))),
        conflictState ? h('div', { className: 'todo-conflict-box', role: 'alert' },
          h('span', null, t('conflictTitle')),
          h('div', { className: 'todo-conflict-actions' },
            h('button', {
              type: 'button',
              className: 'todo-mini',
              onClick: () => {
                setConflictState(null)
                void store.refresh()
              },
            }, t('conflictUseRemote')),
            h('button', {
              type: 'button',
              className: 'todo-mini',
              onClick: () => {
                const pending = conflictState.fields
                setConflictState(null)
                void patch(pending, { force: true })
              },
            }, t('conflictForceSave')))) : null,
        error ? h('p', { className: 'todo-invalid', role: 'alert' }, error) : null,
        h('div', { className: 'todo-editor-foot' },
          h('button', { type: 'button', className: 'todo-mini danger', onClick: remove },
            confirmDelete ? t('deleteAgain') : t('delete')),
          h('span', { className: 'spacer' }),
          h('span', { className: 'todo-quick-hint' }, t('quickHint')))),
        previewEntry ? h(PreviewDialog, { t, store, entry: previewEntry, onClose: () => setPreviewEntry(null) }) : null)
    }
