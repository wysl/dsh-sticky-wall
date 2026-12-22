    // ---------------------------------------------------------------- 轻量 Markdown 与搜索高亮

    /** 把搜索匹配词包成 <mark>；无匹配时原样返回文本。 */
    function highlightNodes(text, query, keyBase) {
      const needle = (query || '').trim().toLowerCase()
      if (!needle) return [text]
      const lower = text.toLowerCase()
      const nodes = []
      let i = 0
      let k = 0
      for (;;) {
        const at = lower.indexOf(needle, i)
        if (at < 0) {
          nodes.push(text.slice(i))
          break
        }
        if (at > i) nodes.push(text.slice(i, at))
        nodes.push(h('mark', { key: `${keyBase}-h${k++}`, className: 'todo-hl' }, text.slice(at, at + needle.length)))
        i = at + needle.length
      }
      return nodes
    }

    const MD_TOKEN = /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(__[^_\n]+__)|(\*[^*\n]+\*)|(_[^_\n]+_)|(\[[^\]\n]+\]\((https?:\/\/[^)\s]+)\))|(https?:\/\/[^\s<>()]+)/g

    function mdLink(key, href, label) {
      return h('a', {
        key,
        className: 'todo-md-link',
        href,
        target: '_blank',
        rel: 'noopener noreferrer',
        onClick: (event) => event.stopPropagation(),
        onPointerDown: (event) => event.stopPropagation(),
      }, label)
    }

    /** 行内轻量 Markdown：code / 加粗 / 斜体 / 链接 / 裸 URL；其余文本走搜索高亮。 */
    function mdInline(text, query, keyBase) {
      const nodes = []
      let last = 0
      let k = 0
      MD_TOKEN.lastIndex = 0
      let m
      while ((m = MD_TOKEN.exec(text)) !== null) {
        if (m.index > last) nodes.push(...highlightNodes(text.slice(last, m.index), query, `${keyBase}-p${k}`))
        const key = `${keyBase}-m${k++}`
        if (m[1]) nodes.push(h('code', { key, className: 'todo-md-code' }, m[1].slice(1, -1)))
        else if (m[2]) nodes.push(h('strong', { key }, m[2].slice(2, -2)))
        else if (m[3]) nodes.push(h('strong', { key }, m[3].slice(2, -2)))
        else if (m[4]) nodes.push(h('em', { key }, m[4].slice(1, -1)))
        else if (m[5]) nodes.push(h('em', { key }, m[5].slice(1, -1)))
        else if (m[6]) nodes.push(mdLink(key, m[7], m[6].slice(1, m[6].indexOf(']('))))
        else if (m[8]) nodes.push(mdLink(key, m[8], m[8]))
        last = m.index + m[0].length
      }
      if (last < text.length) nodes.push(...highlightNodes(text.slice(last), query, `${keyBase}-tail`))
      return nodes
    }

    const MD_CHECK_LINE = /^(\s*[-*+]\s+)\[([ xX])\](.*)$/

    /** 切换 Markdown 正文第 lineIdx 行（0-based）的 [ ] / [x] 勾选状态，保留原换行符与其余内容。 */
    function toggleChecklistLine(note, lineIdx) {
      const source = String(note || '')
      if (lineIdx < 0) return source
      const parts = source.split(/(\r?\n)/)
      const slot = lineIdx * 2
      if (slot >= parts.length) return source
      const line = parts[slot]
      const m = MD_CHECK_LINE.exec(line)
      if (!m) return source
      const nextMark = m[2].toLowerCase() === 'x' ? ' ' : 'x'
      parts[slot] = `${m[1]}[${nextMark}]${m[3]}`
      return parts.join('')
    }

    /** 正文渲染：fenced code block 成 <pre>，- [ ]/- [x] 成交互式复选框，其余行内 Markdown。 */
    function renderMarkdown(text, query, keyBase, onToggleCheck) {
      const source = text || ''
      if (!source) return []
      const nodes = []
      const fence = /```[^\n]*\n?([\s\S]*?)```/g
      let last = 0
      let lineCursor = 0
      let k = 0

      function pushTextSegment(segment, segKey) {
        if (!segment) return
        const lines = segment.split(/\r?\n/)
        const isCheck = lines.map((ln) => MD_CHECK_LINE.test(ln))
        for (let i = 0; i < lines.length; i += 1) {
          const lineIdx = lineCursor + i
          const ln = lines[i]
          const cm = MD_CHECK_LINE.exec(ln)
          if (cm) {
            const checked = cm[2].toLowerCase() === 'x'
            const rest = cm[3].replace(/^\s+/, '')
            nodes.push(h('span', {
              key: `${segKey}-chk${i}`,
              className: 'todo-md-check' + (checked ? ' done' : ''),
            },
              h('input', {
                type: 'checkbox',
                className: 'todo-md-cb',
                checked,
                'aria-label': rest || 'checklist',
                onPointerDown: (event) => event.stopPropagation(),
                onClick: (event) => event.stopPropagation(),
                onDoubleClick: (event) => event.stopPropagation(),
                onChange: (event) => {
                  event.stopPropagation()
                  if (typeof onToggleCheck === 'function') onToggleCheck(lineIdx)
                },
              }),
              h('span', { className: 'todo-md-check-text' }, mdInline(rest, query, `${segKey}-ct${i}`))))
          } else {
            if (ln) nodes.push(...mdInline(ln, query, `${segKey}-ln${i}`))
            if (i < lines.length - 1 && !isCheck[i + 1]) nodes.push('\n')
          }
        }
        lineCursor += lines.length - 1
      }

      let m
      while ((m = fence.exec(source)) !== null) {
        if (m.index > last) pushTextSegment(source.slice(last, m.index), `${keyBase}-s${k}`)
        nodes.push(h('pre', { key: `${keyBase}-pre${k}`, className: 'todo-md-pre' }, h('code', null, m[1].replace(/\n$/, ''))))
        lineCursor += (m[0].match(/\r?\n/g) || []).length
        k += 1
        last = m.index + m[0].length
      }
      if (last < source.length) pushTextSegment(source.slice(last), `${keyBase}-tail`)
      return nodes
    }

    function timeText(task, t) {
      if (task.planStartAt && task.planEndAt) return `${formatWhen(task.planStartAt)} → ${formatWhen(task.planEndAt)}`
      if (task.planStartAt) return `${t('startsAt')} ${formatWhen(task.planStartAt)}`
      if (task.planEndAt) return `${t('endsAt')} ${formatWhen(task.planEndAt)}`
      return ''
    }

    function timeInvalid(task) {
      if (!task.planStartAt || !task.planEndAt) return false
      const start = new Date(task.planStartAt).getTime()
      const end = new Date(task.planEndAt).getTime()
      return !Number.isNaN(start) && !Number.isNaN(end) && end < start
    }

    /** 已到期：仅针对一次性待完成便签（排除循环卡与已归档），且结束时间已过。 */
    function isOverdue(task) {
      if (!task.planEndAt) return false
      if (task.recurrence) return false
      if (task.archived) return false
      if (task.status !== 'planned' && task.status !== 'active') return false
      const end = new Date(task.planEndAt).getTime()
      return !Number.isNaN(end) && end < Date.now()
    }

    // ---------------------------------------------------------------- 查询语法 / 模板 / 导入导出

    /** 解析 status:<v> / workspace:<v> / session:<v> / label:<v> token，剩余为自由文本。 */
    function parseQuery(raw) {
      const out = { status: null, workspace: null, session: null, label: null, text: '' }
      const rest = []
      for (const token of String(raw || '').trim().split(/\s+/)) {
        if (!token) continue
        const m = /^(status|workspace|session|label):(.*)$/i.exec(token)
        if (m && m[2]) {
          const key = m[1].toLowerCase()
          if (key === 'status') out.status = m[2].toLowerCase()
          else if (key === 'workspace') out.workspace = m[2].toLowerCase()
          else if (key === 'session') out.session = m[2].toLowerCase()
          else out.label = m[2].trim()
        } else rest.push(token)
      }
      out.text = rest.join(' ')
      return out
    }

    function isImagePath(path) { return /\.(png|jpe?g|gif|webp|svg)$/i.test(String(path || '')) }
    function isMdPath(path) { return /\.(md|markdown)$/i.test(String(path || '')) }
    function isTxtPath(path) { return /\.txt$/i.test(String(path || '')) }

    function csvField(value) {
      const s = String(value ?? '')
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
    }
    function exportCsv(tasks) {
      const head = ['id', 'title', 'note', 'status', 'archived', 'color', 'workspaceId', 'sessionId', 'planStartAt', 'planEndAt', 'parentId', 'labels']
      const lines = [head.join(',')]
      for (const task of tasks) {
        const vals = head.map((key) => {
          if (key === 'labels') {
            const entries = task.labels && Object.keys(task.labels).length > 0 ? JSON.stringify(task.labels) : ''
            return csvField(entries)
          }
          return csvField(task[key])
        })
        lines.push(vals.join(','))
      }
      return lines.join('\r\n')
    }
    function parseCsvRows(text) {
      const src = String(text || '')
      const rows = []
      let row = []
      let cur = ''
      let quoted = false
      for (let i = 0; i < src.length; i += 1) {
        const ch = src[i]
        if (quoted) {
          if (ch === '"') {
            if (src[i + 1] === '"') { cur += '"'; i += 1 } else quoted = false
          } else cur += ch
        } else if (ch === '"') {
          quoted = true
        } else if (ch === ',') {
          row.push(cur); cur = ''
        } else if (ch === '\r' || ch === '\n') {
          if (ch === '\r' && src[i + 1] === '\n') i += 1
          row.push(cur); cur = ''
          if (row.some((cell) => cell.trim() !== '')) rows.push(row)
          row = []
        } else {
          cur += ch
        }
      }
      row.push(cur)
      if (row.some((cell) => cell.trim() !== '')) rows.push(row)
      return rows
    }
    function parseCsv(text) {
      const rows = parseCsvRows(text)
      if (rows.length < 2) return []
      const head = rows[0].map((h) => h.trim())
      const tasks = []
      for (const cells of rows.slice(1)) {
        const row = {}
        head.forEach((key, i) => { row[key] = cells[i] ?? '' })
        if (!row.title || !row.title.trim()) continue
        let labels
        if (row.labels && row.labels.trim()) {
          try {
            const parsed = JSON.parse(row.labels)
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) labels = parsed
          } catch { /* 非 JSON 标签忽略 */ }
        }
        tasks.push({
          id: row.id || undefined,
          title: row.title,
          note: row.note || '',
          status: row.status || 'planned',
          archived: row.archived === 'true',
          color: row.color || 'cream',
          workspaceId: row.workspaceId || null,
          sessionId: row.sessionId || null,
          planStartAt: row.planStartAt || null,
          planEndAt: row.planEndAt || null,
          parentId: row.parentId || null,
          ...(labels ? { labels } : {}),
        })
      }
      return tasks
    }
    function exportMarkdown(tasks, t) {
      const lines = [`# ${t('title')}`, '']
      for (const task of tasks.slice().sort(compareStatusThenRecent)) {
        const box = task.status === 'done' ? '[x]' : '[ ]'
        lines.push(`- ${box} **${task.title}** (${task.status})`)
        const meta = []
        if (task.planStartAt) meta.push(`start ${task.planStartAt}`)
        if (task.planEndAt) meta.push(`due ${task.planEndAt}`)
        if (task.workspaceId) meta.push(`workspace ${task.workspaceId}`)
        if (task.sessionId) meta.push(`session ${task.sessionId}`)
        if (meta.length) lines.push(`  - meta: ${meta.join(' · ')}`)
        if (task.note) for (const nl of task.note.split('\n')) lines.push(`  ${nl}`)
        lines.push('')
      }
      return lines.join('\n')
    }
    function parseMarkdown(text) {
      const tasks = []
      let current = null
      for (const line of String(text || '').split(/\r?\n/)) {
        const m = /^\s*-\s*\[( |x|X)\]\s*(.*)$/.exec(line)
        if (m) {
          if (current) tasks.push(current)
          let title = m[2].trim()
          let status = m[1].toLowerCase() === 'x' ? 'done' : 'planned'
          const sm = /\((planned|active|done|cancelled)\)\s*$/.exec(title)
          if (sm) { status = sm[1]; title = title.slice(0, sm.index).trim() }
          title = title.replace(/^\*\*(.*)\*\*$/, '$1')
          current = { title: title || 'untitled', note: '', status }
          continue
        }
        if (current && /^\s{2,}\S/.test(line)) {
          const body = line.replace(/^\s{2}/, '')
          if (/^(?:-\s*)?meta:/i.test(body.trim())) {
            const due = /due (\S+)/.exec(body)
            const start = /start (\S+)/.exec(body)
            const ws = /workspace (\S+)/.exec(body)
            const ses = /session (\S+)/.exec(body)
            if (due) current.planEndAt = due[1]
            if (start) current.planStartAt = start[1]
            if (ws) current.workspaceId = ws[1]
            if (ses) current.sessionId = ses[1]
          } else {
            current.note += (current.note ? '\n' : '') + body
          }
        }
      }
      if (current) tasks.push(current)
      return tasks
    }
    /** 按扩展名 / 内容嗅探识别 json / md / csv，返回 tasks 数组或 null。 */
    function detectImport(name, text) {
      const lower = String(name || '').toLowerCase()
      const fromJson = (raw) => {
        const payload = JSON.parse(raw)
        return Array.isArray(payload) ? payload : (Array.isArray(payload && payload.tasks) ? payload.tasks : null)
      }
      if (lower.endsWith('.md') || lower.endsWith('.markdown')) return parseMarkdown(text)
      if (lower.endsWith('.csv')) return parseCsv(text)
      if (lower.endsWith('.json')) return fromJson(text)
      const trimmed = String(text || '').trim()
      if (trimmed.startsWith('[') || trimmed.startsWith('{')) return fromJson(trimmed)
      if (/^\s*-\s*\[[ xX]\]/m.test(trimmed)) return parseMarkdown(trimmed)
      if (trimmed.split(/\r?\n/)[0].includes(',')) return parseCsv(trimmed)
      return null
    }
    function downloadText(filename, text, mime) {
      const blob = new Blob([text], { type: mime })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      document.body.appendChild(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    }

    function tiltOf(id) {
      let hash = 0
      for (let index = 0; index < id.length; index += 1) hash = (hash * 31 + id.charCodeAt(index)) % 1000
      return ((hash % 9) - 4) * 0.35
    }

    function compareStatusThenRecent(left, right) {
      if (Boolean(left.pinned) !== Boolean(right.pinned)) return left.pinned ? -1 : 1
      const leftRank = STATUSES.indexOf(left.status)
      const rightRank = STATUSES.indexOf(right.status)
      if (leftRank !== rightRank) return leftRank - rightRank
      return String(right.updatedAt || '').localeCompare(String(left.updatedAt || ''))
    }

    function parseCronField(part, min, max, isDow = false) {
      const out = new Set()
      for (const raw of String(part || '').split(',')) {
        const seg = raw.trim()
        if (!seg) return null
        const slash = seg.split('/')
        if (slash.length > 2) return null
        const step = slash.length === 2 ? Number(slash[1]) : 1
        if (!Number.isInteger(step) || step < 1) return null
        const rangeStr = slash[0]
        let lo, hi
        if (rangeStr === '*') { lo = min; hi = max }
        else if (rangeStr.includes('-')) {
          const b = rangeStr.split('-')
          if (b.length !== 2 || b[0] === '' || b[1] === '') return null
          lo = Number(b[0]); hi = Number(b[1])
          if (!Number.isInteger(lo) || !Number.isInteger(hi) || lo > hi) return null
          if (isDow ? (lo < 0 || hi > 7) : (lo < min || hi > max)) return null
        } else {
          const val = Number(rangeStr)
          if (!Number.isInteger(val) || (isDow ? (val < 0 || val > 7) : (val < min || val > max))) return null
          lo = val; hi = slash.length === 2 ? max : val
        }
        for (let v = lo; v <= hi; v += step) out.add(isDow && v === 7 ? 0 : v)
      }
      return out.size > 0 ? out : null
    }

    function parseCron(expr) {
      if (typeof expr !== 'string') return null
      const parts = expr.trim().split(/\s+/)
      if (parts.length !== 5) return null
      const minute = parseCronField(parts[0], 0, 59, false)
      const hour = parseCronField(parts[1], 0, 23, false)
      const dom = parseCronField(parts[2], 1, 31, false)
      const month = parseCronField(parts[3], 1, 12, false)
      const dow = parseCronField(parts[4], 0, 7, true)
      if (!minute || !hour || !dom || !month || !dow) return null
      return { normalized: parts.join(' '), minute, hour, dom, month, dow, domStar: parts[2] === '*', dowStar: parts[4] === '*' }
    }

    function nextCronIso(expr) {
      const parsed = parseCron(expr)
      if (!parsed) return null
      const d = new Date()
      d.setSeconds(0, 0)
      d.setMinutes(d.getMinutes() + 1)
      const limitYear = d.getFullYear() + 5
      while (d.getFullYear() <= limitYear) {
        if (!parsed.month.has(d.getMonth() + 1)) { d.setMonth(d.getMonth() + 1, 1); d.setHours(0, 0, 0, 0); continue }
        const domMatch = parsed.dom.has(d.getDate())
        const dowMatch = parsed.dow.has(d.getDay())
        const dayOk = (!parsed.domStar && !parsed.dowStar) ? (domMatch || dowMatch) : (domMatch && dowMatch)
        if (!dayOk) { d.setDate(d.getDate() + 1); d.setHours(0, 0, 0, 0); continue }
        if (!parsed.hour.has(d.getHours())) { d.setHours(d.getHours() + 1, 0, 0, 0); continue }
        if (!parsed.minute.has(d.getMinutes())) { d.setMinutes(d.getMinutes() + 1, 0, 0); continue }
        return d.toISOString()
      }
      return null
    }

    function legacyCronOf(rec) {
      if (!rec) return ''
      if (typeof rec.cron === 'string' && rec.cron.trim()) return rec.cron.trim()
      if (rec.freq === 'daily') return '0 9 * * *'
      if (rec.freq === 'weekdays') return '0 9 * * 1-5'
      if (rec.freq === 'weekly') return '0 9 * * 1'
      if (rec.freq === 'monthly') return '0 9 1 * *'
      return ''
    }

    /** 把常见 5 段 Crontab 翻译为自然语言循环说明（简中 / 繁中 / 英）。 */
    function describeCron(expr, t) {
      const parsed = parseCron(expr)
      if (!parsed) return ''
      const lang = t('__lang')
      const isEn = lang === 'en'
      const isTw = lang === 'zh-TW'
      const [minS, hourS, domS, monS, dowS] = parsed.normalized.split(' ')
      const isNum = (s) => /^\d+$/.test(s)
      const isStep = (s) => /^\*\/(\d+)$/.test(s)
      const stepOf = (s) => Number((/^\*\/(\d+)$/.exec(s) || [])[1] || 0)
      const allDays = domS === '*' && monS === '*' && dowS === '*'
      const hm = (h, m) => `${pad(Number(h))}:${pad(Number(m))}`

      if (allDays) {
        if ((minS === '*' || minS === '*/1') && (hourS === '*' || hourS === '*/1')) {
          return isEn ? 'Every minute' : (isTw ? '每分鐘執行一次' : '每分钟执行一次')
        }
        if (isStep(minS) && (hourS === '*' || hourS === '*/1')) {
          const n = stepOf(minS)
          return isEn ? `Every ${n} min` : (isTw ? `每 ${n} 分鐘執行一次` : `每 ${n} 分钟执行一次`)
        }
        const rangeStepM = /^(\d+)(?:-\d+)?\/(\d+)$/.exec(minS)
        if (rangeStepM && (hourS === '*' || hourS === '*/1')) {
          const startM = Number(rangeStepM[1])
          const stepM = Number(rangeStepM[2])
          return isEn
            ? `Every ${stepM} min from :${pad(startM)}`
            : (isTw ? `每 ${stepM} 分鐘執行一次（:${pad(startM)} 起）` : `每 ${stepM} 分钟执行一次（:${pad(startM)} 起）`)
        }
        if (minS === '0' && (hourS === '*' || hourS === '*/1')) {
          return isEn ? 'Every hour' : (isTw ? '每小時執行一次' : '每小时执行一次')
        }
        if (isNum(minS) && (hourS === '*' || hourS === '*/1')) {
          return isEn ? `Hourly at :${pad(Number(minS))}` : (isTw ? `每小時第 ${Number(minS)} 分執行` : `每小时第 ${Number(minS)} 分执行`)
        }
        if (minS === '0' && isStep(hourS)) {
          const n = stepOf(hourS)
          return isEn
            ? (n === 1 ? 'Every hour' : `Every ${n} hours`)
            : (isTw
              ? (n === 1 ? '每小時執行一次' : `每 ${n} 小時執行一次`)
              : (n === 1 ? '每小时执行一次' : `每 ${n} 小时执行一次`))
        }
        if (isNum(minS) && isStep(hourS)) {
          const n = stepOf(hourS)
          return isEn ? `Every ${n}h at :${pad(Number(minS))}` : (isTw ? `每 ${n} 小時第 ${Number(minS)} 分執行` : `每 ${n} 小时第 ${Number(minS)} 分执行`)
        }
        if (isNum(minS) && isNum(hourS)) {
          return isEn ? `Daily at ${hm(hourS, minS)}` : (isTw ? `每天 ${hm(hourS, minS)} 執行` : `每天 ${hm(hourS, minS)} 执行`)
        }
      }
      if (isNum(minS) && isNum(hourS) && domS === '*' && monS === '*') {
        if (dowS === '1-5') return isEn ? `Weekdays at ${hm(hourS, minS)}` : (isTw ? `工作日 ${hm(hourS, minS)} 執行` : `工作日 ${hm(hourS, minS)} 执行`)
        if (dowS === '0,6' || dowS === '6,0' || dowS === '6-7') return isEn ? `Weekends at ${hm(hourS, minS)}` : (isTw ? `週末 ${hm(hourS, minS)} 執行` : `周末 ${hm(hourS, minS)} 执行`)
        const wZh = ['日', '一', '二', '三', '四', '五', '六']
        const wEn = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
        if (/^[0-7](,[0-7])*$/.test(dowS)) {
          const names = [...new Set(dowS.split(',').map((d) => Number(d) % 7))].map((d) => (isEn ? wEn[d] : wZh[d]))
          return isEn
            ? `Weekly (${names.join(', ')}) at ${hm(hourS, minS)}`
            : (isTw ? `每週${names.join('、')} ${hm(hourS, minS)} 執行` : `每周${names.join('、')} ${hm(hourS, minS)} 执行`)
        }
      }
      if (isNum(minS) && isNum(hourS) && isNum(domS) && monS === '*' && dowS === '*') {
        return isEn ? `Monthly on day ${Number(domS)} at ${hm(hourS, minS)}` : (isTw ? `每月 ${Number(domS)} 日 ${hm(hourS, minS)} 執行` : `每月 ${Number(domS)} 日 ${hm(hourS, minS)} 执行`)
      }
      if (isNum(minS) && isNum(hourS) && isNum(domS) && isNum(monS) && dowS === '*') {
        return isEn ? `Yearly ${Number(monS)}/${Number(domS)} at ${hm(hourS, minS)}` : (isTw ? `每年 ${Number(monS)} 月 ${Number(domS)} 日 ${hm(hourS, minS)} 執行` : `每年 ${Number(monS)} 月 ${Number(domS)} 日 ${hm(hourS, minS)} 执行`)
      }
      return isEn ? `Cron (${parsed.normalized})` : (isTw ? `依 ${parsed.normalized} 循環執行` : `按 ${parsed.normalized} 循环执行`)
    }

    function isRecurrenceEnded(task) {
      if (!task || !task.recurrence) return false
      if (task.recurrence.ended === true) return true
      if (!task.planEndAt) return false
      const endMs = new Date(task.planEndAt).getTime()
      if (Number.isNaN(endMs)) return false
      if (!task.planStartAt) return true
      const startMs = new Date(task.planStartAt).getTime()
      return !Number.isNaN(startMs) && startMs > endMs
    }

    function formatRecurrenceBadge(rec, t) {
      const cron = legacyCronOf(rec)
      if (!cron) return ''
      const desc = describeCron(cron, t) || cron
      const spaceText = rec.execSpace === 'new_session' ? t('recurShortNew') : t('recurShortCurrent')
      return `↻ ${desc} · ${spaceText}`
    }

    function classifyScheduleBucket(task, nowMs = Date.now()) {
      const startMs = task.planStartAt ? new Date(task.planStartAt).getTime() : NaN
      const endMs = task.planEndAt ? new Date(task.planEndAt).getTime() : NaN
      const hasStart = !Number.isNaN(startMs)
      const hasEnd = !Number.isNaN(endMs)
      if (!hasStart && !hasEnd) return 'unscheduled'
      const isPending = !task.recurrence && (task.status === 'planned' || task.status === 'active')
      if (isPending && hasEnd && endMs < nowMs) return 'overdue'
      const d = new Date(nowMs)
      const todayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0).getTime()
      const todayEnd = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999).getTime()
      const dayOfWeek = (d.getDay() + 6) % 7 // Mon=0..Sun=6
      const weekEnd = new Date(d.getFullYear(), d.getMonth(), d.getDate() + (6 - dayOfWeek), 23, 59, 59, 999).getTime()
      const inRange = (lo, hi) => {
        if (hasStart && hasEnd) return startMs <= hi && endMs >= lo
        const anchor = hasEnd ? endMs : startMs
        return anchor >= lo && anchor <= hi
      }
      if (inRange(todayStart, todayEnd)) return 'today'
      if (inRange(todayEnd + 1, weekEnd)) return 'week'
      return 'later'
    }
