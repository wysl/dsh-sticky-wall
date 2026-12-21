// 离线自检：不启动宿主，用桩 ctx 验证 Host 半侧的存储、路由、工具注册开关与工具行为。
// 运行：node test/selftest.mjs

import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = fileURLToPath(new URL('..', import.meta.url))
const HOME = join(HERE, '.selftest-home')
process.env.DSH_HOME = HOME

rmSync(HOME, { recursive: true, force: true })
mkdirSync(join(HOME, 'dsh-todo'), { recursive: true })

const logs = []
const routes = []
let registered = []

const webCtx = {
  webServer: {
    register(route) {
      routes.push(route)
      return () => {
        const index = routes.indexOf(route)
        if (index >= 0) routes.splice(index, 1)
      }
    },
  },
  effect(fn) {
    const disposer = fn()
    return () => { if (typeof disposer === 'function') disposer() }
  },
}

let fakeCwd = 'E:\\dsh'

function makeContext() {
  return {
    logger: { info: (message) => logs.push(message), warn: (message) => logs.push(`warn: ${message}`) },
    tools: {
      register(definition) {
        registered.push(definition)
        return () => {
          const index = registered.indexOf(definition)
          if (index >= 0) registered.splice(index, 1)
        }
      },
    },
    effect(fn) {
      const disposer = fn()
      return () => { if (typeof disposer === 'function') disposer() }
    },
    on() {
      return () => {}
    },
    inject(names, callback) {
      if (names.indexOf('webServer') >= 0) return callback(webCtx)
      const scope = {
        effect(fn) {
          const disposer = fn()
          return () => { if (typeof disposer === 'function') disposer() }
        },
      }
      if (names.indexOf('workingDirectory') >= 0) scope.workingDirectory = { ensure: async () => fakeCwd }
      callback(scope)
    },
    get(name) {
      if (name === 'workspaceRegistry') {
        return { list: () => [{ id: 'ws-research', title: '研发', path: 'E:\\dsh' }] }
      }
      return undefined
    },
  }
}

async function callRoute(path, method, body, options = {}) {
  const pathname = path.split('?')[0]
  const route = routes.find((entry) => entry.path === `/dsh-todo/api${pathname}`)
  if (!route) throw new Error(`no route ${path}`)
  const chunks = body === undefined ? [] : [Buffer.from(typeof body === 'string' ? body : JSON.stringify(body), 'utf8')]
  const defaultHeaders = method !== 'GET' && method !== 'HEAD' ? { 'content-type': 'application/json' } : {}
  const request = {
    method,
    url: `/dsh-todo/api${path}`,
    headers: { ...defaultHeaders, ...(options.headers || {}) },
    async *[Symbol.asyncIterator]() {
      for (const chunk of chunks) yield chunk
    },
  }
  let status = 0
  let text = ''
  const response = {
    headersSent: false,
    writeHead(nextStatus) { status = nextStatus; this.headersSent = true },
    end(payload) { if (payload !== undefined) text = String(payload) },
  }
  await route.handler(request, response)
  let parsed = null
  try { parsed = JSON.parse(text) } catch { parsed = null }
  return { status, body: parsed, route }
}

const results = []
function check(label, condition, detail) {
  results.push({ label, ok: condition === true, detail })
  if (condition !== true) console.error(`FAIL  ${label}${detail ? ` — ${detail}` : ''}`)
  else console.log(`ok    ${label}`)
}

// ---------------------------------------------------------------- 默认关闭

writeFileSync(join(HOME, 'dsh-todo', 'config.json'), JSON.stringify({ llmTools: false }))
const { apply } = await import('../index.js')
apply(makeContext(), {})
check('默认配置下不注册任何工具', registered.length === 0, `registered=${registered.length}`)
check('默认设置落盘为 llmTools=false', JSON.parse(readFileSync(join(HOME, 'dsh-todo', 'config.json'), 'utf8')).llmTools === false)
check('路由已注册且要求登录', routes.length === 22 && routes.every((route) => route.auth === 'required'), `routes=${routes.length}`)

// ---------------------------------------------------------------- 普通便签

const created = await callRoute('/tasks', 'POST', { title: '写周报' })
check('只给正文即可创建', created.status === 200 && created.body?.ok === true, JSON.stringify(created.body))
const plain = created.body?.data?.task
check('全部可选字段留空 = 普通便签',
  plain.workspaceId === null && plain.sessionId === null && plain.planStartAt === null && plain.planEndAt === null && plain.attachments.length === 0,
  JSON.stringify(plain))

const state = await callRoute('/state', 'GET')
const pkgVersion = JSON.parse(readFileSync(join(HERE, 'package.json'), 'utf8')).version
check('state 返回任务与设置',
  state.body?.data?.tasks?.length === 1 && state.body?.data?.config?.llmTools === false,
  JSON.stringify(state.body?.data?.config))
check('state 版本号与 package.json 同步', state.body?.data?.version === pkgVersion, `${state.body?.data?.version} vs ${pkgVersion}`)
check('state 带工作区清单供关联',
  Array.isArray(state.body?.data?.workspaces) && state.body.data.workspaces[0].id === 'ws-research')

const badCt = await callRoute('/tasks', 'POST', { title: '跨站表单' }, { headers: { 'content-type': 'text/plain' } })
check('POST 非 application/json 返回 415 阻断 CSRF',
  badCt.status === 415 && badCt.body?.code === 'UNSUPPORTED_MEDIA_TYPE',
  JSON.stringify(badCt.body))
const pickGet = await callRoute('/pick-file', 'GET')
check('/pick-file 拒绝非 POST 请求返回 405', pickGet.status === 405, `status=${pickGet.status}`)
const pickBadCt = await callRoute('/pick-file', 'POST', {}, { headers: { 'content-type': 'text/plain' } })
check('/pick-file 强制 application/json 返回 415', pickBadCt.status === 415, `status=${pickBadCt.status}`)

// ---------------------------------------------------------------- 可选字段

const full = await callRoute('/tasks', 'POST', {
  title: '评审设计稿',
  note: '带附件和时间',
  status: 'active',
  workspaceId: 'ws-research',
  planStartAt: '2026-11-25T09:00',
  planEndAt: '2026-11-25T18:00',
  attachments: [{ name: '设计稿', path: 'E:\\docs\\design.md' }],
})
const rich = full.body?.data?.task
check('可选字段可以一起填', rich?.workspaceId === 'ws-research' && rich?.status === 'active' && rich?.attachments?.length === 1,
  JSON.stringify(rich))
check('时间按 ISO 归一化', typeof rich?.planStartAt === 'string' && rich.planStartAt.includes('T'), rich?.planStartAt)

const badStatus = await callRoute('/tasks', 'POST', { title: '非法状态', status: 'blocked' })
check('拒绝第五种状态', badStatus.status === 400 && /status must be one of/.test(badStatus.body?.error || ''), String(badStatus.body?.error))
check('状态错误带稳定错误码', badStatus.body?.code === 'STATUS_INVALID', String(badStatus.body?.code))

const missingUpdate = await callRoute('/tasks/update', 'POST', { id: 'todo_nope', patch: { status: 'done' } })
check('改不存在的便签返回 404 与 NOT_FOUND',
  missingUpdate.status === 404 && missingUpdate.body?.code === 'NOT_FOUND',
  JSON.stringify(missingUpdate.body))

const openMissing = await callRoute('/open', 'POST', { path: join(HOME, 'definitely-not-here.md') })
check('打开不存在的附件返回 404 而不启动进程',
  openMissing.status === 404 && openMissing.body?.code === 'NOT_FOUND',
  JSON.stringify(openMissing.body))

const secretFile = join(HOME, 'secret-unregistered.txt')
writeFileSync(secretFile, 'top-secret-data', 'utf8')
const readUnreg = await callRoute(`/file?path=${encodeURIComponent(secretFile)}`, 'GET')
check('/file 拒绝读取未登记在便签中的任意本地文件',
  readUnreg.status === 404 && readUnreg.body?.code === 'NOT_FOUND',
  JSON.stringify(readUnreg.body))
const openUnreg = await callRoute('/open', 'POST', { path: secretFile })
check('/open 拒绝打开未登记在便签中的任意本地文件',
  openUnreg.status === 404 && openUnreg.body?.code === 'NOT_FOUND',
  JSON.stringify(openUnreg.body))

const registeredTxt = join(HOME, 'attached-doc.txt')
const registeredBat = join(HOME, 'attached-script.bat')
writeFileSync(registeredTxt, 'hello sticky wall', 'utf8')
writeFileSync(registeredBat, '@echo off\n', 'utf8')
await callRoute('/tasks/update', 'POST', {
  id: rich.id,
  patch: { addAttachments: [{ name: '文本', path: registeredTxt }, { name: '脚本', path: registeredBat }] },
})
const readReg = await callRoute(`/file?path=${encodeURIComponent(registeredTxt)}`, 'GET')
check('/file 允许读取已登记的附件并正确返回内容',
  readReg.status === 200 && Buffer.from(readReg.body?.data?.base64 || '', 'base64').toString('utf8') === 'hello sticky wall',
  JSON.stringify(readReg.body).slice(0, 120))
const openExec = await callRoute('/open', 'POST', { path: registeredBat })
check('/open 拦截已登记的可执行/脚本附件',
  openExec.status === 400 && openExec.body?.code === 'ATTACHMENT_INVALID',
  JSON.stringify(openExec.body))

const quotedAtt = await callRoute('/tasks/update', 'POST', {
  id: rich.id,
  patch: { addAttachments: [{ path: `"${registeredTxt}"` }] },
})
check('粘贴带双引号的本地文件路径自动去除引号',
  quotedAtt.status === 200 && quotedAtt.body?.data?.task?.attachments?.some((a) => a.path === registeredTxt && !a.missing),
  JSON.stringify(quotedAtt.body?.data?.task?.attachments))

const inverted = await callRoute('/tasks/update', 'POST', {
  id: rich.id,
  patch: { planStartAt: '2026-11-26T09:00', planEndAt: '2026-11-25T09:00' },
})
check('起止时间倒置只提示不拦截',
  inverted.body?.ok === true && typeof inverted.body?.data?.warning === 'string',
  JSON.stringify(inverted.body?.data?.warning))

const cleared = await callRoute('/tasks/update', 'POST', {
  id: rich.id,
  patch: { clear: ['workspaceId', 'planStartAt', 'planEndAt', 'attachments'] },
})
const clearedTask = cleared.body?.data?.task
check('清空可选字段回到普通便签',
  clearedTask?.workspaceId === null && clearedTask?.planStartAt === null && clearedTask?.attachments.length === 0,
  JSON.stringify(clearedTask))

// ---------------------------------------------------------------- 开关与工具

const enabled = await callRoute('/config', 'POST', { llmTools: true })
check('设置开启写入文件', enabled.body?.data?.llmTools === true
  && JSON.parse(readFileSync(join(HOME, 'dsh-todo', 'config.json'), 'utf8')).llmTools === true)
check('开启后只注册按需加载入口',
  registered.length === 1 && registered[0].name === 'todo_load_tools',
  registered.map((tool) => tool.name).join(','))

// 模拟调用该入口的 agent：作用域内注册的工具单独收集。
const agentRegistered = []
const fakeAgent = {
  id: 'agent-selftest',
  ctx: {
    tools: {
      register(definition) {
        agentRegistered.push(definition)
        return () => {
          const index = agentRegistered.indexOf(definition)
          if (index >= 0) agentRegistered.splice(index, 1)
        }
      },
    },
  },
}
const loader = registered[0]
const loadedText = (await loader.execute({}, { agent: fakeAgent })).text
check('加载入口调用后出现十八个工具',
  agentRegistered.length === 18
  && agentRegistered.map((tool) => tool.name).sort().join(',') === 'todo_archive,todo_arrange,todo_bulk_update,todo_create,todo_delete,todo_duplicate,todo_empty_trash,todo_export,todo_import,todo_labels,todo_list,todo_postpone,todo_restore,todo_split,todo_stats,todo_trash,todo_unarchive,todo_update',
  `${agentRegistered.map((tool) => tool.name).join(',')} :: ${loadedText}`)

const againText = (await loader.execute({}, { agent: fakeAgent })).text
check('重复调用不会重复注册', agentRegistered.length === 18 && /already loaded/.test(againText), againText)
const noAgentText = (await loader.execute({}, {})).text
check('没有 agent 上下文时不加载', agentRegistered.length === 18 && /No agent context/.test(noAgentText), noAgentText)

const listTool = agentRegistered.find((tool) => tool.name === 'todo_list')
const createTool = agentRegistered.find((tool) => tool.name === 'todo_create')
const updateTool = agentRegistered.find((tool) => tool.name === 'todo_update')
const splitTool = agentRegistered.find((tool) => tool.name === 'todo_split')
const deleteTool = agentRegistered.find((tool) => tool.name === 'todo_delete')

// 只留一张待完成便签，验证默认只列 pending。
await callRoute('/tasks/update', 'POST', { id: rich.id, patch: { status: 'done' } })
const listText = (await listTool.execute({}, {})).text
check('todo_list 默认只列待完成', listText.includes('写周报'), listText)
check('todo_list 不列已完成', listText.includes('评审设计稿') === false, listText)
check('普通便签在列表里有标记', /plain note/.test(listText), listText)

const createdPlain = await callRoute('/tasks', 'POST', { title: '整理素材' })
const plainId = createdPlain.body?.data?.task?.id
const updatedText = (await updateTool.execute({
  id: plainId,
  status: 'active',
  workspaceId: 'ws-research',
  planStartAt: '2026-11-27T10:00',
}, {})).text
check('todo_update 改状态与工作区', /Updated/.test(updatedText) && /active/.test(updatedText), updatedText)

const splitText = (await splitTool.execute({ id: plainId, subtasks: ['收集图片', '写图注'] }, {})).text
check('todo_split 生成两张子便签', /into 2 note/.test(splitText), splitText)
const afterSplit = await callRoute('/state', 'GET')
const children = afterSplit.body.data.tasks.filter((task) => task.parentId === plainId)
check('子便签带 parentId 且继承父状态', children.length === 2 && children.every((task) => task.status === 'active'),
  JSON.stringify(children.map((task) => [task.title, task.status])))
const childId = children[0].id
await callRoute('/tasks/update', 'POST', { id: childId, patch: { status: 'done' } })
let cascadeState = (await callRoute('/state', 'GET')).body.data.tasks
check('子完成不推父完成', cascadeState.find((t) => t.id === plainId).status === 'active' && cascadeState.find((t) => t.id === childId).status === 'done',
  JSON.stringify([cascadeState.find((t) => t.id === plainId).status, cascadeState.find((t) => t.id === childId).status]))
await callRoute('/tasks/update', 'POST', { id: plainId, patch: { status: 'done' } })
cascadeState = (await callRoute('/state', 'GET')).body.data.tasks
check('父状态级联到全部子', cascadeState.filter((t) => t.parentId === plainId).every((t) => t.status === 'done'),
  JSON.stringify(cascadeState.filter((t) => t.parentId === plainId).map((t) => t.status)))
await callRoute('/tasks/update', 'POST', { id: childId, patch: { status: 'planned' } })
cascadeState = (await callRoute('/state', 'GET')).body.data.tasks
check('子规划回溯父规划', cascadeState.find((t) => t.id === plainId).status === 'planned',
  cascadeState.find((t) => t.id === plainId).status)

// split：对已完成父任务拆出 planned 子任务时，父任务本身也必须回溯为 planned
await callRoute('/tasks/update', 'POST', { id: plainId, patch: { status: 'done' } })
await splitTool.execute({ id: plainId, subtasks: ['返工子任务'], status: 'planned' }, {})
const afterPlannedSplit = (await callRoute('/state', 'GET')).body.data.tasks
check('split 拆出 planned 子任务时父任务自身回溯为 planned',
  afterPlannedSplit.find((t) => t.id === plainId)?.status === 'planned',
  afterPlannedSplit.find((t) => t.id === plainId)?.status)

// split 原子性：第 2 条子任务校验失败时，第 1 条不能残留在内存中
const countBeforeBadSplit = (await callRoute('/state', 'GET')).body.data.tasks.length
const badSplitErr = await splitTool.execute({ id: plainId, subtasks: ['不应残留', ''] }, {}).then(() => null, (e) => e)
const countAfterBadSplit = (await callRoute('/state', 'GET')).body.data.tasks.length
check('split 校验中途失败不污染内存',
  Boolean(badSplitErr) && countBeforeBadSplit === countAfterBadSplit,
  `before=${countBeforeBadSplit} after=${countAfterBadSplit} err=${badSplitErr}`)

const createdViaTool = await createTool.execute({ title: '工具新建的便签', note: '由 todo_create 创建' }, {})
check('todo_create 直接新建便签', /Created \[todo_/.test(createdViaTool.text), createdViaTool.text)
const afterCreate = await callRoute('/state', 'GET')
const toolNote = afterCreate.body.data.tasks.find((task) => task.title === '工具新建的便签')
check('todo_create 只给标题 = 普通便签且已落盘',
  toolNote && toolNote.status === 'planned' && toolNote.workspaceId === null
  && toolNote.planStartAt === null && toolNote.attachments.length === 0
  && typeof toolNote.x === 'number' && typeof toolNote.y === 'number',
  JSON.stringify(toolNote))
const createNoTitle = await createTool.execute({ note: '没有标题' }, {}).then(() => null, (error) => error)
check('todo_create 缺标题被拒绝', createNoTitle && /title is required/.test(createNoTitle.message), String(createNoTitle))

fakeCwd = 'E:\\dsh\\packages\\subapp'
const autoWs = await createTool.execute({ title: '自动关联工作区' }, { agent: { id: 'agent-selftest' } })
check('todo_create 省略 workspaceId 自动关联 Windows 子目录工作区', /workspace 研发/.test(autoWs.text), autoWs.text)
const autoWsState = await callRoute('/state', 'GET')
const autoWsTask = autoWsState.body.data.tasks.find((task) => task.title === '自动关联工作区')
check('自动关联落盘为 ws-research', autoWsTask && autoWsTask.workspaceId === 'ws-research', JSON.stringify(autoWsTask && autoWsTask.workspaceId))
check('todo_create 省略 sessionId 自动关联当前会话', autoWsTask && autoWsTask.sessionId === 'agent-selftest' && /session agent-selftest/.test(autoWs.text), JSON.stringify([autoWsTask?.sessionId, autoWs.text]))

// ---------------------------------------------------------------- 会话关联与 SSE 实时推送

const optOutSession = await createTool.execute({ title: '显式不关联会话', sessionId: '' }, { agent: { id: 'agent-selftest' } })
const optOutTask = (await callRoute('/state', 'GET')).body.data.tasks.find((t) => t.title === '显式不关联会话')
check('todo_create 传 sessionId="" 不自动关联会话', optOutTask && optOutTask.sessionId === null, JSON.stringify([optOutTask?.sessionId, optOutSession.text]))
await deleteTool.execute({ id: optOutTask.id }, {})

const sesListHit = (await listTool.execute({ status: 'all', session: 'agent-selftest' }, {})).text
check('todo_list session 过滤命中关联会话', sesListHit.includes('自动关联工作区') && !sesListHit.includes('写周报'), sesListHit)

const sesSplit = await splitTool.execute({ id: autoWsTask.id, subtasks: ['会话子任务'] }, {})
const sesChild = (await callRoute('/state', 'GET')).body.data.tasks.find((t) => t.title === '会话子任务')
check('todo_split 子任务默认继承父 sessionId', sesChild && sesChild.sessionId === 'agent-selftest', JSON.stringify([sesChild?.sessionId, sesSplit.text]))
await deleteTool.execute({ id: sesChild.id }, {})

const sesCleared = await callRoute('/tasks/update', 'POST', { id: autoWsTask.id, patch: { clear: ['sessionId'] } })
check('clear: ["sessionId"] 可解除会话关联', sesCleared.body?.data?.task?.sessionId === null, JSON.stringify(sesCleared.body?.data?.task?.sessionId))
await callRoute('/tasks/update', 'POST', { id: autoWsTask.id, patch: { sessionId: 'agent-selftest' } })

// SSE /events 路由测试
const ssePost = await callRoute('/events', 'POST', {})
check('SSE /events 拒绝非 GET 请求返回 405', ssePost.status === 405, `status=${ssePost.status}`)

const eventsRoute = routes.find((r) => r.path === '/dsh-todo/api/events')
const sseChunks = []
const closeHandlers = []
const sseReq = {
  method: 'GET',
  url: '/dsh-todo/api/events',
  headers: {},
  on(ev, fn) { if (ev === 'close') closeHandlers.push(fn) },
}
let sseStatus = 0
let sseHeaders = {}
const sseRes = {
  headersSent: false,
  writableEnded: false,
  destroyed: false,
  writeHead(s, h) { sseStatus = s; sseHeaders = h; this.headersSent = true },
  flushHeaders() {},
  write(chunk) { sseChunks.push(String(chunk)) },
  end() { this.writableEnded = true },
  on() {},
}
await eventsRoute.handler(sseReq, sseRes)
check('SSE /events 返回 text/event-stream 并立刻发送 ready',
  sseStatus === 200
  && /text\/event-stream/.test(sseHeaders['content-type'] || '')
  && sseChunks.some((c) => c.startsWith('event: ready\n') && /"rev":\d+/.test(c)),
  JSON.stringify([sseStatus, sseHeaders['content-type'], sseChunks[0]]))

const revBeforePush = (await callRoute('/state', 'GET')).body?.data?.rev
const panelCreated = await callRoute('/tasks', 'POST', { title: 'SSE 面板测试', sessionId: 'ses-panel-1' })
const panelEvt = sseChunks.find((c) => c.startsWith('event: change\n') && c.includes(panelCreated.body.data.task.id))
check('面板写操作立刻通过 SSE 广播 source=panel',
  Boolean(panelEvt) && /"source":"panel"/.test(panelEvt) && /"reason":"create"/.test(panelEvt),
  String(panelEvt))

await updateTool.execute({ id: panelCreated.body.data.task.id, status: 'active' }, {})
const agentEvt = sseChunks.find((c) => c.startsWith('event: change\n') && /"source":"agent"/.test(c) && c.includes(panelCreated.body.data.task.id))
check('Agent 工具写操作立刻通过 SSE 广播 source=agent',
  Boolean(agentEvt) && /"reason":"update"/.test(agentEvt),
  String(agentEvt))

const revAfterPush = (await callRoute('/state', 'GET')).body?.data?.rev
check('state.rev 随写操作单调递增', typeof revBeforePush === 'number' && revAfterPush > revBeforePush, `${revBeforePush} -> ${revAfterPush}`)

const countBeforeClose = sseChunks.length
for (const fn of closeHandlers) fn()
await deleteTool.execute({ id: panelCreated.body.data.task.id }, {})
check('SSE 连接关闭后自动退订不再写入', sseChunks.length === countBeforeClose, `${countBeforeClose} -> ${sseChunks.length}`)

fakeCwd = 'E:\\dsh-other\\app'
await createTool.execute({ title: '不误关联前缀相似路径' }, { agent: { id: 'agent-selftest' } })
const nonMatchTask = (await callRoute('/state', 'GET')).body.data.tasks.find((task) => task.title === '不误关联前缀相似路径')
check('前缀相似但非子目录不误关联工作区', nonMatchTask && nonMatchTask.workspaceId === null, JSON.stringify(nonMatchTask?.workspaceId))
await deleteTool.execute({ id: nonMatchTask.id }, {})
fakeCwd = 'E:\\dsh'

const verboseText = (await listTool.execute({ status: 'all', includeBody: true }, {})).text
check('todo_list includeBody 输出正文与附件明细', /body:/.test(verboseText) && verboseText.includes('带附件和时间'), verboseText.slice(0, 200))
const pagedText = (await listTool.execute({ status: 'all', limit: 1, offset: 1 }, {})).text
check('todo_list offset 翻页回显 matched/offset', /1 shown of \d+ matched/.test(pagedText) && /offset 1/.test(pagedText), pagedText.slice(0, 120))
const deletedText = (await deleteTool.execute({ id: autoWsTask.id }, {})).text
check('todo_delete 删除便签', /Deleted \[/.test(deletedText), deletedText)
const trashTool = agentRegistered.find((tool) => tool.name === 'todo_trash')
const trashNonEmptyText = (await trashTool.execute({}, {})).text
check('todo_trash 真实列出回收站中的已删便签',
  trashNonEmptyText.includes(autoWsTask.id) && trashNonEmptyText.includes('自动关联工作区'),
  trashNonEmptyText)
const afterDeleteWs = await callRoute('/state', 'GET')
check('删除后墙上不再有该便签', !afterDeleteWs.body.data.tasks.some((task) => task.id === autoWsTask.id), deletedText)

const restoreTool = agentRegistered.find((tool) => tool.name === 'todo_restore')
const bulkTool = agentRegistered.find((tool) => tool.name === 'todo_bulk_update')
const arrangeTool = agentRegistered.find((tool) => tool.name === 'todo_arrange')
const restoredText = (await restoreTool.execute({ id: autoWsTask.id }, {})).text
check('todo_restore 从回收站恢复', /Restored \[/.test(restoredText), restoredText)
const exportRes = await callRoute('/export', 'GET')
check('导出含当前便签', exportRes.body?.ok === true && exportRes.body.data.tasks.some((task) => task.id === autoWsTask.id), JSON.stringify(exportRes.body?.data?.tasks?.length))
const importMerge = await callRoute('/import', 'POST', { mode: 'merge', tasks: [{ id: 'todo_imp1', title: '导入合并' }, { id: autoWsTask.id, title: '重复应跳过' }] })
check('导入 merge 补新跳重', importMerge.body?.data?.added === 1 && importMerge.body?.data?.skipped === 1, JSON.stringify(importMerge.body?.data))
const bulkText = (await bulkTool.execute({ ids: ['todo_imp1', autoWsTask.id], status: 'done' }, {})).text
check('todo_bulk_update 批量改状态', /Bulk updated 2/.test(bulkText), bulkText)
const badBulk = await callRoute('/tasks/bulk', 'POST', { ids: ['todo_imp1'], patch: { status: 'planned', color: 'rainbow' } })
const afterBadBulk = (await callRoute('/state', 'GET')).body.data.tasks.find((t) => t.id === 'todo_imp1')
check('bulkUpdate 校验失败不产生部分内存修改',
  badBulk.status === 400 && afterBadBulk?.status === 'done',
  `status=${badBulk.status} taskStatus=${afterBadBulk?.status}`)
const preArrangeTasks = (await callRoute('/state', 'GET')).body.data.tasks
const expectedArrangeCount = preArrangeTasks.filter((t) => !t.archived && !t.parentId).length
const arrangeText = (await arrangeTool.execute({ columns: 2 }, {})).text
check('todo_arrange 仅整理未归档主便签（排除归档与子任务）',
  arrangeText === `Arranged ${expectedArrangeCount} note(s) into a grid`,
  `${arrangeText} (expected ${expectedArrangeCount})`)
const archRes = await callRoute('/tasks/archive', 'POST', { ids: ['todo_imp1'] })
check('归档置位 archived', archRes.body?.data?.count === 1, JSON.stringify(archRes.body))
const archState = await callRoute('/state', 'GET')
check('归档后 task.archived=true', archState.body.data.tasks.find((t) => t.id === 'todo_imp1')?.archived === true, 'archived flag')
const expectPending = archState.body.data.tasks.filter((t) => (t.status === 'planned' || t.status === 'active') && t.archived !== true && !t.parentId).length
check('pending 排除归档与子任务', archState.body.data.pending === expectPending, `pending=${archState.body.data.pending} expect=${expectPending}`)
const unarchRes = await callRoute('/tasks/unarchive', 'POST', { ids: ['todo_imp1'] })
check('取消归档还原', unarchRes.body?.data?.count === 1, JSON.stringify(unarchRes.body))
const archTool = agentRegistered.find((tool) => tool.name === 'todo_archive')
const archToolText = (await archTool.execute({ ids: ['todo_imp1'] }, {})).text
check('todo_archive 工具可用', /Archived 1/.test(archToolText), archToolText)
const dupTool = agentRegistered.find((tool) => tool.name === 'todo_duplicate')
const dupText = (await dupTool.execute({ id: 'todo_imp1' }, {})).text
check('todo_duplicate 复制', /Duplicated as \[todo_/.test(dupText), dupText)
const longTask = (await callRoute('/tasks', 'POST', { title: '长'.repeat(200) })).body.data.task
const dupLong = await callRoute('/tasks/duplicate', 'POST', { id: longTask.id })
check('200 字标题复制自动截断且不报错',
  dupLong.status === 200 && dupLong.body?.data?.task?.title?.length <= 200 && dupLong.body.data.task.title.endsWith('(副本)'),
  JSON.stringify(dupLong.body).slice(0, 120))
await callRoute('/tasks/delete', 'POST', { id: longTask.id })
await callRoute('/tasks/delete', 'POST', { id: dupLong.body.data.task.id })
const postTool = agentRegistered.find((tool) => tool.name === 'todo_postpone')
const postText = (await postTool.execute({ id: 'todo_imp1', days: 2 }, {})).text
check('todo_postpone 延期', /Postponed \[todo_imp1\] by 2/.test(postText), postText)
const statsTool = agentRegistered.find((tool) => tool.name === 'todo_stats')
const statsText = (await statsTool.execute({}, {})).text
check('todo_stats 概览', /"pending":/.test(statsText) && /"archived":/.test(statsText), statsText)
const expTool = agentRegistered.find((tool) => tool.name === 'todo_export')
const expText = (await expTool.execute({ format: 'csv' }, {})).text
check('todo_export csv', expText.startsWith('id,title,status,archived,workspaceId,sessionId'), expText.slice(0, 60))
const impTool = agentRegistered.find((tool) => tool.name === 'todo_import')
let impGate = ''
try { await impTool.execute({ mode: 'replace', tasks: [{ title: 'x' }] }, {}) } catch (e) { impGate = String(e.message || e) }
check('todo_import replace 需 confirm', /confirm/.test(impGate), impGate)
const impText = (await impTool.execute({ mode: 'merge', tasks: [{ title: '导入测试' }] }, {})).text
check('todo_import merge', /added 1/.test(impText), impText)
const trashText = (await trashTool.execute({}, {})).text
check('todo_trash 列表', typeof trashText === 'string', trashText.slice(0, 60))
const newColor = await callRoute('/tasks/update', 'POST', { id: 'todo_imp1', patch: { color: 'kraft' } })
check('新纸色 kraft 可用', newColor.body?.data?.task?.color === 'kraft', JSON.stringify(newColor.body).slice(0, 120))
const labSet = await callRoute('/tasks/update', 'POST', { id: 'todo_imp1', patch: { labels: { env: 'gray', team: 'infra' } } })
check('标签 K/V 设定', labSet.body?.data?.task?.labels?.env === 'gray', JSON.stringify(labSet.body?.data?.task?.labels))
const labTool = agentRegistered.find((tool) => tool.name === 'todo_list')
const labText = (await labTool.execute({ status: 'all', archived: 'include', label: 'env=gray' }, {})).text
check('todo_list label=k=v 查询', labText.includes('todo_imp1'), labText.slice(0, 120))
const labNone = (await labTool.execute({ status: 'all', archived: 'include', label: 'env=prod' }, {})).text
check('todo_list label 不匹配排除', !labNone.includes('todo_imp1'), labNone.slice(0, 120))
const labKeyOnly = (await labTool.execute({ status: 'all', archived: 'include', label: 'team' }, {})).text
check('todo_list label=key 存在性', labKeyOnly.includes('todo_imp1'), labKeyOnly.slice(0, 120))
const defSet = await callRoute('/config', 'POST', { labelDefs: { env: ['gray', 'prod'], team: ['infra'] } })
check('标签注册表写入 config', defSet.body?.data?.labelDefs?.env?.length === 2, JSON.stringify(defSet.body?.data?.labelDefs))
const labReg = await callRoute('/labels', 'GET')
check('/labels 返回注册表+在用计数', labReg.body?.data?.defs?.env?.length === 2 && labReg.body?.data?.inUse?.env?.gray >= 1, JSON.stringify(labReg.body?.data).slice(0, 160))
const labRegTool = agentRegistered.find((tool) => tool.name === 'todo_labels')
const labRegText = (await labRegTool.execute({}, {})).text
check('todo_labels 工具', /"defs"/.test(labRegText) && /"inUse"/.test(labRegText), labRegText.slice(0, 120))
await callRoute('/tasks/update', 'POST', { id: 'todo_imp1', patch: { labels: { env: 'gray', svc: '平台/客户端api' } } })
const prefixHit = (await labTool.execute({ status: 'all', archived: 'include', label: 'svc=平台/' }, {})).text
check('label 前缀匹配（路径所属）', prefixHit.includes('todo_imp1'), prefixHit.slice(0, 120))
const prefixMiss = (await labTool.execute({ status: 'all', archived: 'include', label: 'svc=客户端/' }, {})).text
check('label 前缀不匹配排除', !prefixMiss.includes('todo_imp1'), prefixMiss.slice(0, 120))
const keyRes = await callRoute('/tasks/update', 'POST', { id: 'todo_imp1', patch: { labels: { 'bad key': 'x' } } })
check('非法标签键报 LABEL_KEY_INVALID', /LABEL_KEY_INVALID/.test(JSON.stringify(keyRes.body)), JSON.stringify(keyRes.body).slice(0, 160))
const expJson = await callRoute('/export', 'GET')
check('导出携带 labelDefs', expJson.body?.data?.labelDefs && Array.isArray(expJson.body.data.labelDefs.env), JSON.stringify(expJson.body?.data?.labelDefs))
const expToolJson = JSON.parse((await expTool.execute({ format: 'json' }, {})).text)
check('todo_export json 携带 labelDefs', expToolJson.labelDefs && Array.isArray(expToolJson.labelDefs.env), JSON.stringify(expToolJson.labelDefs))
await impTool.execute({ mode: 'merge', content: JSON.stringify({ tasks: [], labelDefs: { region: ['ap'] } }) }, {})
const defsViaTool = (await callRoute('/labels', 'GET')).body?.data?.defs
check('todo_import content 保留 labelDefs', Array.isArray(defsViaTool?.region) && defsViaTool.region.includes('ap'), JSON.stringify(defsViaTool))
const impDefs = await callRoute('/import', 'POST', { mode: 'merge', tasks: [], labelDefs: { env: ['staging'], zone: ['cn'] } })
const defsAfter = (await callRoute('/labels', 'GET')).body?.data?.defs
check('merge 导入并集恢复注册表', impDefs.body?.data?.added === 0 && defsAfter.env.includes('staging') && defsAfter.env.includes('gray') && Array.isArray(defsAfter.zone), JSON.stringify(defsAfter))
const bulkLab = await callRoute('/tasks/bulk', 'POST', { ids: ['todo_imp1'], patch: { labels: { env: 'prod' } } })
check('批量标签替换', bulkLab.body?.data?.updated === 1, JSON.stringify(bulkLab.body))
const listDefault = (await listTool.execute({ status: 'all' }, {})).text
check('todo_list 默认排除归档', !listDefault.includes('todo_imp1'), listDefault.slice(0, 200))
const listOnly = (await listTool.execute({ status: 'all', archived: 'only' }, {})).text
check('todo_list archived=only 只列归档且带标记', listOnly.includes('todo_imp1') && /-> archived/.test(listOnly), listOnly.slice(0, 200))
const listInclude = (await listTool.execute({ status: 'all', archived: 'include' }, {})).text
check('todo_list archived=include 混合且带标记', listInclude.includes('todo_imp1') && /-> archived/.test(listInclude), listInclude.slice(0, 200))
const trashRes = await callRoute('/trash', 'GET')
check('回收站列表可读', trashRes.body?.ok === true && Array.isArray(trashRes.body.data.items), JSON.stringify(trashRes.body?.data))
const emptyRes = await callRoute('/trash/empty', 'POST')
check('清空回收站', emptyRes.body?.ok === true, JSON.stringify(emptyRes.body))

const disabled = await callRoute('/config', 'POST', { llmTools: false })
check('关闭后入口与已加载工具都撤销',
  disabled.body?.data?.llmTools === false && registered.length === 0 && agentRegistered.length === 0,
  `registered=${registered.length} agent=${agentRegistered.length}`)

// ---------------------------------------------------------------- 摆放、纸色与整理

const posA = (await callRoute('/tasks', 'POST', { title: '摆放 A', x: 40, y: 60, color: 'mint' })).body.data.task
check('创建时写入位置与纸色', posA.x === 40 && posA.y === 60 && posA.color === 'mint', JSON.stringify(posA))

const posB = (await callRoute('/tasks', 'POST', { title: '摆放 B' })).body.data.task
check('没有位置时自动补网格与默认纸色',
  typeof posB.x === 'number' && typeof posB.y === 'number' && posB.color === 'cream',
  JSON.stringify(posB))

const badColor = await callRoute('/tasks', 'POST', { title: '坏纸色', color: 'rainbow' })
check('拒绝预选色之外的纸色',
  badColor.status === 400 && badColor.body?.code === 'COLOR_INVALID',
  JSON.stringify(badColor.body))

const badPos = await callRoute('/tasks/update', 'POST', { id: posA.id, patch: { x: -5 } })
check('拒绝负数坐标',
  badPos.status === 400 && badPos.body?.code === 'POSITION_INVALID',
  JSON.stringify(badPos.body))

const arranged = await callRoute('/tasks/arrange', 'POST', {
  positions: [{ id: posA.id, x: 100, y: 120 }, { id: posB.id, x: 364, y: 120 }],
})
check('arrange 批量保存位置',
  arranged.body?.ok === true && arranged.body?.data?.count === 2,
  JSON.stringify(arranged.body))

const afterArrange = await callRoute('/state', 'GET')
const arrangedTasks = afterArrange.body.data.tasks.filter((task) => [posA.id, posB.id].includes(task.id))
check('位置持久化', arrangedTasks.every((task) => task.x >= 100)
  && arrangedTasks.find((task) => task.id === posB.id)?.x === 364,
  JSON.stringify(arrangedTasks.map((task) => [task.title, task.x, task.y])))

const badArrange = await callRoute('/tasks/arrange', 'POST', { positions: [{ id: 'todo_nope', x: 1, y: 2 }] })
check('arrange 拒绝不存在的便签',
  badArrange.status === 404 && badArrange.body?.code === 'NOT_FOUND',
  JSON.stringify(badArrange.body))

// ---------------------------------------------------------------- 外部直写热重载

const beforeExternal = await callRoute('/state', 'GET')
const externalTasks = beforeExternal.body.data.tasks.map((task) => ({ ...task }))
externalTasks.push({
  id: 'todo_external1',
  title: '外部写入的便签',
  status: 'planned',
  createdAt: '2026-11-25T00:00:00.000Z',
  updatedAt: '2026-11-25T00:00:00.000Z',
})
writeFileSync(join(HOME, 'dsh-todo', 'tasks.json'), JSON.stringify({ version: 1, tasks: externalTasks }))
const externalList = (await listTool.execute({ status: 'all', limit: 50 }, {})).text
check('外部直写 tasks.json 后无需重启即可看到', externalList.includes('外部写入的便签'), externalList)
const externalUpdated = await updateTool.execute({ id: 'todo_external1', status: 'active' }, {})
check('外部写入的便签可以直接修改', /Updated \[todo_external1\]/.test(externalUpdated.text), externalUpdated.text)
const afterExternal = JSON.parse(readFileSync(join(HOME, 'dsh-todo', 'tasks.json'), 'utf8'))
check('回写不丢外部便签也不丢原有便签',
  afterExternal.tasks.some((task) => task.id === 'todo_external1' && task.status === 'active')
  && afterExternal.tasks.length === externalTasks.length,
  JSON.stringify(afterExternal.tasks.map((task) => task.id)))

// ---------------------------------------------------------------- 删除与留档

const removed = await callRoute('/tasks/delete', 'POST', { id: plainId })
const afterDelete = await callRoute('/state', 'GET')
check('删除父便签不连带删除子便签',
  removed.body?.ok === true
  && afterDelete.body.data.tasks.filter((task) => task.title === '收集图片').every((task) => task.parentId === null),
  JSON.stringify(removed.body?.data))

// ---------------------------------------------------------------- 旧数据迁移

writeFileSync(join(HOME, 'dsh-todo', 'tasks.json'), JSON.stringify({
  version: 1,
  tasks: [
    { id: 'todo_legacy1', title: '旧便签一', status: 'planned', planStartAt: null, updatedAt: '2026-11-20T00:00:00.000Z', createdAt: '2026-11-20T00:00:00.000Z' },
    { id: 'todo_legacy2', title: '旧便签二', status: 'planned', planStartAt: null, updatedAt: '2026-11-21T00:00:00.000Z', createdAt: '2026-11-21T00:00:00.000Z' },
  ],
}))
apply(makeContext(), {})
const migratedTasks = JSON.parse(readFileSync(join(HOME, 'dsh-todo', 'tasks.json'), 'utf8')).tasks
check('旧数据自动补位置与纸色',
  migratedTasks.every((task) => typeof task.x === 'number' && typeof task.y === 'number')
  && migratedTasks.every((task) => task.color === 'cream')
  && migratedTasks[0].x === 24 && migratedTasks[1].x === 268,
  JSON.stringify(migratedTasks.map((task) => [task.title, task.x, task.y, task.color])))

// ---------------------------------------------------------------- 坏文件留档

writeFileSync(join(HOME, 'dsh-todo', 'tasks.json'), '{ broken json')
apply(makeContext(), {})
const moved = readFileSync(join(HOME, 'dsh-todo', 'tasks.json'), 'utf8')
check('坏掉的任务文件被重置为空清单', moved.includes('"tasks": []'))
const corruptBackups = readdirSync(join(HOME, 'dsh-todo')).filter((name) => name.startsWith('tasks.json.corrupt-'))
check('非法 JSON 改名留档而不是静默覆盖',
  corruptBackups.length === 1
  && readFileSync(join(HOME, 'dsh-todo', corruptBackups[0]), 'utf8').includes('{ broken json'),
  corruptBackups.join(','))

writeFileSync(join(HOME, 'dsh-todo', 'tasks.json'), JSON.stringify({ version: 1, nope: true }))
apply(makeContext(), {})
const shapeBackups = readdirSync(join(HOME, 'dsh-todo')).filter((name) => name.startsWith('tasks.json.corrupt-')).sort()
check('合法 JSON 但结构不对也留档',
  shapeBackups.length >= 1
  && readFileSync(join(HOME, 'dsh-todo', shapeBackups[shapeBackups.length - 1]), 'utf8').includes('"nope"')
  && readFileSync(join(HOME, 'dsh-todo', 'tasks.json'), 'utf8').includes('"tasks": []'),
  shapeBackups.join(','))

writeFileSync(join(HOME, 'dsh-todo', 'config.json'), '{ broken config')
apply(makeContext(), {})
check('坏掉的设置文件回落默认值',
  JSON.parse(readFileSync(join(HOME, 'dsh-todo', 'config.json'), 'utf8')).llmTools === false)

writeFileSync(join(HOME, 'dsh-todo', 'trash.json'), '{ broken trash')
apply(makeContext(), {})
const trashBackups = readdirSync(join(HOME, 'dsh-todo')).filter((name) => name.startsWith('trash.json.corrupt-'))
check('坏掉的 trash.json 改名留档并重置为空而不崩溃',
  trashBackups.length === 1
  && readFileSync(join(HOME, 'dsh-todo', trashBackups[0]), 'utf8').includes('{ broken trash')
  && JSON.parse(readFileSync(join(HOME, 'dsh-todo', 'trash.json'), 'utf8')).items.length === 0,
  trashBackups.join(','))

// 环形 parentId 防死循环/栈溢出
writeFileSync(join(HOME, 'dsh-todo', 'tasks.json'), JSON.stringify({
  version: 1,
  tasks: [
    { id: 'todo_cyc1', title: '环 A', status: 'active', parentId: 'todo_cyc2', x: 24, y: 24, createdAt: '2026-11-20T00:00:00.000Z', updatedAt: '2026-11-20T00:00:00.000Z' },
    { id: 'todo_cyc2', title: '环 B', status: 'active', parentId: 'todo_cyc1', x: 268, y: 24, createdAt: '2026-11-20T00:00:00.000Z', updatedAt: '2026-11-20T00:00:00.000Z' },
  ],
}))
routes.length = 0
apply(makeContext(), {})
const cycDone = await callRoute('/tasks/update', 'POST', { id: 'todo_cyc1', patch: { status: 'done' } })
const cycPlanned = await callRoute('/tasks/update', 'POST', { id: 'todo_cyc2', patch: { status: 'planned' } })
check('环形 parentId 状态级联与回溯不栈溢出/死循环',
  cycDone.status === 200 && cycPlanned.status === 200
  && (await callRoute('/state', 'GET')).body.data.tasks.every((t) => t.status === 'planned'),
  JSON.stringify([cycDone.status, cycPlanned.status]))

rmSync(HOME, { recursive: true, force: true })

const failed = results.filter((result) => !result.ok)
console.log(`\n${results.length - failed.length}/${results.length} checks passed`)
if (failed.length > 0) process.exitCode = 1
