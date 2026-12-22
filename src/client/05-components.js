    // ---------------------------------------------------------------- 图标

    function NoteIcon({ size = 16 }) {
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 16 16',
        fill: 'none',
        'aria-hidden': true,
        style: { display: 'block' },
      },
        h('path', {
          d: 'M11.1 2.6H4.9A2.3 2.3 0 0 0 2.6 4.9v6.2a2.3 2.3 0 0 0 2.3 2.3h4.1l4.4-4.4V4.9a2.3 2.3 0 0 0-2.3-2.3Z',
          stroke: 'currentColor',
          strokeWidth: 1.2,
          strokeLinejoin: 'round',
        }),
        h('path', {
          d: 'M9 13.4V11a2 2 0 0 1 2-2h2.4',
          stroke: 'currentColor',
          strokeWidth: 1.2,
          strokeLinejoin: 'round',
        }),
        h('path', {
          d: 'M5.2 6.2h5.1M5.2 9h3',
          stroke: 'currentColor',
          strokeWidth: 1.2,
          strokeLinecap: 'round',
        }))
    }

    function GearIcon() {
      return h('svg', {
        width: 16,
        height: 16,
        viewBox: '0 0 16 16',
        fill: 'none',
        'aria-hidden': true,
        style: { display: 'block' },
      },
        h('path', { d: 'M2.8 5h2.2M8.6 5h4.6M2.8 11h4.6M11 11h2.2', stroke: 'currentColor', strokeWidth: 1.2, strokeLinecap: 'round' }),
        h('circle', { cx: 6.6, cy: 5, r: 1.6, stroke: 'currentColor', strokeWidth: 1.2 }),
        h('circle', { cx: 9.4, cy: 11, r: 1.6, stroke: 'currentColor', strokeWidth: 1.2 }))
    }

    function PlusIcon() {
      return h('svg', {
        width: 14,
        height: 14,
        viewBox: '0 0 16 16',
        fill: 'none',
        'aria-hidden': true,
        style: { display: 'block' },
      }, h('path', { d: 'M8 3.2v9.6M3.2 8h9.6', stroke: 'currentColor', strokeWidth: 1.2, strokeLinecap: 'round' }))
    }

    function PinTackIcon({ size = 12, filled = false }) {
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 16 16',
        fill: filled ? 'currentColor' : 'none',
        'aria-hidden': true,
        style: { display: 'inline-block', verticalAlign: 'middle' },
      },
        h('path', {
          d: 'M9.8 2.4l3.8 3.8-1.4 1.4-1.2-.4-2.4 2.4.6 2.1-1.1 1.1-2.5-2.5-3.1 3.1-.7-.7 3.1-3.1-2.5-2.5 1.1-1.1 2.1.6 2.4-2.4-.4-1.2 1.4-1.4z',
          stroke: 'currentColor',
          strokeWidth: 1.15,
          strokeLinejoin: 'round',
        }))
    }

    function CloseIcon() {
      return h('svg', {
        width: 14,
        height: 14,
        viewBox: '0 0 16 16',
        fill: 'none',
        'aria-hidden': true,
        style: { display: 'block' },
      }, h('path', { d: 'M3.9 3.9 12.1 12.1M12.1 3.9 3.9 12.1', stroke: 'currentColor', strokeWidth: 1.2, strokeLinecap: 'round' }))
    }

    function CollapseIcon() {
      return h('svg', {
        width: 14,
        height: 14,
        viewBox: '0 0 16 16',
        fill: 'none',
        'aria-hidden': true,
        style: { display: 'block' },
      }, h('path', { d: 'M4 5.5 8 9.5 12 5.5M4 12.5h8', stroke: 'currentColor', strokeWidth: 1.2, strokeLinecap: 'round', strokeLinejoin: 'round' }))
    }

    function MoreIcon() {
      return h('svg', {
        width: 14,
        height: 14,
        viewBox: '0 0 16 16',
        fill: 'none',
        'aria-hidden': true,
        style: { display: 'block' },
      }, h('path', { d: 'M3 8h.01M8 8h.01M13 8h.01', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round' }))
    }

    function TrashIcon() {
      return h('svg', {
        width: 14,
        height: 14,
        viewBox: '0 0 16 16',
        fill: 'none',
        'aria-hidden': true,
        style: { display: 'block' },
      }, h('path', { d: 'M2.5 4h11M6.5 2h3M4 4l.7 9.5h6.6L12 4M6.5 6.5v4.5M9.5 6.5v4.5', stroke: 'currentColor', strokeWidth: 1.2, strokeLinecap: 'round', strokeLinejoin: 'round' }))
    }

    function SearchIcon() {
      return h('svg', {
        width: 14,
        height: 14,
        viewBox: '0 0 16 16',
        fill: 'none',
        'aria-hidden': true,
        style: { display: 'block' },
      },
        h('circle', { cx: 7, cy: 7, r: 4.2, stroke: 'currentColor', strokeWidth: 1.2 }),
        h('path', { d: 'm10.2 10.2 3.2 3.2', stroke: 'currentColor', strokeWidth: 1.2, strokeLinecap: 'round' }))
    }

    /** 子任务状态语义图标（形状+颜色双重编码，不依赖点击交互）：规划空心圆 / 进行双环 / 完成绿勾 / 撤销灰叉。 */
    function StatusGlyph({ status }) {
      if (status === 'done') {
        return h('svg', { width: 14, height: 14, viewBox: '0 0 14 14', fill: 'none', 'aria-hidden': true },
          h('circle', { cx: 7, cy: 7, r: 6, fill: '#3a7d44' }),
          h('path', { d: 'M4.2 7.2 6.1 9.1 9.9 5.1', stroke: '#fff', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' }))
      }
      if (status === 'active') {
        return h('svg', { width: 14, height: 14, viewBox: '0 0 14 14', fill: 'none', 'aria-hidden': true },
          h('circle', { cx: 7, cy: 7, r: 5.5, fill: 'rgba(43,108,176,.16)', stroke: '#2b6cb0', strokeWidth: 1.4 }),
          h('circle', { cx: 7, cy: 7, r: 2.4, fill: '#2b6cb0' }))
      }
      if (status === 'cancelled') {
        return h('svg', { width: 14, height: 14, viewBox: '0 0 14 14', fill: 'none', 'aria-hidden': true },
          h('circle', { cx: 7, cy: 7, r: 6, fill: '#9a9389' }),
          h('path', { d: 'M4.8 4.8 9.2 9.2M9.2 4.8 4.8 9.2', stroke: '#fff', strokeWidth: 1.45, strokeLinecap: 'round' }))
      }
      return h('svg', { width: 14, height: 14, viewBox: '0 0 14 14', fill: 'none', 'aria-hidden': true },
        h('circle', { cx: 7, cy: 7, r: 5.2, fill: 'rgba(255,255,255,.55)', stroke: '#7c7364', strokeWidth: 1.5 }))
    }

    // ---------------------------------------------------------------- 基础组件

    function Switch({ checked, onChange, label, disabled }) {
      return h('button', {
        type: 'button',
        role: 'switch',
        'aria-checked': checked ? 'true' : 'false',
        'aria-label': label,
        disabled,
        className: 'todo-switch',
        onClick: () => onChange(!checked),
      }, h('span', { className: 'knob' }))
    }

    function useSnapshot(store) {
      const [snapshot, setSnapshot] = React.useState(() => store.getSnapshot())
      React.useEffect(() => store.subscribe(() => setSnapshot(store.getSnapshot())), [store])
      return snapshot
    }

    function useFocusTrap(ref) {
      React.useEffect(() => {
        const node = ref.current
        if (!node) return undefined
        const onKey = (event) => {
          if (event.key !== 'Tab') return
          const all = node.querySelectorAll('button, input, select, textarea, [tabindex]:not([tabindex="-1"])')
          const list = Array.prototype.filter.call(all, (element) => !element.disabled && element.offsetParent !== null)
          if (list.length === 0) return
          const first = list[0]
          const last = list[list.length - 1]
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault()
            last.focus()
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault()
            first.focus()
          }
        }
        node.addEventListener('keydown', onKey)
        return () => node.removeEventListener('keydown', onKey)
      }, [ref])
    }

    function paperOf(task) {
      return `var(--todo-paper-${PAPER[task.color] ? task.color : 'cream'})`
    }

    // ---------------------------------------------------------------- 便签

    /** 剪纸碎渣：seeded 随机散布，三角形为主，多色；铺在画布上随内容滚动。 */
    const FLECK_COLORS = ['#fffcf0', '#8fb596', '#7a98b5', '#c46e64', '#d6b25a']
    const FLECK_SHAPES = [
      'polygon(50% 0,100% 100%,0 100%)',
      'polygon(0 0,100% 0,50% 100%)',
      'polygon(0 0,100% 50%,0 100%)',
      'polygon(100% 0,100% 100%,0 60%)',
      'polygon(20% 0,100% 30%,60% 100%,0 70%)',
    ]
    function makeFlecks(width, height, seedInit) {
      let seed = seedInit | 0
      const rnd = () => {
        seed |= 0; seed = (seed + 0x6D2B79F5) | 0
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
      }
      const count = Math.max(36, Math.min(102, Math.round((width * height) / 26000)))
      const upperRatio = 0.6 + rnd() * 0.15
      const half = Math.max(1, height - 10) / 2
      const out = []
      for (let i = 0; i < count; i += 1) {
        const size = 4 + rnd() * 5
        const upper = rnd() < upperRatio
        out.push({
          x: rnd() * Math.max(1, width - 10),
          y: upper ? rnd() * half : half + rnd() * half,
          w: size,
          h: size * (0.6 + rnd() * 0.8),
          rot: Math.floor(rnd() * 360),
          color: FLECK_COLORS[Math.floor(rnd() * FLECK_COLORS.length)],
          shape: FLECK_SHAPES[Math.floor(rnd() * (rnd() < 0.8 ? 4 : 5))],
        })
      }
      return out
    }

    const Flecks = React.memo(function Flecks({ width, height, seed }) {
      return h('div', { className: 'todo-flecks', 'aria-hidden': true },
        ...makeFlecks(width, height, seed).map((f, i) => h('i', {
          key: i,
          style: {
            left: `${f.x}px`,
            top: `${f.y}px`,
            width: `${f.w}px`,
            height: `${f.h}px`,
            background: f.color,
            clipPath: f.shape,
            transform: `rotate(${f.rot}deg)`,
          },
        })))
    })

    /** 纸面风格候选输入框：替代原生 datalist（箭头/弹框不可控）。 */
    function LabelCombo({ value, placeholder, ariaLabel, options, className, onChange, onSelect, onFocus, onBlur }) {
      const [open, setOpen] = React.useState(false)
      const [hi, setHi] = React.useState(0)
      const ref = React.useRef(null)
      const needle = String(value || '').toLowerCase()
      const list = (options || []).filter((o) => o !== value && (!needle || o.toLowerCase().includes(needle))).slice(0, 12)
      function pick(o) {
        onChange(o)
        setOpen(false)
        if (onSelect) onSelect(o)
      }
      return h('div', { className: 'todo-combo ' + (className || ''), ref },
        h('input', {
          value,
          placeholder,
          'aria-label': ariaLabel,
          role: 'combobox',
          'aria-expanded': open && list.length > 0 ? 'true' : 'false',
          onChange: (e) => { onChange(e.target.value); setOpen(true); setHi(0) },
          onFocus: () => { setOpen(true); if (onFocus) onFocus() },
          onBlur: (e) => {
            if (ref.current && e.relatedTarget && ref.current.contains(e.relatedTarget)) return
            setOpen(false)
            if (onBlur) onBlur()
          },
          onKeyDown: (e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setHi((h) => Math.min(h + 1, list.length - 1)) }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)) }
            else if (e.key === 'Enter' && open && list[hi]) { e.preventDefault(); pick(list[hi]) }
            else if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); setOpen(false) }
          },
        }),
        h('button', {
          type: 'button',
          className: 'todo-combo-arrow',
          tabIndex: -1,
          'aria-label': ariaLabel + ' candidates',
          onMouseDown: (e) => { e.preventDefault(); setOpen((o) => !o); setHi(0) },
        }, h('svg', { width: 8, height: 5, viewBox: '0 0 8 5', 'aria-hidden': true }, h('path', { d: 'M0 0l4 5 4-5z', fill: 'currentColor' }))),
        open && list.length > 0 ? h('div', { className: 'todo-combo-list', role: 'listbox' },
          ...list.map((o, i) => h('button', {
            key: o,
            type: 'button',
            role: 'option',
            'aria-selected': i === hi ? 'true' : 'false',
            className: 'todo-combo-opt' + (i === hi ? ' hi' : ''),
            onMouseEnter: () => setHi(i),
            onMouseDown: (e) => { e.preventDefault(); pick(o) },
          }, o))) : null)
    }

    function NoteCard({ task, t, canvasWidth, zoom = 1, draggingEnabled, suppressed, removing, query, selected, onToggleSelect, onDropStatus, onOpen, onMove, onDragY, onDragStart, onDragEnd, onContextMenu, children, onPin, lag, unmetDepsCount = 0, onHover, forcePin, noAnim, cornerBadge, onWheelCycle, tourCard, sideBadge, sideStatus, remotePulse, unlockedPulse, sessionLabel, onJumpSession, onToggleCheck }) {
      const nodeRef = React.useRef(null)
      const dragRef = React.useRef(null)
      const suppressClickRef = React.useRef(0)
      const [position, setPosition] = React.useState({ x: task.x ?? 0, y: task.y ?? 0 })
      const [dragging, setDragging] = React.useState(false)
      const [pulse, setPulse] = React.useState(false)
      const prevStatus = React.useRef(task.status)
      React.useEffect(() => {
        if (prevStatus.current === task.status) return undefined
        prevStatus.current = task.status
        setPulse(true)
        const handle = setTimeout(() => setPulse(false), 380)
        return () => clearTimeout(handle)
      }, [task.status])

      React.useEffect(() => {
        if (dragRef.current === null) setPosition({ x: clamp(task.x ?? 0), y: task.y ?? 0 })
      }, [task.x, task.y, canvasWidth])

      function clamp(x) {
        return Math.max(8, Math.min(x, Math.max(8, canvasWidth - NOTE_W - 8)))
      }

      function handlePointerDown(event) {
        if (!draggingEnabled || event.button !== 0) return
        if (event.target.closest('.todo-pin,.todo-tag,button,input,select,textarea')) return
        const node = nodeRef.current
        if (!node) return
        dragRef.current = {
          pointerId: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          origX: position.x,
          origY: position.y,
          moved: false,
        }
        node.setPointerCapture(event.pointerId)
        event.preventDefault()
      }

      function handlePointerMove(event) {
        const drag = dragRef.current
        if (!drag || drag.pointerId !== event.pointerId) return
        const dx = (event.clientX - drag.startX) / (zoom || 1)
        const dy = (event.clientY - drag.startY) / (zoom || 1)
        if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > 5) {
          drag.moved = true
          setDragging(true)
          onDragStart()
        }
        if (!drag.moved) return
        setPosition({ x: clamp(drag.origX + dx), y: Math.max(8, drag.origY + dy) })
        onDragY(event.clientY)
      }

      function handlePointerUp(event) {
        const drag = dragRef.current
        if (!drag || drag.pointerId !== event.pointerId) return
        dragRef.current = null
        if (drag.moved) {
          const dx = (event.clientX - drag.startX) / (zoom || 1)
          const dy = (event.clientY - drag.startY) / (zoom || 1)
          setDragging(false)
          onDragEnd()
          suppressClickRef.current = Date.now()
          const dropEl = document.elementFromPoint(event.clientX, event.clientY)
          const chip = dropEl && dropEl.closest ? dropEl.closest('.todo-chip[data-status]') : null
          const dropTarget = chip ? chip.getAttribute('data-status') : null
          if (!task.recurrence && dropTarget && dropTarget !== 'recurring' && onDropStatus) {
            onDropStatus(task.id, dropTarget)
            setPosition({ x: clamp(task.x ?? 0), y: task.y ?? 0 })
          } else {
            onMove(task.id, clamp(drag.origX + dx), Math.max(8, drag.origY + dy))
          }
        } else if ((event.ctrlKey || event.metaKey) && onToggleSelect) {
          suppressClickRef.current = Date.now()
          onToggleSelect(task.id)
        }
      }

      function handlePointerCancel(event) {
        const drag = dragRef.current
        if (!drag || drag.pointerId !== event.pointerId) return
        dragRef.current = null
        if (drag.moved) {
          setDragging(false)
          onDragEnd()
          setPosition({ x: clamp(task.x ?? 0), y: task.y ?? 0 })
        }
      }

      const when = timeText(task, t)
      const recurEnded = isRecurrenceEnded(task)
      const recurDesc = task.recurrence ? describeCron(legacyCronOf(task.recurrence), t) : ''
      const whenLine = recurEnded
        ? [t('recurEnded'), task.planEndAt ? t('recurEndAt', { when: formatWhen(task.planEndAt) }) : ''].filter(Boolean).join(' · ')
        : [
          when ? ((timeInvalid(task) ? t('timeInvalidShort') + '：' : '') + when) : '',
          recurDesc,
        ].filter(Boolean).join(' · ')
      const quiet = task.recurrence ? recurEnded : (task.status === 'done' || task.status === 'cancelled')
      const bodyRef = React.useRef(null)
      const measureRef = React.useRef(null)
      const [truncText, setTruncText] = React.useState(task.note || '')
      React.useEffect(() => {
        const node = nodeRef.current
        if (!node || !onWheelCycle) return undefined
        const onWheel = (event) => { event.preventDefault(); onWheelCycle(event.deltaY > 0 ? 1 : -1) }
        node.addEventListener('wheel', onWheel, { passive: false })
        return () => node.removeEventListener('wheel', onWheel)
      }, [onWheelCycle])

      // 正文流内截断：按实测字宽把源文本截到可见行数，干净收尾、无指示符。
      React.useLayoutEffect(() => {
        const body = bodyRef.current
        if (!body) return undefined
        const compute = () => {
          const source = task.note || ''
          if (!source) { setTruncText(''); return }
          if (body.clientHeight < 10) { setTruncText(source); return }
          const cs = getComputedStyle(body)
          if (!measureRef.current) measureRef.current = document.createElement('canvas').getContext('2d')
          const m = measureRef.current
          if (!m) { setTruncText(source); return }
          m.font = `${cs.fontSize} ${cs.fontFamily}`
          const measure = (s) => m.measureText(s).width
          const availW = Math.max(40, body.clientWidth - 4)
          const lines = Math.max(1, Math.floor(body.clientHeight / 20.8))
          const srcLines = source.split('\n')
          const wrap = (s) => Math.max(1, Math.ceil(measure(s) / availW))
          let total = 0
          for (const ln of srcLines) total += wrap(ln)
          if (total <= lines) { setTruncText(source); return }
          const capacity = lines * availW
          let used = 0
          const out = []
          for (const ln of srcLines) {
            const w = measure(ln)
            if (used + w <= capacity) { out.push(ln); used += w; continue }
            const room = Math.max(0, capacity - used)
            let lo = 0
            let hi = ln.length
            while (lo < hi) {
              const mid = (lo + hi + 1) >> 1
              if (measure(ln.slice(0, mid)) <= room) lo = mid
              else hi = mid - 1
            }
            if (lo > 0) out.push(ln.slice(0, lo))
            break
          }
          let text = out.join('\n')
          const fences = (text.match(/```/g) || []).length
          if (fences % 2 === 1) text += '\n```'
          setTruncText(text)
        }
        compute()
        window.addEventListener('resize', compute)
        return () => window.removeEventListener('resize', compute)
      }, [task.note, task.sessionId, task.recurrence, canvasWidth, suppressed])

      return h('article', {
        ref: nodeRef,
        className: 'todo-note' + (task.pinned ? ' pinned' : '') + (task.recurrence ? ' recurring' + (recurEnded ? ' ended' : (task.recurrence.paused ? ' paused' : (task.recurrence.autoRun ? ' auto' : ''))) : '') + (dragging ? ' dragging' : '') + ((quiet || task.archived) ? ' quiet' : '') + (removing ? ' removing' : '') + (pulse ? ' pulse' : '') + (remotePulse ? ' remote-pulse' : '') + (unlockedPulse ? ' unlocked-pulse' : '') + (selected ? ' selected' : '') + (noAnim ? ' noanim' : '') + (tourCard ? ' tour-card' : ''),
        role: 'button',
        tabIndex: 0,
        'aria-label': [task.title || t('titlePlaceholder'), task.recurrence ? formatRecurrenceBadge(task.recurrence, t) : t('status' + task.status.charAt(0).toUpperCase() + task.status.slice(1)), when, t('edit')].filter(Boolean).join('，'),
        style: {
          left: `${position.x}px`,
          top: `${position.y}px`,
          '--todo-paper': paperOf(task),
          transform: dragging ? 'rotate(0deg) scale(1.02)' : `rotate(${tiltOf(task.id)}deg)`,
          visibility: (task.hidden || suppressed) ? 'hidden' : undefined,
        },
        onPointerDown: handlePointerDown,
        onPointerMove: handlePointerMove,
        onPointerUp: handlePointerUp,
        onPointerCancel: handlePointerCancel,
        onMouseEnter: () => { if (onHover) onHover(task.id) },
        onMouseLeave: () => { if (onHover) onHover(null) },
        onContextMenu: (event) => { if (onContextMenu) onContextMenu(event) },
        onClick: (event) => {
          if (Date.now() - suppressClickRef.current < 300) return
          if (event.target.closest('.todo-tag,.todo-note-session,.todo-md-cb')) return
          if ((event.ctrlKey || event.metaKey) && onToggleSelect) { onToggleSelect(task.id); return }
        },
        onDoubleClick: (event) => {
          event.stopPropagation()
          if (Date.now() - suppressClickRef.current < 300) return
          if (event.target.closest('.todo-tag,.todo-note-session,.todo-md-cb')) return
          onOpen()
        },
        onKeyDown: (event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            onOpen()
          }
        },
      },
        (!task.archived && !task.recurrence) ? h('span', {
          className: 'todo-ribbon',
          'data-status': task.status,
          'aria-hidden': true,
          title: t('status' + task.status.charAt(0).toUpperCase() + task.status.slice(1)),
        }, t('status' + task.status.charAt(0).toUpperCase() + task.status.slice(1))) : null,
        sideBadge ? h('span', { className: 'todo-pile-badge side', 'data-status': sideStatus || task.status, 'aria-hidden': true }, sideBadge) : null,
        (children && children.length > 0) || forcePin ? h('button', {
          type: 'button',
          className: 'todo-pin',
          title: t('pinTip', { n: children.length }),
          'aria-label': t('pinTip', { n: children.length }),
          onClick: (event) => { event.stopPropagation(); if (onPin) onPin(task.id) },
          onDoubleClick: (event) => event.stopPropagation(),
        }, h('i', { className: 'pin-cap' }), h('i', { className: 'pin-neck' }), h('i', { className: 'pin-base' }), h('i', { className: 'pin-needle' })) : null,
        cornerBadge ? h('span', { className: 'todo-note-badge' }, cornerBadge) : null,
        task.recurrence && !cornerBadge ? h('span', {
          className: 'todo-recur-corner' + (recurEnded ? ' ended' : (task.recurrence.paused ? ' paused' : (task.recurrence.autoRun ? ' auto' : ''))) + (((children && children.length > 0) || forcePin) ? ' shifted' : ''),
          title: (recurEnded ? `${t('recurEnded')} · ` : (task.recurrence.paused ? `${t('recurPaused')} · ` : '')) + formatRecurrenceBadge(task.recurrence, t),
          'aria-hidden': true,
        }, recurEnded ? t('recurCornerEnded') : (task.recurrence.paused ? t('recurCornerPaused') : (task.recurrence.autoRun ? t('recurCornerAuto') : t('recurCornerLoop')))) : null,
        h('h2', { className: 'todo-note-title', title: task.title || undefined },
          task.pinned ? h('span', { className: 'todo-pinned-badge', title: t('pinnedBadge') }, h(PinTackIcon, { size: 11, filled: true })) : null,
          highlightNodes(task.title || t('titlePlaceholder'), query, `nt-${task.id}`)),
        h('div', { ref: bodyRef, className: 'todo-note-body', title: task.note || undefined },
          renderMarkdown(truncText, query, `nb-${task.id}`, onToggleCheck ? (lineIdx) => onToggleCheck(task, lineIdx) : null)),
        (Object.keys(task.labels || {}).length > 0 || (lag && children && children.length > 0) || unmetDepsCount > 0) ? h('div', { className: 'todo-note-labels' },
          unmetDepsCount > 0 ? h('span', {
            key: '__dep',
            className: 'todo-label-chip dep',
            title: t('depBlockedChip', { n: unmetDepsCount }),
          }, `⏳ ${t('depBlockedChip', { n: unmetDepsCount })}`) : null,
          lag && children && children.length > 0 ? h('span', {
            key: '__lag',
            className: 'todo-label-chip lag',
            title: t('childLag'),
          }, t('childChip', { done: children.filter((c) => c.status === 'done' || c.status === 'cancelled').length, n: children.length })) : null,
          ...Object.entries(task.labels || {}).slice(0, 3).map(([k, v]) => h('span', { key: k, className: 'todo-label-chip', title: `${k}=${v}` }, v ? `${k}:${v}` : k)),
          Object.keys(task.labels || {}).length > 3 ? h('span', { className: 'todo-label-chip' }, `+${Object.keys(task.labels || {}).length - 3}`) : null) : null,
        (whenLine || task.archived) ? h('div', {
          className: 'todo-note-when' + (timeInvalid(task) ? ' warn' : '') + (isOverdue(task) && !task.archived ? ' overdue' : '') + (task.archived ? ' archive-path' : ''),
          title: [when, task.recurrence ? formatRecurrenceBadge(task.recurrence, t) : ''].filter(Boolean).join(' · ') || undefined,
        },
          task.archived
            ? t('archivePath', { from: t('status' + task.status.charAt(0).toUpperCase() + task.status.slice(1)) }) + (whenLine ? ' · ' + whenLine : '')
            : whenLine) : null)
    }
