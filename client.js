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

    const DICT = {
      zh: {
        __lang: 'zh-CN',
        nav: '便签墙',
        guideDesc: '自由摆放的暖色便签 TODO 墙，点开在右栏查看与编辑。',
        dblEdit: '双击编辑',
        emptyBodyHint: '双击添加正文…',
        openAttachment: '用系统默认程序打开',
        trash: '回收站',
        trashTitle: '回收站',
        trashEmpty: '回收站是空的。',
        restore: '恢复',
        emptyTrash: '清空回收站',
        undo: '撤销',
        backupTitle: '备份与恢复',
        backupDesc: '导出整面墙为 JSON 备份；导入时合并只补新 id，替换会覆盖整墙（需确认）。',
        exportWall: '导出 JSON',
        importWall: '导入 JSON',
        importMode: '导入方式',
        importMerge: '合并（只补新 id）',
        importReplace: '替换整墙',
        importConfirm: '替换会覆盖当前整面墙，确定继续？',
        importBadFile: '文件不是有效的备份 JSON。',
        exported: '已导出备份文件。',
        imported: '导入完成：新增 {added}，跳过 {skipped}。',
        ctxOpen: '展开编辑',
        ctxEditTitle: '编辑标题',
        ctxEditBody: '编辑正文',
        ctxStatus: '状态',
        ctxColor: '纸色',
        ctxWorkspace: '关联工作区',
        ctxSession: '关联会话',
        ctxSubtask: '子任务',
        ctxOpenParent: '查看父任务',
        ctxDetachParent: '解除父子关系',
        ctxAttachParent: '挂载到父便签',
        ctxLinkCurrentSession: '绑定当前会话',
        ctxJumpSession: '跳转到关联会话 ↗',
        ctxFilterSession: '只看此会话的便签',
        ctxQuickRun: '快速执行',
        ctxToComposer: '发送到输入框',
        ctxRunSession: '交给当前会话执行',
        ctxRunLinkedSession: '交给对应会话执行',
        ctxRunLinkedUnset: '此便签尚未关联会话',
        ctxUnlink: '不关联',
        ctxCopyTitle: '复制标题',
        ctxCopyBody: '复制正文',
        ctxDelete: '删除',
        ctxCollapse: '收起',
        bubblePending: '{n} 个待完成',
        bubbleView: '查看',
        dueSoon: '{n} 个便签 {lead} 内到期',
        dueOverdue: '{n} 个便签已到期',
        dueBoth: '{o} 个已到期 · {s} 个 {lead} 内到期',
        draftCancelled: '未做任何修改，已取消该空白便签。',
        blankNew: '新建便签',
        blankPaste: '粘贴为便签',
        blankArrange: '整理墙面',
        stackGroup: '组合',
        stackScatter: '零散',
        stackGroupTip: '按标签键 / 键值叠成牌堆（无标签单独一堆），卡面滚轮或 ←/→ 切换',
        stackScatterTip: '恢复自由摆放',
        pileTip: '卡面滚轮或 ←/→ 切换下一张',
        more: '更多',
        undoDone: '已撤销上一步操作。',
        ctxArchive: '归档',
        ctxStopRecurrence: '终止执行',
        ctxPauseRecurrence: '暂停执行',
        ctxResumeRecurrence: '恢复执行',
        recurPaused: '已暂停',
        recurCornerPaused: '⏸',
        recurHistoryTitle: '最近执行记录',
        recurHistoryEmpty: '暂无执行记录',
        autoDispatchUnlock: '前置全部完成后自动派发执行',
        unlockNotice: '前置依赖已全部完成，已解锁：{titles}',
        pasteImageOk: '已粘贴图片为附件：{name}',
        pasteImageHint: '支持 Ctrl+V 直接粘贴截屏图片',
        arrangeGrid: '整理墙面（网格）',
        arrangeByStatus: '按状态分区整理',
        arrangeByWorkspace: '按工作区分区整理',
        conflictTitle: '检测到多端冲突：该便签刚在另一端被修改。',
        conflictUseRemote: '采用远端最新',
        conflictForceSave: '覆盖为我的版本',
        errConflict: '该便签已在另一端被更新，请刷新或选择覆盖。',
        syncTestDetail: '连接成功（{ms}ms · {scope} · {device} · v{ver} · {n} 张便签）。',
        recurStopped: '已终止该循环卡片执行。',
        ctxDuplicate: '复制便签',
        childLag: '子任务进度领先于主任务状态：主任务不会自动跟随子任务完成，请按需手动推进。',
        childChip: '子 {done}/{n}',
        pinTip: '包含 {n} 个子任务 · 点击依次查看',
        childrenField: '子任务',
        addSubtask: '添加子任务',
        subtaskPh: '新子任务标题，回车添加',
        mountSubtask: '或挂载已有便签为子任务…',
        detachSubtask: '解绑',
        detachSubtaskTip: '解除父子关系（子便签回到墙面）',
        parentBack: '父任务：{title}',
        parentMark: '父卡',
        tourTitle: '子任务 {i}/{n} · 父：{parent}',
        tourPrev: '↑ 上一个',
        tourNext: '↓ 下一个',
        labelsField: '标签 K/V',
        labelKeyPh: '键',
        labelValuePh: '值',
        labelRemove: '删',
        labelAdd: '加一行',
        groupBy: '分组依据',
        noLabel: '无标签',
        labelSettings: '标签设定',
        labelSettingsDesc: '注册标签键与可选值：编辑便签标签时提供候选下拉，分组与查询接口（label: 语法 / todo_list label / todo_labels）共用这套注册表。',
        labelDefsValues: '可选值（逗号分隔）',
        labelDefsAdd: '加标签键',
        labelSaved: '标签设定已保存。',
        bulkLabels: '批量标签',
        bulkLabelApply: '设为该标签',
        bulkLabelClear: '清空标签',
        labelsHint: '可从 ⋯ 创建预设键值对',
        groupByKey: '仅按键',
        groupByKeyValue: '按键值',
        ctxPostpone1: '延期 1 天',
        ctxPostpone7: '延期 1 周',
        duplicated: '已复制：{title}',
        postponed: '已延期 {n} 天。',
        ctxUnarchive: '取消归档',
        bulkArchive: '归档',
        bulkUnarchive: '取消归档',
        bulkArchived: '已处理 {n} 张归档操作。',
        archiveViewTip: '查看归档区',
        archiveBackTip: '回到活跃墙',
        archivePath: '{from} → 归档',
        pasteEmpty: '剪贴板为空。',
        pasteFail: '无法读取剪贴板。',
        viewWall: '墙',
        viewList: '列表',
        menuViewWall: '墙视图',
        menuViewList: '列表视图',
        menuViewSchedule: '排期视图',
        menuLayoutScatter: '零散排布',
        menuLayoutKey: '组合（仅按键）',
        menuLayoutKv: '组合（按键值）',
        schedOverdue: '已逾期',
        schedToday: '今日',
        schedWeek: '本周',
        schedLater: '之后',
        schedUnscheduled: '无排期',
        schedSetToday: '设为今日',
        schedEmpty: '暂无便签',
        zoomIn: '放大画布',
        zoomOut: '缩小画布',
        zoomReset: '重置缩放为 100%',
        pinNote: '置顶',
        unpinNote: '取消置顶',
        pinnedBadge: '已置顶',
        depsField: '前置依赖',
        depAddPh: '添加前置依赖便签…',
        depRemove: '移除依赖',
        depBlockedChip: '待前置 {n}',
        ctxDeps: '前置依赖',
        ctxRunNewSession: '新建会话执行',
        ctxRunExecSpace: '按周期执行空间执行',
        sentToNewSession: '已新建会话并发送执行。',
        newSessionFail: '当前 DSH 版本不支持新建会话。',
        recurField: '周期重复',
        recurCronPh: '分 时 日 月 周，如 0 9 * * 1-5',
        recurNext: '开始 {when}',
        recurNoEnd: '无到期日',
        recurEndAt: '截止 {when}',
        recurEnded: '已结束',
        recurTimeHint: '「开始」为下次执行时间，「结束」为循环截止时间（留空表示无限循环）',
        recurCronInvalid: '需为 5 段 Crontab（分 时 日 月 周）',
        recurExecSpace: '执行空间',
        recurExecCurrent: '当前 session',
        recurExecNew: '新建 session',
        recurExecCurrentHint: '使用本卡关联会话：{name}',
        recurExecCurrentUnset: '未设关联会话时回退活动会话',
        recurExecNewHint: '每次执行在关联工作区新建独立 session',
        recurAutoRun: '自动执行',
        recurAutoRunHint: '到点自动按执行空间派发执行并推进下次时间',
        recurRunNow: '立即执行',
        recurCornerAuto: 'Ⓐ',
        recurCornerLoop: '↻',
        recurCornerEnded: 'Ⓓ',
        recurPromptHead: '请执行以下【周期循环任务】（Crontab: {cron}，执行空间: {space}）：',
        recurShortCurrent: '卡会话',
        recurShortNew: '新会话',
        recurAdvanced: '周期便签已推进到下次（{when}）。',
        recurAutoFired: '周期便签「{title}」已自动触发执行。',
        recurRunningPrefix: '正在执行循环任务',
        recurRunningLink: '查看会话',
        recurRunningTip: '点击跳转到正在执行「{title}」的会话：{name}',
        recurFallbackNewSession: '原会话不存在，已降级新建会话执行并自动绑定（后续将在该会话中继续执行）。',
        syncRemoteTag: '服务端',
        syncTitle: '运行模式（多机同步）',
        syncDialogTitle: '运行模式',
        syncDesc: '一台 DSH 设为服务端并开放独立同步端口，其他机器设为客户端填地址和密钥即可实时同步全部便签（仅同步便签数据，不暴露本机文件/打开程序接口）。',
        syncRoleStandalone: '单机',
        syncRoleServer: '服务端',
        syncRoleClient: '客户端',
        syncBadgeStandalone: '单机模式',
        syncBadgeServerErr: '服务端 异常',
        syncHost: '监听地址',
        syncPort: '同步端口',
        syncToken: '同步密钥 (Token)',
        syncTokenCopy: '复制',
        syncTokenCopied: '已复制到剪贴板。',
        syncTokenRegen: '重置密钥',
        syncTokenRegened: '已生成新同步密钥，请同步更新客户端配置。',
        syncLanUrls: '本机局域网地址（客户端填入此地址）',
        syncServerUrl: '服务端地址',
        syncServerUrlPh: '例如 192.168.1.10 或 http://192.168.1.10:17895（不填端口默认 17895）',
        syncTokenPh: '粘贴服务端生成的 dsw_sync_... 密钥',
        syncTokenAutoPh: '(保存后自动生成)',
        syncReadOnly: '客户端仅只读（禁止从本机修改服务端便签）',
        syncAllowClientAutoRun: '允许本机也自动执行循环卡（默认仅服务端执行，防多机重复跑）',
        syncTest: '测试连接',
        syncTestOk: '连接成功（{ms}ms，服务端共 {n} 张便签）。',
        syncSave: '保存并应用',
        syncPullNow: '立即同步',
        syncPulled: '已从服务端拉取最新便签（共 {n} 张）。',
        syncUploadLocal: '合并上传本机旧便签（{n}）',
        syncUploaded: '已合并上传：新增 {added}，跳过 {skipped}。',
        syncStatusListening: '服务运行中 · 端口 {port} · 已连 {n} 台客户端',
        syncStatusConnected: '已连接服务端 · 上次同步 {when}',
        syncStatusOffline: '未连接服务端（当前展示本地缓存，自动重连中…）',
        syncBadgeServer: '服务端 :{port} ({n})',
        syncBadgeClientOn: '已同步',
        syncBadgeClientOff: '同步离线',
        errSyncReadOnly: '当前客户端处于只读同步模式，无法修改便签。',
        errSyncOffline: '无法连接同步服务端，请检查服务端是否在线或网络连通性。',
        errSyncAuth: '同步密钥无效，请核对服务端 Token。',
        errSyncUrl: '服务端地址格式不正确（需以 http:// 或 https:// 开头）。',
        errSyncToken: '请填写同步密钥 (Token)。',
        errSyncRateLimit: '认证失败次数过多，请 1 分钟后重试。',
        errDepCycle: '前置依赖不能形成循环。',
        errRecurrence: 'Crontab 表达式无效（需 5 段：分 时 日 月 周）。',
        viewToggle: '视图切换',
        archive: '归档',
        selectAll: '全选',
        selectedN: '已选 {n}',
        bulkStatus: '批量状态',
        bulkColor: '批量纸色',
        bulkWorkspace: '批量工作区',
        bulkDelete: '删除所选',
        bulkDone: '批量更新 {n} 张',
        bulkDeleted: '已删除 {n} 张',
        clearSelect: '清除选择',
        listTitle: '标题',
        listStatus: '状态',
        listWorkspace: '工作区',
        listEnd: '结束',
        listActions: '操作',
        searchHint: '搜索（支持 status: / workspace: / session: / label:）',
        searchTip: 'status: / workspace: / session: / label:键=值\nlabel:键=平台/ → 前缀匹配\n其余文字搜标题/正文/标签',
        remindTitle: '到期提醒',
        remindDesc: '对设了预计结束且仍待完成的便签，在临近 / 到期时弹悬浮提醒。',
        remindEnabled: '启用提醒',
        remindLead: '提前量',
        remindSoon: '临近气泡时长(分)',
        remindOverdue: '到期气泡时长(分)',
        remindRe: '重复提醒间隔(时)',
        remindCheck: '复检间隔(分)',
        exportMd: '导出 MD',
        exportCsv: '导出 CSV',
        exportedMd: '已导出 Markdown。',
        exportedCsv: '已导出 CSV。',
        preview: '预览',
        previewTitle: '附件预览',
        previewLoad: '加载中…',
        previewFail: '无法加载附件。',
        dropStatus: '已移到 {status}',
        kbdHint: '快捷键：n 新建 · Delete 删除 · r 整理',
        collapse: '收起',
        quickHint: '双击标题/正文编辑 · 点空白收起',
        title: '便签墙',
        subtitle: '一张一张贴上去。状态只是便签里的一个字段。',
        arrange: '整理',
        filterAll: '全部',
        filterRecurring: '循环',
        listGroupRecurring: '循环任务',
        search: '搜索标题或正文',
        allWorkspaces: '全部工作区',
        unlinked: '不关联工作区',
        removedWorkspace: '工作区已移除',
        wallHint: '双击新建/编辑 · 拖动移动',
        wallEmpty: '墙上还没有便签',
        wallEmptyHint: '在画布上双击新建一张',
        noMatch: '没有匹配的便签',
        noMatchHint: '换个关键词或状态看看',
        statusPlanned: '规划中',
        statusActive: '进行中',
        statusDone: '已完成',
        statusCancelled: '已撤销',
        statusShortPlanned: '规划',
        statusShortActive: '进行',
        statusShortDone: '完成',
        statusShortCancelled: '撤销',
        titleField: '标题',
        titlePlaceholder: '标题',
        noteField: '正文',
        bodyPlaceholder: '写点什么…',
        statusField: '状态',
        paperColor: '纸色',
        planStartField: '开始',
        planEndField: '结束',
        workspaceField: '关联工作区',
        workspaceOnly: '本工作区',
        workspaceOnlyTip: '只看当前工作区「{name}」的便签',
        workspaceAllTip: '恢复显示全部工作区的便签',
        sessionField: '关联会话',
        sessionUnlinked: '不关联会话',
        sessionCurrentTag: '当前',
        sessionBindCurrent: '绑定当前会话',
        sessionOpen: '打开会话 ↗',
        sessionOnly: '本会话',
        sessionOnlyTip: '只看关联到当前会话的便签',
        sessionAllTip: '恢复显示全部会话的便签',
        sessionJumpTip: '点击跳转到关联会话：{name}',
        sessionJumpFail: '当前宿主环境不支持直接切换会话，已复制会话 ID。',
        sessionNotFound: '当前没有活动的会话。',
        toComposer: '填到输入框',
        runInSession: '交给当前会话',
        sentToComposer: '已填入当前会话输入框。',
        sentToComposerCopied: '当前 DSH 版本不支持直填输入框，已复制到剪贴板。',
        sentToSession: '已发送给当前会话执行。',
        sentToLinkedSession: '已发送给对应会话（{name}）执行。',
        sendFailed: '发送到会话失败，请稍后重试。',
        handoffPromptHead: '请处理以下便签任务：',
        handoffStatusLabel: '状态',
        handoffWorkspaceLabel: '工作区',
        handoffTimeLabel: '时间',
        handoffLabelsLabel: '标签',
        handoffSubtasksLabel: '子任务',
        handoffAttachmentsLabel: '附件',
        liveOn: 'SSE 实时推送已连接',
        liveOff: 'SSE 未连接，轮询同步中',
        liveLabel: 'SSE',
        agentUpdated: 'Agent 已同步更新便签墙。',
        attachmentsField: '文档附件',
        attachmentPlaceholder: '粘贴路径或链接，回车添加',
        addAttachment: '添加附件',
        pickLocalFile: '选择本地文件',
        pickingFile: '正在选择…',
        attachmentHint: '可留空；可选择本地文件，或粘贴路径/链接后回车。',
        missingFile: '文件不存在',
        moreFields: '更多字段（依赖、工作区、会话、附件）',
        startsAt: '开始',
        endsAt: '截止',
        timeInvalidShort: '时间异常',
        noStatus: '未设置',
        plainNote: '普通便签',
        edit: '编辑',
        save: '保存',
        saving: '保存中…',
        cancel: '取消',
        close: '关闭',
        remove: '移除',
        delete: '删除',
        deleteAgain: '再点一次确认删除',
        deleting: '删除中…',
        titleRequired: '标题或正文不能都为空',
        timeWarning: '预计结束早于计划开始',
        timeOptionalHint: '只填开始也可以，结束留空表示还没定',
        addEnd: '+ 添加结束时间',
        addRecur: '+ 设置周期 (Crontab)',
        clearTime: '清除',
        colorCream: '米黄',
        colorLemon: '柠檬',
        colorMint: '薄荷',
        colorSky: '天空',
        colorRose: '樱花',
        colorLilac: '丁香',
        colorPeach: '桃',
        colorKraft: '牛皮',
        colorGray: '灰',
        colorTea: '茶',
        colorFog: '雾',
        settings: '设置',
        settingsTitle: '便签墙设置',
        llmTitle: '允许 LLM 读取和改写任务',
        llmOn: '已开启',
        llmOff: '已关闭（默认）',
        llmHelp: '开启后，直接常驻轻量的 todo_create（建普通卡/循环卡 1 步完成，极省 Token）与按需入口 todo_load_tools；需要查/改/删/整理等操作时调用一次入口即可加载其余 17 个墙工具。关闭时全部撤销，模型无法调用。',
        llmToolsLabel: '直连 todo_create + 按需加载其余 17 个工具',
        toolLoader: 'todo_load_tools（按需加载入口）',
        dataFile: '任务数据',
        configFile: '设置文件',
        llmBadgeOn: 'LLM 工具已开启',
        llmBadgeOff: 'LLM 工具默认关闭',
        llmLabel: 'LLM',
        errorTitle: '便签墙数据接口不可用',
        errorHint: '面板经 Web GUI 的 HTTP 接口读写便签。请确认在 Web GUI 中打开且已登录，然后重试。',
        authError: '登录状态已失效，请重新登录后再试。',
        retry: '重试',
        requestFailed: '请求失败，请稍后重试。',
        errNotFound: '这张便签已经被删除，刷新后再试。',
        errStatus: '状态只能是规划中、进行中、已完成、已撤销。',
        errTime: '时间格式不正确，请重新选择。',
        errAttachments: '每张便签最多 20 个附件。',
        errAttachmentInvalid: '附件路径或链接无效。',
        errWallFull: '便签数量已达上限。',
        errConfig: '设置值无效。',
        errParentCycle: '不能形成循环父子关系。',
        errInvalid: '输入不合法，请检查正文与各字段。',
        created: '已贴上一张便签',
        saved: '已保存',
        removed: '已删除',
        configSaved: '设置已更新',
        discardAsk: '还有未保存的修改，确定放弃？',
        discardDiscard: '放弃修改',
        discardKeep: '继续编辑',
        attachmentCount: '{n} 个附件',
        pendingCount: '{n} 张待完成',
        loading: '正在载入便签…',
        langTitle: '界面语言',
        langDesc: '切换便签墙界面显示语言；默认跟随 DSH 宿主语言设置。',
        langAuto: '跟随 DSH',
        langZhCN: '简体中文',
        langZhTW: '繁體中文',
        langEn: 'English',
        dtPlaceholder: '选择日期与时间',
        dtTime: '时间',
        dtNow: '此刻',
        dtDone: '确定',
        dtPrevMonth: '上个月',
        dtNextMonth: '下个月',
      },
      'zh-TW': {
        __lang: 'zh-TW',
        nav: '便籤牆',
        guideDesc: '自由擺放的暖色便籤 TODO 牆，點開在右欄檢視與編輯。',
        dblEdit: '雙擊編輯',
        emptyBodyHint: '雙擊新增內文…',
        openAttachment: '用系統預設程式開啟',
        trash: '回收桶',
        trashTitle: '回收桶',
        trashEmpty: '回收桶是空的。',
        restore: '還原',
        emptyTrash: '清空回收桶',
        undo: '復原',
        backupTitle: '備份與還原',
        backupDesc: '匯出整面牆為 JSON 備份；匯入時合併只補新 id，取代會覆蓋整牆（需確認）。',
        exportWall: '匯出 JSON',
        importWall: '匯入 JSON',
        importMode: '匯入方式',
        importMerge: '合併（只補新 id）',
        importReplace: '取代整牆',
        importConfirm: '取代會覆蓋目前整面牆，確定繼續？',
        importBadFile: '檔案不是有效的備份 JSON。',
        exported: '已匯出備份檔案。',
        imported: '匯入完成：新增 {added}，略過 {skipped}。',
        ctxOpen: '展開編輯',
        ctxEditTitle: '編輯標題',
        ctxEditBody: '編輯內文',
        ctxStatus: '狀態',
        ctxColor: '紙色',
        ctxWorkspace: '關聯工作區',
        ctxSession: '關聯會話',
        ctxSubtask: '子任務',
        ctxOpenParent: '檢視父任務',
        ctxDetachParent: '解除父子關係',
        ctxAttachParent: '掛載到父便籤',
        ctxLinkCurrentSession: '綁定目前會話',
        ctxJumpSession: '跳轉到關聯會話 ↗',
        ctxFilterSession: '只看此會話的便籤',
        ctxQuickRun: '快速執行',
        ctxToComposer: '傳送到輸入框',
        ctxRunSession: '交給目前會話執行',
        ctxRunLinkedSession: '交給對應會話執行',
        ctxRunLinkedUnset: '此便籤尚未關聯會話',
        ctxUnlink: '不關聯',
        ctxCopyTitle: '複製標題',
        ctxCopyBody: '複製內文',
        ctxDelete: '刪除',
        ctxCollapse: '收合',
        bubblePending: '{n} 個待完成',
        bubbleView: '檢視',
        dueSoon: '{n} 個便籤 {lead} 內到期',
        dueOverdue: '{n} 個便籤已到期',
        dueBoth: '{o} 個已到期 · {s} 個 {lead} 內到期',
        draftCancelled: '未做任何修改，已取消該空白便籤。',
        blankNew: '新增便籤',
        blankPaste: '貼上為便籤',
        blankArrange: '整理牆面',
        stackGroup: '組合',
        stackScatter: '零散',
        stackGroupTip: '依標籤鍵 / 鍵值疊成牌堆（無標籤單獨一堆），卡面滾輪或 ←/→ 切換',
        stackScatterTip: '恢復自由擺放',
        pileTip: '卡面滾輪或 ←/→ 切換下一張',
        more: '更多',
        undoDone: '已復原上一步操作。',
        ctxArchive: '封存',
        ctxStopRecurrence: '終止執行',
        ctxPauseRecurrence: '暫停執行',
        ctxResumeRecurrence: '恢復執行',
        recurPaused: '已暫停',
        recurCornerPaused: '⏸',
        recurHistoryTitle: '最近執行紀錄',
        recurHistoryEmpty: '暫無執行紀錄',
        autoDispatchUnlock: '前置全部完成後自動派發執行',
        unlockNotice: '前置依賴已全部完成，已解鎖：{titles}',
        pasteImageOk: '已貼上圖片為附件：{name}',
        pasteImageHint: '支援 Ctrl+V 直接貼上截圖',
        arrangeGrid: '整理牆面（網格）',
        arrangeByStatus: '依狀態分區整理',
        arrangeByWorkspace: '依工作區分區整理',
        conflictTitle: '偵測到多端衝突：該便籤剛在另一端被修改。',
        conflictUseRemote: '採用遠端最新',
        conflictForceSave: '覆蓋為我的版本',
        errConflict: '該便籤已在另一端被更新，請重新整理或選擇覆蓋。',
        syncTestDetail: '連線成功（{ms}ms · {scope} · {device} · v{ver} · {n} 張便籤）。',
        recurStopped: '已終止該循環卡片執行。',
        ctxDuplicate: '複製便籤',
        childLag: '子任務進度領先於主任務狀態：主任務不會自動跟隨子任務完成，請視需要手動推進。',
        childChip: '子 {done}/{n}',
        pinTip: '包含 {n} 個子任務 · 點擊依序檢視',
        childrenField: '子任務',
        addSubtask: '新增子任務',
        subtaskPh: '新子任務標題，Enter 新增',
        mountSubtask: '或掛載已有便籤為子任務…',
        detachSubtask: '解綁',
        detachSubtaskTip: '解除父子關係（子便籤回到牆面）',
        parentBack: '父任務：{title}',
        parentMark: '父卡',
        tourTitle: '子任務 {i}/{n} · 父：{parent}',
        tourPrev: '↑ 上一個',
        tourNext: '↓ 下一個',
        labelsField: '標籤 K/V',
        labelKeyPh: '鍵',
        labelValuePh: '值',
        labelRemove: '刪',
        labelAdd: '加一行',
        groupBy: '分組依據',
        noLabel: '無標籤',
        labelSettings: '標籤設定',
        labelSettingsDesc: '註冊標籤鍵與可選值：編輯便籤標籤時提供候選下拉，分組與查詢介面（label: 語法 / todo_list label / todo_labels）共用這套註冊表。',
        labelDefsValues: '可選值（逗號分隔）',
        labelDefsAdd: '加標籤鍵',
        labelSaved: '標籤設定已儲存。',
        bulkLabels: '批次標籤',
        bulkLabelApply: '設為該標籤',
        bulkLabelClear: '清空標籤',
        labelsHint: '可從 ⋯ 建立預設鍵值對',
        groupByKey: '僅依鍵',
        groupByKeyValue: '依鍵值',
        ctxPostpone1: '延期 1 天',
        ctxPostpone7: '延期 1 週',
        duplicated: '已複製：{title}',
        postponed: '已延期 {n} 天。',
        ctxUnarchive: '取消封存',
        bulkArchive: '封存',
        bulkUnarchive: '取消封存',
        bulkArchived: '已處理 {n} 張封存操作。',
        archiveViewTip: '檢視封存區',
        archiveBackTip: '回到活躍牆',
        archivePath: '{from} → 封存',
        pasteEmpty: '剪貼簿為空。',
        pasteFail: '無法讀取剪貼簿。',
        viewWall: '牆',
        viewList: '列表',
        menuViewWall: '牆檢視',
        menuViewList: '列表檢視',
        menuViewSchedule: '排程檢視',
        menuLayoutScatter: '零散排布',
        menuLayoutKey: '組合（僅依鍵）',
        menuLayoutKv: '組合（依鍵值）',
        schedOverdue: '已逾期',
        schedToday: '今日',
        schedWeek: '本週',
        schedLater: '之後',
        schedUnscheduled: '無排程',
        schedSetToday: '設為今日',
        schedEmpty: '暫無便籤',
        zoomIn: '放大畫布',
        zoomOut: '縮小畫布',
        zoomReset: '重設縮放為 100%',
        pinNote: '置頂',
        unpinNote: '取消置頂',
        pinnedBadge: '已置頂',
        depsField: '前置依賴',
        depAddPh: '新增前置依賴便籤…',
        depRemove: '移除依賴',
        depBlockedChip: '待前置 {n}',
        ctxDeps: '前置依賴',
        ctxRunNewSession: '新建會話執行',
        ctxRunExecSpace: '依週期執行空間執行',
        sentToNewSession: '已新建會話並傳送執行。',
        newSessionFail: '目前 DSH 版本不支援新建會話。',
        recurField: '週期重複',
        recurCronPh: '分 時 日 月 週，如 0 9 * * 1-5',
        recurNext: '開始 {when}',
        recurNoEnd: '無到期日',
        recurEndAt: '截止 {when}',
        recurEnded: '已結束',
        recurTimeHint: '「開始」為下次執行時間，「結束」為循環截止時間（留空表示無限循環）',
        recurCronInvalid: '需為 5 段 Crontab（分 時 日 月 週）',
        recurExecSpace: '執行空間',
        recurExecCurrent: '目前 session',
        recurExecNew: '新建 session',
        recurExecCurrentHint: '使用本卡關聯會話：{name}',
        recurExecCurrentUnset: '未設關聯會話時回退活躍會話',
        recurExecNewHint: '每次執行在關聯工作區新建獨立 session',
        recurAutoRun: '自動執行',
        recurAutoRunHint: '到點自動依執行空間派發執行並推進下次時間',
        recurRunNow: '立即執行',
        recurCornerAuto: 'Ⓐ',
        recurCornerLoop: '↻',
        recurCornerEnded: 'Ⓓ',
        recurPromptHead: '請執行以下【週期循環任務】（Crontab: {cron}，執行空間: {space}）：',
        recurShortCurrent: '卡會話',
        recurShortNew: '新會話',
        recurAdvanced: '週期便籤已推進到下次（{when}）。',
        recurAutoFired: '週期便籤「{title}」已自動觸發執行。',
        recurRunningPrefix: '正在執行循環任務',
        recurRunningLink: '檢視會話',
        recurRunningTip: '點擊跳轉到正在執行「{title}」的會話：{name}',
        recurFallbackNewSession: '原會話不存在，已降級新建會話執行並自動綁定（後續將在該會話中繼續執行）。',
        syncRemoteTag: '伺服端',
        syncTitle: '執行模式（多機同步）',
        syncDialogTitle: '執行模式',
        syncDesc: '一台 DSH 設為伺服端並開放獨立同步連接埠，其他機器設為用戶端填位址和金鑰即可即時同步全部便籤（僅同步便籤資料，不暴露本機檔案/開啟程式介面）。',
        syncRoleStandalone: '單機',
        syncRoleServer: '伺服端',
        syncRoleClient: '用戶端',
        syncBadgeStandalone: '單機模式',
        syncBadgeServerErr: '伺服端 異常',
        syncHost: '監聽位址',
        syncPort: '同步連接埠',
        syncToken: '同步金鑰 (Token)',
        syncTokenCopy: '複製',
        syncTokenCopied: '已複製到剪貼簿。',
        syncTokenRegen: '重設金鑰',
        syncTokenRegened: '已產生新同步金鑰，請同步更新用戶端設定。',
        syncLanUrls: '本機區域網路位址（用戶端填入此位址）',
        syncServerUrl: '伺服端位址',
        syncServerUrlPh: '例如 192.168.1.10 或 http://192.168.1.10:17895（不填連接埠預設 17895）',
        syncTokenPh: '貼上伺服端產生的 dsw_sync_... 金鑰',
        syncTokenAutoPh: '(儲存後自動產生)',
        syncReadOnly: '用戶端僅唯讀（禁止從本機修改伺服端便籤）',
        syncAllowClientAutoRun: '允許本機也自動執行循環卡（預設僅伺服端執行，防多機重複跑）',
        syncTest: '測試連線',
        syncTestOk: '連線成功（{ms}ms，伺服端共 {n} 張便籤）。',
        syncSave: '儲存並套用',
        syncPullNow: '立即同步',
        syncPulled: '已從伺服端拉取最新便籤（共 {n} 張）。',
        syncUploadLocal: '合併上傳本機舊便籤（{n}）',
        syncUploaded: '已合併上傳：新增 {added}，略過 {skipped}。',
        syncStatusListening: '服務執行中 · 連接埠 {port} · 已連 {n} 台用戶端',
        syncStatusConnected: '已連線伺服端 · 上次同步 {when}',
        syncStatusOffline: '未連線伺服端（目前顯示本機快取，自動重連中…）',
        syncBadgeServer: '伺服端 :{port} ({n})',
        syncBadgeClientOn: '已同步',
        syncBadgeClientOff: '同步離線',
        errSyncReadOnly: '目前用戶端處於唯讀同步模式，無法修改便籤。',
        errSyncOffline: '無法連線同步伺服端，請檢查伺服端是否在線或網路連通性。',
        errSyncAuth: '同步金鑰無效，請核對伺服端 Token。',
        errSyncUrl: '伺服端位址格式不正確（需以 http:// 或 https:// 開頭）。',
        errSyncToken: '請填寫同步金鑰 (Token)。',
        errSyncRateLimit: '驗證失敗次數過多，請 1 分鐘後重試。',
        errDepCycle: '前置依賴不能形成循環。',
        errRecurrence: 'Crontab 表示式無效（需 5 段：分 時 日 月 週）。',
        viewToggle: '檢視切換',
        archive: '封存',
        selectAll: '全選',
        selectedN: '已選 {n}',
        bulkStatus: '批次狀態',
        bulkColor: '批次紙色',
        bulkWorkspace: '批次工作區',
        bulkDelete: '刪除所選',
        bulkDone: '批次更新 {n} 張',
        bulkDeleted: '已刪除 {n} 張',
        clearSelect: '清除選取',
        listTitle: '標題',
        listStatus: '狀態',
        listWorkspace: '工作區',
        listEnd: '結束',
        listActions: '操作',
        searchHint: '搜尋（支援 status: / workspace: / session: / label:）',
        searchTip: 'status: / workspace: / session: / label:鍵=值\nlabel:鍵=平台/ → 前綴比對\n其餘文字搜標題/內文/標籤',
        remindTitle: '到期提醒',
        remindDesc: '對設了預計結束且仍待完成的便籤，在臨近 / 到期時彈出懸浮提醒。',
        remindEnabled: '啟用提醒',
        remindLead: '提前量',
        remindSoon: '臨近氣泡時長(分)',
        remindOverdue: '到期氣泡時長(分)',
        remindRe: '重複提醒間隔(時)',
        remindCheck: '複檢間隔(分)',
        exportMd: '匯出 MD',
        exportCsv: '匯出 CSV',
        exportedMd: '已匯出 Markdown。',
        exportedCsv: '已匯出 CSV。',
        preview: '預覽',
        previewTitle: '附件預覽',
        previewLoad: '載入中…',
        previewFail: '無法載入附件。',
        dropStatus: '已移到 {status}',
        kbdHint: '快捷鍵：n 新增 · Delete 刪除 · r 整理',
        collapse: '收合',
        quickHint: '雙擊標題/內文編輯 · 點空白收合',
        title: '便籤牆',
        subtitle: '一張一張貼上去。狀態只是便籤裡的一個欄位。',
        arrange: '整理',
        filterAll: '全部',
        filterRecurring: '循環',
        listGroupRecurring: '循環任務',
        search: '搜尋標題或內文',
        allWorkspaces: '全部工作區',
        unlinked: '不關聯工作區',
        removedWorkspace: '工作區已移除',
        wallHint: '雙擊新增/編輯 · 拖曳移動',
        wallEmpty: '牆上還沒有便籤',
        wallEmptyHint: '在畫布上雙擊新增一張',
        noMatch: '沒有符合的便籤',
        noMatchHint: '換個關鍵字或狀態看看',
        statusPlanned: '規劃中',
        statusActive: '進行中',
        statusDone: '已完成',
        statusCancelled: '已撤銷',
        statusShortPlanned: '規劃',
        statusShortActive: '進行',
        statusShortDone: '完成',
        statusShortCancelled: '撤銷',
        titleField: '標題',
        titlePlaceholder: '標題',
        noteField: '內文',
        bodyPlaceholder: '寫點什麼…',
        statusField: '狀態',
        paperColor: '紙色',
        planStartField: '開始',
        planEndField: '結束',
        workspaceField: '關聯工作區',
        workspaceOnly: '本工作區',
        workspaceOnlyTip: '只看目前工作區「{name}」的便籤',
        workspaceAllTip: '恢復顯示全部工作區的便籤',
        sessionField: '關聯會話',
        sessionUnlinked: '不關聯會話',
        sessionCurrentTag: '目前',
        sessionBindCurrent: '綁定目前會話',
        sessionOpen: '開啟會話 ↗',
        sessionOnly: '本會話',
        sessionOnlyTip: '只看關聯到目前會話的便籤',
        sessionAllTip: '恢復顯示全部會話的便籤',
        sessionJumpTip: '點擊跳轉到關聯會話：{name}',
        sessionJumpFail: '目前宿主環境不支援直接切換會話，已複製會話 ID。',
        sessionNotFound: '目前沒有活躍的會話。',
        toComposer: '填入輸入框',
        runInSession: '交給目前會話',
        sentToComposer: '已填入目前會話輸入框。',
        sentToComposerCopied: '目前 DSH 版本不支援直填輸入框，已複製到剪貼簿。',
        sentToSession: '已傳送給目前會話執行。',
        sentToLinkedSession: '已傳送給對應會話（{name}）執行。',
        sendFailed: '傳送到會話失敗，請稍後重試。',
        handoffPromptHead: '請處理以下便籤任務：',
        handoffStatusLabel: '狀態',
        handoffWorkspaceLabel: '工作區',
        handoffTimeLabel: '時間',
        handoffLabelsLabel: '標籤',
        handoffSubtasksLabel: '子任務',
        handoffAttachmentsLabel: '附件',
        liveOn: 'SSE 即時推送已連線',
        liveOff: 'SSE 未連線，輪詢同步中',
        liveLabel: 'SSE',
        agentUpdated: 'Agent 已同步更新便籤牆。',
        attachmentsField: '文件附件',
        attachmentPlaceholder: '貼上路徑或連結，Enter 新增',
        addAttachment: '新增附件',
        pickLocalFile: '選擇本機檔案',
        pickingFile: '正在選擇…',
        attachmentHint: '可留空；可選擇本機檔案，或貼上路徑/連結後按 Enter。',
        missingFile: '檔案不存在',
        moreFields: '更多欄位（依賴、工作區、會話、附件）',
        startsAt: '開始',
        endsAt: '截止',
        timeInvalidShort: '時間異常',
        noStatus: '未設定',
        plainNote: '普通便籤',
        edit: '編輯',
        save: '儲存',
        saving: '儲存中…',
        cancel: '取消',
        close: '關閉',
        remove: '移除',
        delete: '刪除',
        deleteAgain: '再點一次確認刪除',
        deleting: '刪除中…',
        titleRequired: '標題或內文不能都為空',
        timeWarning: '預計結束早於計畫開始',
        timeOptionalHint: '只填開始也可以，結束留空表示還沒定',
        addEnd: '+ 新增結束時間',
        addRecur: '+ 設定週期 (Crontab)',
        clearTime: '清除',
        colorCream: '米黃',
        colorLemon: '檸檬',
        colorMint: '薄荷',
        colorSky: '天空',
        colorRose: '櫻花',
        colorLilac: '丁香',
        colorPeach: '桃',
        colorKraft: '牛皮',
        colorGray: '灰',
        colorTea: '茶',
        colorFog: '霧',
        settings: '設定',
        settingsTitle: '便籤牆設定',
        llmTitle: '允許 LLM 讀取和改寫任務',
        llmOn: '已開啟',
        llmOff: '已關閉（預設）',
        llmHelp: '開啟後，直接常駐輕量的 todo_create（建普通卡/循環卡 1 步完成，極省 Token）與按需入口 todo_load_tools；需要查/改/刪/整理等操作時呼叫一次入口即可載入其餘 17 個牆工具。關閉時全部撤銷，模型無法呼叫。',
        llmToolsLabel: '直連 todo_create + 按需載入其餘 17 個工具',
        toolLoader: 'todo_load_tools（按需載入入口）',
        dataFile: '任務資料',
        configFile: '設定檔案',
        llmBadgeOn: 'LLM 工具已開啟',
        llmBadgeOff: 'LLM 工具預設關閉',
        llmLabel: 'LLM',
        errorTitle: '便籤牆資料介面無法使用',
        errorHint: '面板經 Web GUI 的 HTTP 介面讀寫便籤。請確認在 Web GUI 中開啟且已登入，然後重試。',
        authError: '登入狀態已失效，請重新登入後再試。',
        retry: '重試',
        requestFailed: '請求失敗，請稍後重試。',
        errNotFound: '這張便籤已經被刪除，重新整理後再試。',
        errStatus: '狀態只能是規劃中、進行中、已完成、已撤銷。',
        errTime: '時間格式不正確，請重新選擇。',
        errAttachments: '每張便籤最多 20 個附件。',
        errAttachmentInvalid: '附件路徑或連結無效。',
        errWallFull: '便籤數量已達上限。',
        errConfig: '設定值無效。',
        errParentCycle: '不能形成循環父子關係。',
        errInvalid: '輸入不合法，請檢查內文與各欄位。',
        created: '已貼上一張便籤',
        saved: '已儲存',
        removed: '已刪除',
        configSaved: '設定已更新',
        discardAsk: '還有未儲存的修改，確定放棄？',
        discardDiscard: '放棄修改',
        discardKeep: '繼續編輯',
        attachmentCount: '{n} 個附件',
        pendingCount: '{n} 張待完成',
        loading: '正在載入便籤…',
        langTitle: '介面語言',
        langDesc: '切換便籤牆介面顯示語言；預設跟隨 DSH 宿主語言設定。',
        langAuto: '跟隨 DSH',
        langZhCN: '簡體中文',
        langZhTW: '繁體中文',
        langEn: 'English',
        dtPlaceholder: '選擇日期與時間',
        dtTime: '時間',
        dtNow: '此刻',
        dtDone: '確定',
        dtPrevMonth: '上個月',
        dtNextMonth: '下個月',
      },
      en: {
        __lang: 'en',
        nav: 'Sticky wall',
        guideDesc: 'A warm sticky-note TODO wall you can arrange freely; opens in the right sidebar.',
        dblEdit: 'Double-click to edit',
        emptyBodyHint: 'Double-click to add body…',
        openAttachment: 'Open with system default',
        trash: 'Trash',
        trashTitle: 'Trash',
        trashEmpty: 'Trash is empty.',
        restore: 'Restore',
        emptyTrash: 'Empty trash',
        undo: 'Undo',
        backupTitle: 'Backup & restore',
        backupDesc: 'Export the whole wall as a JSON backup; import merges only new ids, replace overwrites the wall (confirmed).',
        exportWall: 'Export JSON',
        importWall: 'Import JSON',
        importMode: 'Import mode',
        importMerge: 'Merge (new ids only)',
        importReplace: 'Replace wall',
        importConfirm: 'Replace overwrites the entire wall. Continue?',
        importBadFile: 'File is not a valid backup JSON.',
        exported: 'Backup file exported.',
        imported: 'Import done: added {added}, skipped {skipped}.',
        ctxOpen: 'Open editor',
        ctxEditTitle: 'Edit title',
        ctxEditBody: 'Edit body',
        ctxStatus: 'Status',
        ctxColor: 'Paper color',
        ctxWorkspace: 'Link workspace',
        ctxSession: 'Link session',
        ctxSubtask: 'Subtask',
        ctxOpenParent: 'Open parent note',
        ctxDetachParent: 'Detach from parent',
        ctxAttachParent: 'Attach to parent note',
        ctxLinkCurrentSession: 'Link current session',
        ctxJumpSession: 'Open linked session ↗',
        ctxFilterSession: 'Filter notes in this session',
        ctxQuickRun: 'Quick run',
        ctxToComposer: 'Send to composer',
        ctxRunSession: 'Hand off to current session',
        ctxRunLinkedSession: 'Hand off to linked session',
        ctxRunLinkedUnset: 'This note has no linked session',
        ctxUnlink: 'Unlink',
        ctxCopyTitle: 'Copy title',
        ctxCopyBody: 'Copy body',
        ctxDelete: 'Delete',
        ctxCollapse: 'Collapse',
        bubblePending: '{n} pending',
        bubbleView: 'View',
        dueSoon: '{n} note(s) due within {lead}',
        dueOverdue: '{n} note(s) overdue',
        dueBoth: '{o} overdue · {s} due within {lead}',
        draftCancelled: 'No changes made; the blank note was cancelled.',
        blankNew: 'New note',
        blankPaste: 'Paste as note',
        blankArrange: 'Tidy wall',
        stackGroup: 'Stack',
        stackScatter: 'Scatter',
        stackGroupTip: 'Stack by label key / key=value (no-label pile separate); wheel on card or arrows cycle',
        stackScatterTip: 'Back to free placement',
        pileTip: 'Wheel on card or ←/→ to cycle notes',
        more: 'More',
        undoDone: 'Last action undone.',
        ctxArchive: 'Archive',
        ctxStopRecurrence: 'Stop recurrence',
        ctxPauseRecurrence: 'Pause recurrence',
        ctxResumeRecurrence: 'Resume recurrence',
        recurPaused: 'Paused',
        recurCornerPaused: '⏸',
        recurHistoryTitle: 'Recent runs',
        recurHistoryEmpty: 'No runs yet',
        autoDispatchUnlock: 'Auto-dispatch when all blockers finish',
        unlockNotice: 'Blockers cleared — unlocked: {titles}',
        pasteImageOk: 'Pasted image as attachment: {name}',
        pasteImageHint: 'Paste screenshots directly with Ctrl+V',
        arrangeGrid: 'Tidy wall (grid)',
        arrangeByStatus: 'Arrange by status',
        arrangeByWorkspace: 'Arrange by workspace',
        conflictTitle: 'Sync conflict: this note was modified on another device.',
        conflictUseRemote: 'Load remote',
        conflictForceSave: 'Overwrite with mine',
        errConflict: 'Note was updated on another device; refresh or overwrite.',
        syncTestDetail: 'Connected ({ms}ms · {scope} · {device} · v{ver} · {n} notes).',
        recurStopped: 'Recurring note stopped.',
        ctxDuplicate: 'Duplicate',
        labelsField: 'Labels K/V',
        childLag: 'Subtasks are ahead of the parent status: the parent never auto-completes from children; advance it manually when ready.',
        childChip: 'sub {done}/{n}',
        pinTip: '{n} subtasks · click to browse',
        childrenField: 'Subtasks',
        addSubtask: 'Add subtask',
        subtaskPh: 'New subtask title, press Enter',
        mountSubtask: 'Or attach an existing note…',
        detachSubtask: 'Detach',
        detachSubtaskTip: 'Detach from parent (return to wall)',
        parentBack: 'Parent: {title}',
        parentMark: 'parent',
        tourTitle: 'Subtask {i}/{n} · parent: {parent}',
        tourPrev: '↑ prev',
        tourNext: '↓ next',
        labelKeyPh: 'key',
        labelValuePh: 'value',
        labelRemove: 'del',
        labelAdd: 'add row',
        groupBy: 'Group by',
        noLabel: 'no label',
        labelSettings: 'Label settings',
        labelSettingsDesc: 'Register label keys and suggested values: editor inputs get candidate dropdowns; grouping and query interfaces (label: syntax / todo_list label / todo_labels) share this registry.',
        labelDefsValues: 'values (comma separated)',
        labelDefsAdd: 'add key',
        labelSaved: 'Label settings saved.',
        bulkLabels: 'Bulk labels',
        bulkLabelApply: 'set label',
        bulkLabelClear: 'clear labels',
        labelsHint: 'Create preset key-value pairs from ⋯',
        groupByKey: 'By key',
        groupByKeyValue: 'By key=value',
        ctxPostpone1: 'Postpone 1 day',
        ctxPostpone7: 'Postpone 1 week',
        duplicated: 'Duplicated: {title}',
        postponed: 'Postponed {n} day(s).',
        ctxUnarchive: 'Unarchive',
        bulkArchive: 'Archive',
        bulkUnarchive: 'Unarchive',
        bulkArchived: 'Archive action applied to {n} note(s).',
        archiveViewTip: 'View archive',
        archiveBackTip: 'Back to active wall',
        archivePath: '{from} → archived',
        pasteEmpty: 'Clipboard is empty.',
        pasteFail: 'Cannot read clipboard.',
        viewWall: 'Wall',
        viewList: 'List',
        menuViewWall: 'Wall view',
        menuViewList: 'List view',
        menuViewSchedule: 'Schedule view',
        menuLayoutScatter: 'Free scatter',
        menuLayoutKey: 'Stack (by key)',
        menuLayoutKv: 'Stack (by key=value)',
        schedOverdue: 'Overdue',
        schedToday: 'Today',
        schedWeek: 'This week',
        schedLater: 'Later',
        schedUnscheduled: 'Unscheduled',
        schedSetToday: 'Set today',
        schedEmpty: 'No notes',
        zoomIn: 'Zoom in',
        zoomOut: 'Zoom out',
        zoomReset: 'Reset zoom to 100%',
        pinNote: 'Pin to top',
        unpinNote: 'Unpin',
        pinnedBadge: 'Pinned',
        depsField: 'Blocked by',
        depAddPh: 'Add blocking note…',
        depRemove: 'Remove dependency',
        depBlockedChip: 'Blocked ({n})',
        ctxDeps: 'Blocked by',
        ctxRunNewSession: 'Run in new session',
        ctxRunExecSpace: 'Run in recurrence space',
        sentToNewSession: 'Created a new session and sent task.',
        newSessionFail: 'Creating a new session is unavailable in this DSH version.',
        recurField: 'Recurrence',
        recurCronPh: 'min hour dom mon dow, e.g. 0 9 * * 1-5',
        recurNext: 'Starts {when}',
        recurNoEnd: 'No due date',
        recurEndAt: 'Until {when}',
        recurEnded: 'Ended',
        recurTimeHint: '"Starts" is the next run time; "Ends" is the recurrence cutoff (leave empty to repeat indefinitely)',
        recurCronInvalid: 'Must be a 5-field crontab (min hour dom mon dow)',
        recurExecSpace: 'Execution space',
        recurExecCurrent: 'Current',
        recurExecNew: 'New chat',
        recurExecCurrentHint: 'Card\'s linked session: {name}',
        recurExecCurrentUnset: 'No linked session; falls back to active session',
        recurExecNewHint: 'Creates a fresh session in the linked workspace',
        recurAutoRun: 'Auto-run',
        recurAutoRunHint: 'Dispatches automatically on schedule and advances next run',
        recurRunNow: 'Run now',
        recurCornerAuto: 'Ⓐ',
        recurCornerLoop: '↻',
        recurCornerEnded: 'Ⓓ',
        recurPromptHead: 'Please run this [RECURRING TASK] (Crontab: {cron}, Execution space: {space}):',
        recurShortCurrent: 'Card chat',
        recurShortNew: 'New chat',
        recurAdvanced: 'Recurring note advanced to next run ({when}).',
        recurAutoFired: 'Recurring note "{title}" auto-triggered.',
        recurRunningPrefix: 'Running recurring task',
        recurRunningLink: 'View session',
        recurRunningTip: 'Jump to session "{name}" running "{title}"',
        recurFallbackNewSession: 'Linked session not found; created and bound a new session for future runs.',
        syncRemoteTag: 'server',
        syncTitle: 'Run mode (Sync)',
        syncDialogTitle: 'Run mode',
        syncDesc: 'Run one DSH as Server on a dedicated sync port; connect other DSH instances as Clients with URL + Token for real-time sync (data only; local file/open APIs are never exposed).',
        syncRoleStandalone: 'Standalone',
        syncRoleServer: 'Server',
        syncRoleClient: 'Client',
        syncBadgeStandalone: 'Standalone',
        syncBadgeServerErr: 'Server error',
        syncHost: 'Bind host',
        syncPort: 'Sync port',
        syncToken: 'Sync token',
        syncTokenCopy: 'Copy',
        syncTokenCopied: 'Copied to clipboard.',
        syncTokenRegen: 'Regenerate',
        syncTokenRegened: 'Generated a new sync token. Update connected clients.',
        syncLanUrls: 'LAN URLs (enter on Client)',
        syncServerUrl: 'Server URL',
        syncServerUrlPh: 'e.g. 192.168.1.10 or http://192.168.1.10:17895 (defaults to :17895)',
        syncTokenPh: 'Paste dsw_sync_... token from Server',
        syncTokenAutoPh: '(auto-generated on save)',
        syncReadOnly: 'Read-only client (block writes from this machine)',
        syncAllowClientAutoRun: 'Also auto-run recurring cards here (off by default to prevent duplicate runs)',
        syncTest: 'Test',
        syncTestOk: 'Connected ({ms}ms, {n} notes on server).',
        syncSave: 'Save & apply',
        syncPullNow: 'Sync now',
        syncPulled: 'Synced from server ({n} notes).',
        syncUploadLocal: 'Merge local notes ({n})',
        syncUploaded: 'Merged to server: added {added}, skipped {skipped}.',
        syncStatusListening: 'Listening on :{port} · {n} client(s) connected',
        syncStatusConnected: 'Connected to server · last sync {when}',
        syncStatusOffline: 'Offline (showing cached notes, reconnecting…)',
        syncBadgeServer: 'Server :{port} ({n})',
        syncBadgeClientOn: 'Synced',
        syncBadgeClientOff: 'Sync offline',
        errSyncReadOnly: 'This sync client is in read-only mode.',
        errSyncOffline: 'Sync server is unreachable. Check network or server status.',
        errSyncAuth: 'Invalid sync token.',
        errSyncUrl: 'Invalid server URL (must start with http:// or https://).',
        errSyncToken: 'Sync token is required.',
        errSyncRateLimit: 'Too many failed auth attempts. Retry in 1 minute.',
        errDepCycle: 'Dependencies cannot form a cycle.',
        errRecurrence: 'Invalid 5-field crontab expression.',
        viewToggle: 'Switch view',
        archive: 'Archive',
        selectAll: 'Select all',
        selectedN: '{n} selected',
        bulkStatus: 'Bulk status',
        bulkColor: 'Bulk color',
        bulkWorkspace: 'Bulk workspace',
        bulkDelete: 'Delete selected',
        bulkDone: 'Bulk updated {n}',
        bulkDeleted: 'Deleted {n}',
        clearSelect: 'Clear selection',
        listTitle: 'Title',
        listStatus: 'Status',
        listWorkspace: 'Workspace',
        listEnd: 'Due',
        listActions: 'Actions',
        searchHint: 'Search (status: / workspace: / session: / label:)',
        searchTip: 'status: / workspace: / session: / label:key=value\nlabel:key=platform/ → prefix\nPlain text: title/body/labels',
        remindTitle: 'Due reminders',
        remindDesc: 'Floating reminders for pending notes with an expected end, when near / past due.',
        remindEnabled: 'Enable reminders',
        remindLead: 'Lead time',
        remindSoon: 'Near-due bubble (min)',
        remindOverdue: 'Overdue bubble (min)',
        remindRe: 'Re-remind every (h)',
        remindCheck: 'Check every (min)',
        exportMd: 'Export MD',
        exportCsv: 'Export CSV',
        exportedMd: 'Markdown exported.',
        exportedCsv: 'CSV exported.',
        preview: 'Preview',
        previewTitle: 'Attachment preview',
        previewLoad: 'Loading…',
        previewFail: 'Cannot load attachment.',
        dropStatus: 'Moved to {status}',
        kbdHint: 'Keys: n new · Delete delete · r tidy',
        collapse: 'Collapse',
        quickHint: 'Double-click title/body to edit · click blank to collapse',
        title: 'Sticky wall',
        subtitle: 'Pinned one by one. Status is just a field on the note.',
        arrange: 'Tidy up',
        filterAll: 'All',
        filterRecurring: 'Recurring',
        listGroupRecurring: 'Recurring',
        search: 'Search title or body',
        allWorkspaces: 'All workspaces',
        unlinked: 'No workspace',
        removedWorkspace: 'Workspace removed',
        wallHint: 'Double-click new/edit · drag move',
        wallEmpty: 'The wall is empty',
        wallEmptyHint: 'Double-click the canvas to create one',
        noMatch: 'No notes match',
        noMatchHint: 'Try another keyword or status',
        statusPlanned: 'Planned',
        statusActive: 'In progress',
        statusDone: 'Done',
        statusCancelled: 'Cancelled',
        statusShortPlanned: 'Plan',
        statusShortActive: 'Doing',
        statusShortDone: 'Done',
        statusShortCancelled: 'Void',
        titleField: 'Title',
        titlePlaceholder: 'Title',
        noteField: 'Body',
        bodyPlaceholder: 'Write something…',
        statusField: 'Status',
        paperColor: 'Paper',
        planStartField: 'Starts',
        planEndField: 'Ends',
        workspaceField: 'Linked workspace',
        workspaceOnly: 'This workspace',
        workspaceOnlyTip: 'Show only notes in workspace "{name}"',
        workspaceAllTip: 'Show notes from all workspaces',
        sessionField: 'Linked session',
        sessionUnlinked: 'No session',
        sessionCurrentTag: 'current',
        sessionBindCurrent: 'Link current',
        sessionOpen: 'Open session ↗',
        sessionOnly: 'This chat',
        sessionOnlyTip: 'Show only notes linked to the current session',
        sessionAllTip: 'Show notes from all sessions',
        sessionJumpTip: 'Jump to linked session: {name}',
        sessionJumpFail: 'Direct session switching is unavailable here; session ID copied.',
        sessionNotFound: 'No active session is available.',
        toComposer: 'To input',
        runInSession: 'Send to chat',
        sentToComposer: 'Inserted into the current session composer.',
        sentToComposerCopied: 'Direct composer insertion is unavailable here; copied to clipboard.',
        sentToSession: 'Sent to the current session.',
        sentToLinkedSession: 'Sent to linked session ({name}).',
        sendFailed: 'Failed to send to the session. Try again.',
        handoffPromptHead: 'Please work on this sticky-wall task:',
        handoffStatusLabel: 'Status',
        handoffWorkspaceLabel: 'Workspace',
        handoffTimeLabel: 'Schedule',
        handoffLabelsLabel: 'Labels',
        handoffSubtasksLabel: 'Subtasks',
        handoffAttachmentsLabel: 'Attachments',
        liveOn: 'SSE live push connected',
        liveOff: 'SSE offline, polling fallback',
        liveLabel: 'SSE',
        agentUpdated: 'Agent updated the sticky wall.',
        attachmentsField: 'Document attachments',
        attachmentPlaceholder: 'Paste path or URL, press Enter',
        addAttachment: 'Add',
        pickLocalFile: 'Choose local file',
        pickingFile: 'Choosing…',
        attachmentHint: 'Optional. Choose local files, or paste a path/URL and press Enter.',
        missingFile: 'File not found',
        moreFields: 'More fields (dependencies, workspace, session, attachments)',
        startsAt: 'Starts',
        endsAt: 'Ends',
        timeInvalidShort: 'Invalid time',
        noStatus: 'Not set',
        plainNote: 'Plain note',
        edit: 'Edit',
        save: 'Save',
        saving: 'Saving…',
        cancel: 'Cancel',
        close: 'Close',
        remove: 'Remove',
        delete: 'Delete',
        deleteAgain: 'Click again to delete',
        deleting: 'Deleting…',
        titleRequired: 'A note needs a title or body',
        timeWarning: 'End is earlier than start',
        timeOptionalHint: 'A start time alone is fine; leave the end empty when it is not decided',
        addEnd: '+ Add end time',
        addRecur: '+ Set recurrence (Crontab)',
        clearTime: 'Clear',
        colorCream: 'Cream',
        colorLemon: 'Lemon',
        colorMint: 'Mint',
        colorSky: 'Sky',
        colorRose: 'Rose',
        colorLilac: 'Lilac',
        colorPeach: 'Peach',
        colorKraft: 'Kraft',
        colorGray: 'Gray',
        colorTea: 'Tea',
        colorFog: 'Fog',
        settings: 'Settings',
        settingsTitle: 'Sticky wall settings',
        llmTitle: 'Allow the LLM to read and change tasks',
        llmOn: 'On',
        llmOff: 'Off (default)',
        llmHelp: 'When on, lightweight todo_create is directly available (1-step note/recurring creation, low token cost) alongside todo_load_tools, which loads the remaining 17 wall management tools on demand. When off, nothing is registered.',
        llmToolsLabel: 'Direct todo_create + 17 tools loaded on demand',
        toolLoader: 'todo_load_tools (on-demand loader)',
        dataFile: 'Task data',
        configFile: 'Settings file',
        llmBadgeOn: 'LLM tools on',
        llmBadgeOff: 'LLM tools off by default',
        llmLabel: 'LLM',
        errorTitle: 'The sticky wall data endpoint is unavailable',
        errorHint: 'The panel reads and writes notes over the Web GUI HTTP endpoint. Open it in the Web GUI while signed in, then retry.',
        authError: 'Your sign-in expired. Sign in again and retry.',
        retry: 'Retry',
        requestFailed: 'The request failed. Try again.',
        errNotFound: 'That note was already deleted. Refresh and try again.',
        errStatus: 'Status must be planned, in progress, done or cancelled.',
        errTime: 'That date and time is not valid.',
        errAttachments: 'A note can keep at most 20 attachments.',
        errAttachmentInvalid: 'That attachment path or link is not valid.',
        errWallFull: 'The wall reached its note limit.',
        errConfig: 'That setting value is not valid.',
        errParentCycle: 'Parent link cannot form a cycle.',
        errInvalid: 'Some input is not valid. Check the note text and fields.',
        created: 'Note pinned',
        saved: 'Saved',
        removed: 'Deleted',
        configSaved: 'Settings updated',
        discardAsk: 'Discard the unsaved changes?',
        discardDiscard: 'Discard',
        discardKeep: 'Keep editing',
        attachmentCount: '{n} attachment(s)',
        pendingCount: '{n} pending',
        loading: 'Loading notes…',
        langTitle: 'Language',
        langDesc: 'Choose the display language for Sticky Wall; defaults to following DSH.',
        langAuto: 'Follow DSH',
        langZhCN: '简体中文',
        langZhTW: '繁體中文',
        langEn: 'English',
        dtPlaceholder: 'Select date & time',
        dtTime: 'Time',
        dtNow: 'Now',
        dtDone: 'Done',
        dtPrevMonth: 'Previous month',
        dtNextMonth: 'Next month',
      },
    }

    const CSS = `
      .todo-root{
        /* 纸张色板与纸面墨色：便签是刻意的“纸”，不跟随宿主深浅色 */
        --todo-paper-cream:#fdf6d9;
        --todo-paper-lemon:#fbf0b5;
        --todo-paper-mint:#dcefe1;
        --todo-paper-sky:#dcebf5;
        --todo-paper-rose:#f7dfe3;
        --todo-paper-lilac:#e9e2f4;
        --todo-paper-peach:#fbe4d2;
        --todo-paper-kraft:#e3cba0;
        --todo-paper-gray:#e8e6e1;
        --todo-paper-tea:#e6ebd3;
        --todo-paper-fog:#e2e7ea;
        --todo-ink:#2b271f;
        --todo-ink-soft:#5d5648;
        --todo-ink-faint:#6f6858;
        --todo-danger:#a4443c;
        --todo-paper-line:rgba(120,100,60,.2);
        --todo-paper-line-strong:rgba(120,100,60,.32);
        box-sizing:border-box;position:relative;display:flex;flex-direction:column;width:100%;height:100%;min-height:0;
        overflow:hidden;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);
        font-size:14px;line-height:1.6;container-type:inline-size;color-scheme:light dark;
      }
      .todo-topbar{
        position:relative;z-index:30;flex:none;display:flex;flex-wrap:wrap;align-items:center;
        gap:8px 12px;padding:12px 10px;border-bottom:1px solid var(--dsw-alias-border-l1);
        background:var(--dsw-alias-bg-base);
      }
      .todo-brand{display:flex;align-items:center;gap:8px;margin-right:0;min-width:0}
      .todo-brand h1{margin:0;font-size:18px;line-height:26px;font-weight:600;color:var(--dsw-alias-label-primary);white-space:nowrap}
      .todo-brand .sub{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .todo-tools{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
      .todo-search-btn{position:relative;box-sizing:border-box;flex:none;display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;padding:0;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);cursor:pointer;transition:background-color .12s,color .12s,border-color .12s}
      .todo-search-btn:hover,.todo-search-btn[aria-expanded="true"]{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
      .todo-search-btn.has-query{color:var(--dsw-alias-state-business-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary) 45%,var(--dsw-alias-border-l1))}
      .todo-search-btn.has-query::after{content:"";position:absolute;top:5px;right:5px;width:5px;height:5px;border-radius:50%;background:var(--dsw-alias-state-business-primary)}
      .todo-search-btn svg{width:14px;height:14px}
      .todo-searchbar{position:relative;z-index:29;flex:none;display:flex;align-items:center;gap:8px;padding:8px 10px;border-bottom:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base);animation:todo-fade .14s ease}
      .todo-search{box-sizing:border-box;position:relative;flex:1;min-width:0;display:flex;align-items:center;gap:8px;height:32px;padding:0 10px;border:1px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-tertiary);transition:border-color .15s}
      .todo-search-tip{position:absolute;top:calc(100% + 6px);left:0;z-index:70;width:240px;padding:8px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-2);box-shadow:var(--dsw-elevation-prominent);color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.7;white-space:pre-line;opacity:0;pointer-events:none;transition:opacity .12s}
      .todo-search-tip.show{opacity:1}
      .todo-search:focus-within{border-color:var(--dsw-alias-state-business-primary)}
      .todo-search svg{flex:none;width:14px;height:14px}
      .todo-search input{flex:1;min-width:0;height:100%;padding:0;border:0;outline:none;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px}
      .todo-search input::placeholder{color:var(--dsw-alias-label-tertiary)}
      .todo-search-clear{flex:none;display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;padding:0;border:0;border-radius:50%;background:transparent;color:var(--dsw-alias-label-tertiary);font-size:14px;line-height:1;cursor:pointer}
      .todo-search-clear:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
      .todo-chips{display:flex;align-items:center;gap:2px;box-sizing:border-box;height:32px;padding:2px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1)}
      .todo-chip{display:inline-flex;align-items:center;gap:5px;height:26px;padding:0 8px;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-tertiary);font:inherit;font-size:12px;cursor:pointer;white-space:nowrap}
      .todo-chip:hover{background:var(--dsw-alias-interactive-bg-hover)}
      .todo-chip[aria-pressed="true"]{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);font-weight:600}
      .todo-chip .dot{width:6px;height:6px;border-radius:50%;flex:none;background:var(--dsw-alias-state-idle-primary)}      .todo-chip[data-status="active"] .dot{background:var(--dsw-alias-state-business-primary)}
      .todo-chip[data-status="done"] .dot{background:var(--dsw-alias-state-done-primary)}
      .todo-chip[data-status="cancelled"] .dot{background:var(--dsw-alias-label-tertiary)}
      .todo-chip[data-status="recurring"] .dot{background:#d92d20}
      .todo-chip .n{color:var(--dsw-alias-label-tertiary);font-weight:400;font-variant-numeric:tabular-nums}
      .todo-chip-sep{flex:none;align-self:center;width:1px;height:14px;margin:0 5px;background:var(--dsw-alias-border-l3);border-radius:1px}
      .todo-chip-archive[aria-pressed="true"]{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);font-weight:600}
      .todo-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:32px;padding:0 12px;border:1px solid transparent;border-radius:var(--dsw-radius-md);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:20px;cursor:pointer;transition:background-color .12s}
      .todo-btn:disabled{cursor:not-allowed;opacity:.4}
      .todo-btn.ghost:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
      .todo-btn.primary{background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground);font-weight:600}
      .todo-btn.icon{width:30px;padding:0;border-radius:var(--dsw-radius-sm)}
      .todo-btn.outline{box-shadow:inset 0 0 0 .5px var(--dsw-alias-border-l3)}
      .todo-btn.danger{color:var(--dsw-alias-state-error-primary);box-shadow:inset 0 0 0 .5px var(--dsw-alias-state-error-primary)}
      .todo-btn.small{height:28px;padding:0 10px;font-size:12px;border-radius:var(--dsw-radius-sm)}
      @media (hover:hover){
        .todo-btn.primary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover)}
        .todo-btn.ghost:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
        .todo-btn.icon:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
        .todo-btn.danger:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover-danger)}
      }
      .todo-scroll{position:relative;flex:1;min-height:0;overflow:auto;scrollbar-gutter:stable}
      .todo-board-bg{background-color:light-dark(#EDDAB7,#3e3126);background-image:radial-gradient(ellipse at 100% 100%,light-dark(rgba(70,45,15,.12),rgba(0,0,0,.23)),transparent 72%),radial-gradient(light-dark(rgba(120,84,40,.14),rgba(0,0,0,.28)) 1px,transparent 1.3px),radial-gradient(light-dark(rgba(255,248,228,.30),rgba(255,235,200,.07)) 1px,transparent 1.4px),radial-gradient(light-dark(rgba(146,104,52,.10),rgba(0,0,0,.20)) 1.5px,transparent 2.2px);background-size:150px 345px,22px 22px,34px 34px,47px 47px;background-position:100% 100%,0 0,11px 7px,5px 19px;background-repeat:no-repeat,repeat,repeat,repeat;box-shadow:inset 0 0 46px light-dark(rgba(90,60,25,.10),rgba(0,0,0,.35))}
      .todo-flecks{position:absolute;inset:0;pointer-events:none;z-index:0;opacity:light-dark(.5,.12)}
      .todo-flecks i{position:absolute;display:block}
      .todo-canvas{position:relative;min-width:100%;min-height:100%}
      .todo-notice{margin:8px 20px 0;font-size:12px;line-height:18px;color:var(--dsw-alias-state-success-primary)}
      .todo-error{margin:8px 20px 0;font-size:12px;line-height:18px;color:var(--dsw-alias-state-error-primary)}
      .todo-wallhint{position:absolute;left:50%;top:42%;transform:translate(-50%,-50%);text-align:center;color:var(--dsw-alias-label-tertiary);font-size:13px;line-height:1.9;pointer-events:none}
      .todo-wallhint strong{display:block;color:var(--dsw-alias-label-secondary);font-size:15px;font-weight:500;margin-bottom:2px}
      .todo-statusbar{flex:none;display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:8px 20px;border-top:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-tertiary);font-size:12px;background:var(--dsw-alias-bg-base)}
      .todo-status-hint{color:#9c4030;color:light-dark(#9c4030,#d08770)}
      .todo-statusbar .sep{width:1px;height:12px;background:var(--dsw-alias-border-l1)}
      .todo-statusbar .spacer{flex:1}
      .todo-statusbar .state{font-variant-numeric:tabular-nums;white-space:nowrap}
      .todo-live-dot{box-sizing:border-box;display:inline-flex;align-items:center;gap:4px;height:24px;padding:0 8px;border:1px solid transparent;border-radius:999px;font:inherit;font-size:12px;line-height:20px;color:var(--dsw-alias-label-secondary);white-space:nowrap}
      .todo-live-dot i{width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-state-idle-primary)}
      .todo-live-dot.on i{background:var(--dsw-alias-state-success-primary);box-shadow:0 0 0 2px color-mix(in srgb, var(--dsw-alias-state-success-primary) 24%, transparent)}
      .todo-status-right{display:inline-flex;align-items:center;gap:4px;flex-wrap:wrap}
      .todo-btn.todo-toggle{height:24px;font-size:12px;line-height:20px;padding:0 8px;border-radius:999px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary)}
      .todo-toggle .dot{width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-state-idle-primary)}
      .todo-toggle[data-on="true"] .dot{background:var(--dsw-alias-state-success-primary)}

      /* ---------------- 便签 ---------------- */
      .todo-note{position:absolute;box-sizing:border-box;display:flex;flex-direction:column;width:${NOTE_W}px;height:${NOTE_H}px;padding:14px 15px 11px;border-radius:12px;background:var(--todo-paper, var(--todo-paper-cream));border:1px solid color-mix(in srgb, var(--todo-paper, var(--todo-paper-cream)) 72%, #7a621f);box-shadow:var(--dsw-elevation-panel);color:var(--todo-ink);cursor:pointer;user-select:none;touch-action:none;transition:box-shadow .16s,opacity .2s,background-color .25s,margin-top .16s;animation:todo-note-in .18s cubic-bezier(.2,.8,.2,1)}
      .todo-note.noanim{animation:none}
      .todo-note-badge{position:absolute;bottom:-8px;right:-6px;z-index:2;padding:2px 6px;border-radius:999px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary);font-size:11px;line-height:14px;font-variant-numeric:tabular-nums}
      .todo-note.dragging{cursor:grabbing;z-index:9998;box-shadow:var(--dsw-elevation-prominent)}
      .todo-note.selected{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px}
      .todo-note:hover{margin-top:-2px;box-shadow:var(--dsw-elevation-prominent)}
      .todo-note.removing{animation:todo-note-out .16s ease forwards;pointer-events:none}
      .todo-note.pulse .todo-tag .dot{animation:todo-dot-pulse .35s ease}
      .todo-note.remote-pulse{box-shadow:0 0 0 2px var(--dsw-alias-state-business-primary),var(--dsw-elevation-prominent)}
      .todo-note-session{flex:none;align-self:flex-start;max-width:100%;margin-top:4px;padding:1px 7px;border:1px solid rgba(47,93,116,.28);border-radius:999px;background:rgba(47,93,116,.08);color:#264e63;font:inherit;font-size:10.5px;line-height:15px;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .todo-note-session:hover{background:rgba(47,93,116,.16);border-color:rgba(47,93,116,.5)}
      .todo-session-actions{display:flex;align-items:center;gap:6px;margin-top:4px;flex-wrap:wrap}
      .todo-mini.primary{color:#264e63;border-color:rgba(47,93,116,.3);background:rgba(47,93,116,.08);font-weight:600}
      .todo-mini.primary:hover:not(:disabled){background:rgba(47,93,116,.16)}
      .todo-mini:disabled{opacity:.45;cursor:not-allowed}
      .todo-list-actions{display:inline-flex;align-items:center;gap:4px}
      .todo-list-session{display:inline-flex;align-items:center;margin-left:6px;padding:0 6px;height:18px;border:1px solid var(--dsw-alias-border-l3);border-radius:999px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font:inherit;font-size:10.5px;cursor:pointer;max-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;vertical-align:middle}
      .todo-list-session:hover{color:var(--dsw-alias-state-business-primary);border-color:var(--dsw-alias-state-business-primary)}
      .todo-note.quiet{filter:saturate(.55);border-color:color-mix(in srgb, var(--todo-paper, var(--todo-paper-cream)) 45%, #7a621f);box-shadow:none}
      .todo-note.quiet:hover,.todo-note.quiet:focus-visible{box-shadow:var(--dsw-elevation-panel)}
      .todo-note.arranging{transition:left .38s cubic-bezier(.2,.8,.2,1),top .38s cubic-bezier(.2,.8,.2,1),box-shadow .16s,opacity .2s}
      .todo-note-top{display:flex;align-items:center;gap:6px;flex:none;margin-bottom:7px;min-height:20px}
      /* 左缘书签式竖排状态标签 */
      .todo-ribbon{position:absolute;left:-9px;top:26px;box-sizing:border-box;writing-mode:vertical-rl;text-orientation:upright;letter-spacing:2px;padding:8px 4px;border-radius:4px;font-size:11px;line-height:1;font-weight:600;color:#fdf6d9;background:#6f6858;box-shadow:0 1px 3px rgba(0,0,0,.25);pointer-events:none;max-height:132px;overflow:hidden;transition:background-color .25s}
      .todo-ribbon[data-status="active"]{background:#2f5d74}
      .todo-ribbon[data-status="done"]{background:#3f6b45}
      .todo-ribbon[data-status="cancelled"]{background:#7a746a}
      .todo-note.pulse .todo-ribbon{animation:todo-dot-pulse .35s ease}
      .todo-tag{display:inline-flex;align-items:center;gap:5px;height:20px;padding:0 7px;border-radius:999px;background:rgba(255,255,255,.7);border:1px solid rgba(120,100,60,.16);color:var(--todo-ink-soft);font-size:11.5px;line-height:1;white-space:nowrap}
      .todo-tag .dot{width:6px;height:6px;border-radius:50%;background:#8b8476}
      .todo-tag[data-status="active"] .dot{background:#3d7e9c}
      .todo-tag[data-status="done"] .dot{background:#578a5d}
      .todo-tag[data-status="cancelled"] .dot{background:#a7a196}
      .todo-tag[data-status="cancelled"]{text-decoration:line-through}
      .todo-note-title{flex:none;margin:0 0 5px;font-size:15px;line-height:1.35;font-weight:650;letter-spacing:.1px;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere;color:var(--todo-ink)}
      .todo-note-body{flex:1;min-height:0;margin:0;padding:0 2px 0 0;font-size:13px;line-height:1.6;color:var(--todo-ink-soft);overflow:hidden;overflow-wrap:anywhere;white-space:pre-wrap;scrollbar-width:none}
      .todo-note-body::-webkit-scrollbar{display:none}
      .todo-note-labels{flex:none;display:flex;gap:4px;overflow:hidden;height:16px;margin-top:4px}
      .todo-label-chip{flex:none;max-width:96px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:0 6px;border-radius:999px;border:1px solid var(--todo-paper-line);color:var(--todo-ink-faint);font-size:10px;line-height:14px}
      .todo-label-chip.lag{border-color:#a4643c;color:#a4643c;font-weight:600}
      .todo-pin{position:absolute;top:-6px;right:1px;z-index:4;width:18px;height:26px;border:0;background:none;padding:0;cursor:pointer;transform:rotate(30deg);filter:drop-shadow(0 2px 2px rgba(0,0,0,.35))}
      .todo-pin .pin-cap{position:absolute;top:0;left:2px;width:14px;height:9px;border-radius:50%/55%;background:radial-gradient(circle at 32% 28%, #ff9d94, #e3372c 55%, #a01d14 92%)}
      .todo-pin .pin-neck{position:absolute;top:7px;left:6px;width:6px;height:7px;background:linear-gradient(90deg,#8e1a12,#e3372c 45%,#a01d14)}
      .todo-pin .pin-base{position:absolute;top:12px;left:3px;width:12px;height:7px;border-radius:50%/50%;background:radial-gradient(circle at 35% 30%, #f0705f, #c62b1f 60%, #8e1a12)}
      .todo-pin .pin-needle{position:absolute;top:18px;left:8px;width:2px;height:6px;background:linear-gradient(90deg,#8f969e,#dfe4ea 50%,#7d848c);clip-path:polygon(0 0,100% 0,50% 100%)}
      .todo-pin:hover{filter:drop-shadow(0 2px 2px rgba(0,0,0,.35)) brightness(1.12)}
      .todo-tour{position:relative;z-index:1;display:flex;flex-direction:column;gap:8px;align-items:center;max-height:100%;overflow:auto;padding:12px}
      .todo-tour-head{display:flex;align-items:center;gap:8px;width:min(440px,calc(100vw - 48px));color:var(--dsw-alias-label-secondary);font-size:12px}
      .todo-tour-head .grow{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .todo-children{display:flex;flex-direction:column;gap:4px}
      .todo-child-item{display:flex;align-items:center;gap:2px}
      .todo-child-item .todo-child-row{flex:1;min-width:0}
      .todo-child-detach{flex:none;display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;padding:0;border:0;border-radius:4px;background:transparent;color:var(--todo-ink-faint);font:inherit;font-size:13px;line-height:1;cursor:pointer;opacity:0;transition:opacity .12s,background-color .12s,color .12s}
      .todo-child-item:hover .todo-child-detach,.todo-child-item:focus-within .todo-child-detach{opacity:1}
      .todo-child-detach:hover{background:rgba(164,68,60,.12);color:var(--todo-danger)}
      .todo-child-add{display:flex;flex-direction:column;gap:6px;margin-top:6px}
      .todo-child-add input,.todo-child-add select{box-sizing:border-box;width:100%;height:28px;padding:0 7px;border:1px solid rgba(120,100,60,.3);border-radius:7px;background:rgba(120,100,60,.07);color:var(--todo-ink);font:inherit;font-size:12px;outline:none;min-width:0;color-scheme:light}
      .todo-child-add input:focus,.todo-child-add select:focus{border-color:var(--todo-ink-soft);box-shadow:0 0 0 2px rgba(93,86,72,.16)}
      .todo-parent-bar{display:flex;align-items:center;gap:6px;margin:0 28px 2px 0;padding-bottom:6px;border-bottom:1px dashed rgba(120,100,60,.2);font-size:11.5px;color:var(--todo-ink-faint)}
      .todo-parent-jump{flex:1;min-width:0;border:0;background:none;padding:0;color:var(--todo-ink-soft);font:inherit;text-align:left;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .todo-parent-jump:hover{color:var(--todo-ink);text-decoration:underline}
      .todo-child-row{display:flex;align-items:center;gap:7px;border:0;background:none;padding:3px 5px;border-radius:6px;cursor:pointer;color:var(--todo-ink-soft);font:inherit;font-size:12px;text-align:left}
      .todo-child-row:hover{background:rgba(120,100,60,.12)}
      .todo-child-tag{flex:none;box-sizing:border-box;min-width:34px;padding:0 5px;border-radius:4px;font-size:10.5px;line-height:17px;font-weight:600;text-align:center;color:#fdf6d9;background:#6f6858;box-shadow:0 1px 2px rgba(0,0,0,.16);letter-spacing:.3px}
      .todo-child-row[data-status="active"] .todo-child-tag{background:#2f5d74}
      .todo-child-row[data-status="done"] .todo-child-tag{background:#3f6b45}
      .todo-child-row[data-status="cancelled"] .todo-child-tag{background:#7a746a;text-decoration:line-through}
      .todo-child-row .t{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .todo-child-row[data-status="active"] .t{color:var(--todo-ink);font-weight:600}
      .todo-child-row[data-status="done"] .t{opacity:.82}
      .todo-child-row[data-status="cancelled"] .t{color:var(--todo-ink-faint);text-decoration:line-through}
      .todo-labelrows{display:flex;flex-direction:column;gap:6px}
      .todo-labelrow{display:flex;gap:6px;align-items:center}
      .todo-labelrow input{box-sizing:border-box;height:28px;padding:0 7px;border:1px solid rgba(120,100,60,.3);border-radius:7px;background:rgba(120,100,60,.07);color:var(--todo-ink);font:inherit;font-size:12px;outline:none;min-width:0;color-scheme:light}
      .todo-labelrow .todo-combo.k{flex:0 0 34%}
      .todo-labelrow .todo-combo.v{flex:1}
      .todo-groupselect{box-sizing:border-box;height:32px;padding:0 8px;border:1px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px}
      .todo-combo{position:relative;min-width:0}
      .todo-combo input{box-sizing:border-box;width:100%;height:28px;padding:0 20px 0 7px;border:1px solid rgba(120,100,60,.3);border-radius:7px;background:rgba(120,100,60,.07);color:var(--todo-ink);font:inherit;font-size:12px;outline:none;color-scheme:light}
      .todo-combo input:focus{border-color:rgba(120,100,60,.55)}
      .todo-combo-arrow{position:absolute;right:5px;top:50%;translate:0 -50%;display:flex;align-items:center;justify-content:center;width:14px;height:14px;border:0;background:none;color:var(--todo-ink-faint);cursor:pointer;padding:0}
      .todo-combo-list{position:absolute;z-index:60;left:0;right:0;top:calc(100% + 3px);max-height:176px;overflow:auto;padding:3px;border:1px solid rgba(120,100,60,.3);border-radius:8px;background:var(--todo-paper, var(--todo-paper-cream));box-shadow:var(--dsw-elevation-prominent)}
      .todo-combo-opt{display:block;width:100%;text-align:left;border:0;background:none;padding:4px 8px;border-radius:5px;color:var(--todo-ink-soft);font:inherit;font-size:12px;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .todo-combo-opt.hi{background:rgba(120,100,60,.14);color:var(--todo-ink)}
      .todo-note-when{flex:none;margin-top:5px;padding-top:4px;border-top:1px dashed rgba(120,100,60,.18);color:var(--todo-ink-faint);font-size:11.5px;line-height:16px;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .todo-note-when.warn{color:var(--todo-danger)}
      .todo-note-when.overdue{color:#8c2b26;font-weight:600}
      .todo-note-when.archive-path{color:var(--todo-ink-soft);font-weight:600}
      .todo-list-when.overdue{color:#8c2b26;font-weight:600}

      /* ---------------- 原地编辑 ---------------- */
      .todo-editor{position:absolute;z-index:9997;box-sizing:border-box;display:flex;flex-direction:column;gap:0;width:min(340px, calc(100% - 16px));padding:13px 14px 11px;border-radius:12px;background:var(--todo-paper, var(--todo-paper-cream));border:1px solid color-mix(in srgb, var(--todo-paper, var(--todo-paper-cream)) 62%, #7a621f);box-shadow:var(--dsw-elevation-prominent);color:var(--todo-ink);cursor:pointer;user-select:none;touch-action:none}
      .todo-editor-body{display:flex;flex-direction:column;gap:10px;flex:1;min-height:0;overflow:auto;scrollbar-width:thin}
      .todo-editor.dragging{cursor:grabbing;z-index:9998}
      .todo-editor.closing{pointer-events:none}
      .todo-collapse{position:absolute;top:8px;right:8px;z-index:2;display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;padding:0;border:none;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--todo-ink-faint);cursor:pointer}
      .todo-collapse:hover{background:rgba(120,100,60,.12);color:var(--todo-ink)}
      .todo-editor input,.todo-editor textarea,.todo-editor select{user-select:text}
      .todo-editor .title,.todo-editor textarea,.todo-textview{animation:todo-fade .15s ease}
      .todo-editor input.title{width:100%;border:0;border-bottom:1px dashed rgba(120,100,60,.3);background:transparent;padding:2px 30px 5px 0;font:inherit;font-size:17px;font-weight:650;color:var(--todo-ink);outline:none}
      .todo-editor input.title:focus{border-bottom-color:var(--todo-ink-soft);box-shadow:0 1px 0 0 var(--todo-ink-soft)}
      .todo-editor input.title::placeholder,.todo-editor textarea::placeholder{color:var(--todo-ink-faint);font-weight:400}
      .todo-editor textarea{box-sizing:border-box;width:100%;min-height:64px;max-height:240px;resize:none;border:1px solid transparent;border-radius:6px;background:transparent;padding:4px 6px;font:inherit;font-size:13px;line-height:1.6;color:var(--todo-ink-soft);outline:none;overflow-y:auto}
      .todo-editor textarea:focus{border-color:rgba(93,86,72,.3);background:rgba(120,100,60,.04);box-shadow:inset 0 0 0 1px rgba(93,86,72,.1)}
      .todo-editor-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
      .todo-editor-row .label{font-size:11px;color:var(--todo-ink-faint);white-space:nowrap}
      .todo-palette{display:flex;align-items:center;gap:5px;padding:3px 4px;flex-wrap:wrap}
      .todo-swatch{width:21px;height:21px;padding:0;border-radius:50%;border:1px solid rgba(90,75,40,.4);cursor:pointer;background:var(--swatch)}
      .todo-swatch:focus-visible{outline:2px solid var(--todo-ink-soft);outline-offset:2px}
      .todo-swatch[aria-pressed="true"]{box-shadow:0 0 0 2px rgba(255,255,255,.9),0 0 0 3px var(--todo-ink-soft)}
      .todo-time-row{display:flex;flex-direction:column;gap:8px}
      .todo-field{display:flex;flex-direction:column;gap:3px;min-width:0}
      .todo-field > span{font-size:11px;color:var(--todo-ink-faint)}
      .todo-field input,.todo-field select{box-sizing:border-box;width:100%;height:30px;padding:0 7px;border:1px solid rgba(120,100,60,.3);border-radius:7px;background:rgba(120,100,60,.07);color:var(--todo-ink);font:inherit;font-size:12px;outline:none;min-width:0;color-scheme:light}
      .todo-field input:focus,.todo-field select:focus{border-color:var(--todo-ink-soft);box-shadow:0 0 0 2px rgba(93,86,72,.16)}
      .todo-field input::-webkit-calendar-picker-indicator{opacity:.8;cursor:pointer}
      .todo-dt{position:relative;width:100%}
      .todo-dt-btn{box-sizing:border-box;width:100%;height:30px;padding:0 8px;display:flex;align-items:center;justify-content:space-between;gap:6px;border:1px solid rgba(120,100,60,.3);border-radius:7px;background:rgba(120,100,60,.07);color:var(--todo-ink);font:inherit;font-size:12px;cursor:pointer;text-align:left;transition:border-color .12s ease,background .12s ease}
      .todo-dt-btn:hover{border-color:rgba(120,100,60,.5);background:rgba(120,100,60,.11)}
      .todo-dt-btn:focus-visible{outline:none;border-color:var(--todo-ink-soft);box-shadow:0 0 0 2px rgba(93,86,72,.16)}
      .todo-dt-btn .ph{color:var(--todo-ink-faint);opacity:.85}
      .todo-dt-btn .val{font-variant-numeric:tabular-nums;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .todo-dt-btn .ico{flex:none;display:inline-flex;align-items:center;gap:4px;color:var(--todo-ink-soft)}
      .todo-dt-x{display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;border-radius:4px;font-size:13px;line-height:1;color:var(--todo-ink-faint)}
      .todo-dt-x:hover{background:rgba(120,100,60,.16);color:var(--todo-ink)}
      .todo-dt-pop{position:fixed;z-index:10050;box-sizing:border-box;padding:10px;border-radius:10px;background:color-mix(in srgb, var(--todo-paper, #fdf6d9) 78%, #ffffff);border:1px solid rgba(120,100,60,.32);box-shadow:0 8px 22px rgba(43,39,31,.18),0 2px 6px rgba(43,39,31,.08);color:var(--todo-ink, #2b271f);font-family:inherit;line-height:1.5;display:flex;flex-direction:column;gap:8px;user-select:none}
      .todo-dt-head{display:flex;align-items:center;justify-content:space-between;gap:4px}
      .todo-dt-month{font-size:12.5px;font-weight:600;color:var(--todo-ink);letter-spacing:.01em}
      .todo-dt-nav{display:inline-flex;gap:3px}
      .todo-dt-nav button{width:24px;height:24px;padding:0;border:1px solid rgba(120,100,60,.22);border-radius:6px;background:rgba(120,100,60,.06);color:var(--todo-ink-soft);font-size:13px;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}
      .todo-dt-nav button:hover{background:rgba(120,100,60,.15);color:var(--todo-ink)}
      .todo-dt-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:2px;text-align:center}
      .todo-dt-wd{font-size:10.5px;color:var(--todo-ink-faint);padding:2px 0;font-weight:500}
      .todo-dt-day{height:26px;padding:0;border:1px solid transparent;border-radius:6px;background:transparent;color:var(--todo-ink);font:inherit;font-size:11.5px;font-variant-numeric:tabular-nums;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}
      .todo-dt-day:hover{background:rgba(120,100,60,.14)}
      .todo-dt-day.out{color:var(--todo-ink-faint);opacity:.45}
      .todo-dt-day.today{border-color:rgba(120,100,60,.48);font-weight:600}
      .todo-dt-day.sel{background:var(--todo-ink);color:#fdf6d9;font-weight:600;border-color:var(--todo-ink)}
      .todo-dt-day.sel:hover{background:var(--todo-ink-soft)}
      .todo-dt-time{display:flex;align-items:center;justify-content:space-between;gap:6px;padding-top:7px;border-top:1px solid rgba(120,100,60,.18)}
      .todo-dt-time > span{font-size:11px;color:var(--todo-ink-faint)}
      .todo-dt-hm{display:inline-flex;align-items:center;gap:4px}
      .todo-dt-hm select{width:54px !important;height:26px !important;padding:0 5px !important;border:1px solid rgba(120,100,60,.28) !important;border-radius:6px !important;background:rgba(120,100,60,.08) !important;color:var(--todo-ink) !important;font-size:12px !important;font-variant-numeric:tabular-nums;cursor:pointer}
      .todo-dt-hm .sep{font-weight:600;color:var(--todo-ink-soft);font-size:12px}
      .todo-dt-foot{display:flex;align-items:center;justify-content:space-between;gap:6px;padding-top:6px;border-top:1px solid rgba(120,100,60,.18)}
      .todo-dt-foot-r{display:inline-flex;align-items:center;gap:5px}
      .todo-dt-act{height:24px;padding:0 8px;border:1px solid rgba(120,100,60,.24);border-radius:6px;background:rgba(120,100,60,.06);color:var(--todo-ink-soft);font:inherit;font-size:11.5px;cursor:pointer}
      .todo-dt-act:hover{background:rgba(120,100,60,.15);color:var(--todo-ink)}
      .todo-dt-act.primary{background:var(--todo-ink);border-color:var(--todo-ink);color:#fdf6d9;font-weight:500}
      .todo-dt-act.primary:hover{background:var(--todo-ink-soft);border-color:var(--todo-ink-soft)}
      .todo-field-head{display:flex;align-items:center;justify-content:space-between;gap:6px}
      .todo-field-head > span{font-size:11px;color:var(--todo-ink-faint)}
      .todo-time-clear{padding:4px 6px;min-height:24px;border:0;background:none;font-size:11px;line-height:16px;color:var(--todo-ink-faint);cursor:pointer}
      .todo-time-clear:hover{color:var(--todo-danger)}
      .todo-add-end{align-self:flex-start;height:26px;padding:0 9px;border:1px dashed rgba(120,100,60,.35);border-radius:7px;background:rgba(255,255,255,.35);color:var(--todo-ink-soft);font:inherit;font-size:11px;cursor:pointer}
      .todo-add-end:hover{background:rgba(255,255,255,.6);color:var(--todo-ink)}
      .todo-time-hint{margin:0;font-size:11px;line-height:16px;color:var(--todo-ink-faint)}
      .todo-invalid{margin:0;font-size:11px;line-height:16px;color:var(--todo-danger)}
      .todo-status-row{display:flex;flex-wrap:wrap;gap:4px;padding-top:7px;border-top:1px solid rgba(120,100,60,.16)}
      .todo-status-btn{display:inline-flex;align-items:center;gap:5px;height:26px;padding:0 8px;border:1px solid transparent;border-radius:7px;background:transparent;color:var(--todo-ink-soft);font:inherit;font-size:12px;cursor:pointer}
      .todo-status-btn:hover{background:rgba(80,70,40,.07)}
      .todo-status-btn[aria-pressed="true"]{background:rgba(255,255,255,.85);border-color:rgba(120,100,60,.24);color:var(--todo-ink);font-weight:600}
      .todo-status-btn .dot{width:6px;height:6px;border-radius:50%;background:#8b8476}
      .todo-status-btn[data-status="active"] .dot{background:#3d7e9c}
      .todo-status-btn[data-status="done"] .dot{background:#578a5d}
      .todo-status-btn[data-status="cancelled"] .dot{background:#a7a196}
      .todo-status-btn[data-status="cancelled"]{text-decoration:line-through}
      .todo-details{border-top:1px solid rgba(120,100,60,.16);padding-top:7px}
      .todo-details summary{cursor:pointer;font-size:11px;color:var(--todo-ink-faint);list-style:none}
      .todo-details summary.todo-details-head{display:flex;align-items:center;gap:4px}
      .todo-details:not([open]) .todo-label-plus{display:none}
      .todo-label-plus{display:inline-flex;align-items:center;justify-content:center;width:17px;height:17px;padding:0;border:0;border-radius:4px;background:transparent;color:var(--todo-ink-faint);cursor:pointer;transition:background-color .12s,color .12s}
      .todo-label-plus:hover{background:rgba(120,100,60,.12);color:var(--todo-ink)}
      .todo-details summary::-webkit-details-marker{display:none}
      .todo-details[open] summary{margin-bottom:7px}
      .todo-attach-list{display:flex;flex-direction:column;gap:4px;margin:0 0 6px;padding:0;list-style:none}
      .todo-attach{display:flex;align-items:center;gap:7px;min-width:0;padding:5px 7px;border:1px solid rgba(120,100,60,.2);border-radius:7px;background:rgba(255,255,255,.45);font-size:11.5px;line-height:16px}
      .todo-attach.openable{cursor:pointer}
      .todo-attach.openable:hover{background:rgba(120,100,60,.12)}
      .todo-attach.openable:focus-visible{outline:2px solid var(--todo-ink-soft);outline-offset:1px}
      .todo-trash-list{display:flex;flex-direction:column;margin:0;padding:0;list-style:none}
      .todo-trash-row{display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px dashed var(--dsw-alias-border-l1)}
      .todo-trash-title{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}
      .todo-trash-when{flex:none;color:var(--dsw-alias-label-tertiary);font-size:11px}
      .todo-ctx-overlay{position:fixed;inset:0;z-index:10000}
      .todo-ctx{position:fixed;z-index:10001;min-width:180px;max-width:260px;padding:4px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-2);box-shadow:var(--dsw-elevation-prominent)}
      .todo-ctx-item{position:relative;display:flex;align-items:center;gap:8px;width:100%;padding:6px 8px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;cursor:pointer;text-align:left}
      .todo-ctx-item:hover:not(:disabled),.todo-ctx-item:focus-visible:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
      .todo-ctx-item:disabled{opacity:.42;cursor:not-allowed}
      .todo-ctx-item .arrow{margin-left:auto;color:var(--dsw-alias-label-tertiary)}
      .todo-ctx-check{display:inline-flex;align-items:center;justify-content:center;width:14px;flex:none;font-size:12px;color:var(--dsw-alias-state-business-primary)}
      .todo-ctx-item .dot{width:6px;height:6px;border-radius:50%;flex:none;background:#8b8476}
      .todo-ctx-item .dot[data-status="active"]{background:#3d7e9c}
      .todo-ctx-item .dot[data-status="done"]{background:#578a5d}
      .todo-ctx-item .dot[data-status="cancelled"]{background:#a7a196}
      .todo-ctx-item .swatch{width:12px;height:12px;border-radius:50%;flex:none;background:var(--swatch);border:1px solid rgba(90,75,40,.3)}
      .todo-ctx-sep{height:1px;margin:4px 6px;background:var(--dsw-alias-border-l1)}
      .todo-ctx-sub{position:absolute;left:100%;top:-4px;z-index:10002;min-width:150px;max-width:220px;max-height:240px;overflow:auto;padding:4px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-2);box-shadow:var(--dsw-elevation-prominent);display:flex;flex-direction:column}
      .todo-ctx.flip-left .todo-ctx-sub{left:auto;right:100%}
      .todo-attach-name{flex:none;max-width:42%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}
      .todo-attach-path{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--todo-ink-faint)}
      .todo-attach-warn{flex:none;color:var(--todo-danger)}
      .todo-attach-remove{flex:none;border:0;border-radius:4px;background:transparent;color:var(--todo-ink-faint);font:inherit;font-size:11.5px;padding:1px 4px;cursor:pointer}
      .todo-attach-remove:hover{background:rgba(80,70,40,.08);color:var(--todo-danger)}
      .todo-editor-foot{display:flex;align-items:center;gap:6px;margin-top:1px}
      .todo-textview{cursor:pointer}
      .todo-view-title{margin:0 0 6px;padding-right:30px;font-size:16px;line-height:24px;font-weight:600;color:var(--todo-ink);word-break:break-word}
      .todo-view-body{margin:0 0 10px;min-height:40px;max-height:160px;overflow:auto;font-size:13px;line-height:20px;color:var(--todo-ink-soft);white-space:pre-wrap;word-break:break-word;scrollbar-width:thin;scrollbar-color:rgba(120,100,60,.28) transparent}
      .todo-view-body.can-scroll{mask-image:linear-gradient(180deg,#000 calc(100% - 16px),transparent)}
      .todo-empty-hint{color:var(--todo-ink-faint)}
      .todo-md-code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:.92em;background:rgba(120,100,60,.12);border-radius:4px;padding:0 4px}
      .todo-md-pre{margin:4px 0;padding:8px 10px;background:rgba(120,100,60,.1);border:1px solid rgba(120,100,60,.18);border-radius:7px;overflow:auto;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;line-height:1.5;white-space:pre}
      .todo-md-link{color:#2f5d4a;text-decoration:underline;text-underline-offset:2px;cursor:pointer}
      .todo-md-link:hover{color:#26503f}
      .todo-md-check{display:flex;align-items:flex-start;gap:6px;margin:1px 0;line-height:1.55}
      .todo-md-cb{flex:none;width:13px;height:13px;margin:3.5px 0 0;accent-color:#3f6b45;cursor:pointer}
      .todo-md-check-text{flex:1;min-width:0}
      .todo-md-check.done .todo-md-check-text{text-decoration:line-through;opacity:.62}
      .todo-hl{background:rgba(255,205,66,.5);color:inherit;border-radius:2px;padding:0 1px}
      .todo-quick-hint{font-size:11px;line-height:16px;color:var(--todo-ink-faint)}
      .todo-editor-foot .spacer{flex:1}
      .todo-mini{height:28px;padding:0 10px;border:1px solid transparent;border-radius:7px;background:transparent;color:var(--todo-ink-soft);font:inherit;font-size:12px;cursor:pointer}
      .todo-mini:hover{background:rgba(80,70,40,.08)}
      .todo-mini.danger{color:var(--todo-danger)}
      .todo-mini.danger:hover{background:rgba(164,68,60,.1)}

      /* ---------------- 设置弹层 ---------------- */
      .todo-overlay{position:absolute;inset:0;z-index:1000;box-sizing:border-box;display:flex;align-items:center;justify-content:center;padding:20px}
      .todo-editor-modal{position:relative;z-index:1;display:flex;max-height:100%;overflow:auto}
      .todo-mask{position:absolute;inset:0;background:var(--dsw-alias-bg-mask-1);backdrop-filter:var(--dsw-mask-blur);animation:todo-fade var(--ds-transition-duration) var(--ds-ease-in-out)}
      .todo-dialog{position:relative;z-index:1;box-sizing:border-box;display:flex;flex-direction:column;width:min(560px,100%);max-height:100%;padding:0 0 24px;overflow:hidden;border:0;border-radius:var(--dsw-radius-panel);background:var(--dsw-alias-bg-layer-2);box-shadow:var(--dsw-elevation-prominent);animation:todo-fade var(--ds-transition-duration) var(--ds-ease-in-out)}
      .todo-dialog-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:22px 14px 12px 24px}
      .todo-dialog-title{margin:0;font-size:16px;line-height:24px;font-weight:500;color:var(--dsw-alias-label-primary)}
      .todo-dialog-close{display:inline-flex;flex:none;align-items:center;justify-content:center;width:28px;height:28px;padding:0;border:0;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer}
      .todo-dialog-close:hover{background:var(--dsw-alias-interactive-bg-hover)}
      .todo-dialog-body{display:flex;flex-direction:column;gap:16px;min-height:0;padding:0 24px;overflow:auto;overscroll-behavior:contain}
      .todo-dialog-foot{display:flex;align-items:center;justify-content:flex-end;gap:8px;padding:20px 24px 0}
      .todo-setting{display:flex;align-items:flex-start;justify-content:space-between;gap:24px}
      .todo-set{display:flex;flex-direction:column;gap:8px;padding-top:14px;border-top:1px solid var(--dsw-alias-border-l1)}
      .todo-set:first-child{border-top:0;padding-top:0}
      .todo-set-head{display:flex;align-items:center;justify-content:space-between;gap:12px}
      .todo-set-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
      .todo-set-fold{gap:0;padding-top:10px}
      .todo-set-fold:first-child{padding-top:0}
      .todo-set-fold-head{display:flex;align-items:center;justify-content:space-between;gap:12px}
      .todo-set-fold-btn{flex:1;min-width:0;display:flex;align-items:center;gap:7px;padding:4px 0;border:0;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;text-align:left;cursor:pointer}
      .todo-set-fold-btn:hover .todo-setting-title{color:var(--dsw-alias-state-business-primary)}
      .todo-set-chev{flex:none;width:12px;height:12px;color:var(--dsw-alias-label-tertiary);transition:transform .15s ease}
      .todo-set-fold.open .todo-set-chev{transform:rotate(90deg)}
      .todo-set-fold-body{display:flex;flex-direction:column;gap:8px;padding:8px 0 4px 19px}
      .todo-set-fold-body>.todo-set{border-top:0;padding-top:0}
      .todo-set-fold-tag{font-size:11.5px;color:var(--dsw-alias-label-tertiary);white-space:nowrap}
      .todo-tool-pills{display:flex;flex-wrap:wrap;gap:6px}
      .todo-tool-pills code{padding:2px 6px;border-radius:6px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary);font-size:11px;line-height:16px}
      .todo-remind-grid label{display:flex;flex-direction:column;gap:4px;font-size:11px;color:var(--dsw-alias-label-secondary)}
      .todo-remind-grid input,.todo-remind-grid select{box-sizing:border-box;width:100%;height:28px;padding:0 6px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px}
      .todo-sync-seg{display:inline-flex;align-self:flex-start;width:fit-content;gap:2px;padding:2px;border-radius:8px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l2)}
      .todo-sync-seg button{border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;padding:4px 10px;cursor:pointer}
      .todo-sync-seg button[aria-pressed="true"]{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);font-weight:600}
      .todo-sync-grid{display:grid;grid-template-columns:1fr 110px;gap:8px}
      .todo-sync-grid label,.todo-sync-field{display:flex;flex-direction:column;gap:4px;font-size:11.5px;color:var(--dsw-alias-label-secondary)}
      .todo-sync-grid input,.todo-sync-field input{box-sizing:border-box;width:100%;height:30px;padding:0 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px}
      .todo-sync-row{display:flex;align-items:center;gap:6px}
      .todo-sync-row input{flex:1;min-width:0;font-family:var(--ds-font-family-code)}
      .todo-sync-urls{display:flex;flex-wrap:wrap;gap:6px}
      .todo-sync-url{display:inline-flex;align-items:center;gap:6px;padding:3px 8px;border-radius:6px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l2);font-family:var(--ds-font-family-code);font-size:11.5px;color:var(--dsw-alias-label-primary)}
      .todo-sync-check{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--dsw-alias-label-secondary);cursor:pointer;user-select:none}
      .todo-sync-check input[type="checkbox"]{width:14px;height:14px;margin:0;cursor:pointer}
      .todo-sync-status{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--dsw-alias-label-secondary)}
      .todo-sync-status i{width:7px;height:7px;border-radius:50%;flex:none;background:var(--dsw-alias-state-idle-primary)}
      .todo-sync-status.ok i{background:var(--dsw-alias-state-success-primary)}
      .todo-sync-status.bad i{background:var(--dsw-alias-state-error-primary)}
      .todo-sync-pill{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:24px;padding:0 8px;border:1px solid transparent;border-radius:999px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:20px;cursor:pointer;white-space:nowrap;transition:background-color .12s}
      .todo-sync-pill:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
      .todo-sync-pill i{width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-state-business-primary)}
      .todo-sync-pill.role-standalone i{background:var(--dsw-alias-state-business-primary)}
      .todo-sync-pill.role-server i{background:var(--dsw-alias-state-success-primary)}
      .todo-sync-pill.role-client i{background:#14b8a6}
      .todo-sync-pill.bad i{background:var(--dsw-alias-state-error-primary)}
      .todo-setting-copy{display:flex;flex-direction:column;gap:4px;min-width:0}
      .todo-setting-title{font-size:14px;line-height:20px;color:var(--dsw-alias-label-primary)}
      .todo-setting-desc{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}
      .todo-editor .todo-setting-desc{color:var(--todo-ink-faint)}
      .todo-tool-list{margin:0;padding-left:16px;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}
      .todo-label{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}
      .todo-path{margin:0;font-family:var(--ds-font-family-code);font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere}
      .todo-dialog .todo-error,.todo-dialog .todo-notice{margin:0}
      .todo-dialog .todo-mini{color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-layer-1)}
      .todo-dialog .todo-mini:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);border-color:var(--dsw-alias-border-l4)}
      .todo-dialog .todo-mini:disabled{opacity:.45;cursor:not-allowed}
      .todo-dialog .todo-mini.primary{background:var(--dsw-alias-button-primary-fill);border-color:transparent;color:var(--dsw-alias-label-primary-foreground);font-weight:600}
      .todo-dialog .todo-mini.primary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover)}
      .todo-dialog .todo-mini.danger{color:var(--dsw-alias-state-error-primary);border-color:var(--dsw-alias-state-error-primary);background:transparent}
      .todo-dialog .todo-mini.danger:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover-danger)}
      .todo-dialog .todo-field > span{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}
      .todo-dialog .todo-field select{background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-border-l4)}
      .todo-switch{position:relative;box-sizing:border-box;flex:0 0 auto;width:36px;height:20px;padding:2px;border:0;border-radius:999px;background:var(--dsw-alias-border-l3);cursor:pointer;transition:background-color 120ms ease}
      .todo-switch[aria-checked="true"]{background:var(--dsw-alias-brand-primary)}
      .todo-switch:disabled{cursor:not-allowed;opacity:.5}
      .todo-switch .knob{display:block;width:16px;height:16px;border-radius:50%;background:var(--dsw-alias-switch-thumb);transition:transform 120ms ease}
      .todo-switch[aria-checked="true"] .knob{background:var(--dsw-alias-label-primary-foreground);transform:translateX(16px)}

      /* ---------------- 设置 → 通用行 ---------------- */
      .todo-general-row{display:flex;align-items:center;justify-content:space-between;gap:24px;padding:16px 0;border-bottom:0.5px solid var(--dsw-alias-border-l2)}
      .todo-general-copy{min-width:0}
      .todo-general-title{font-size:14px;line-height:20px;color:var(--dsw-alias-label-primary)}
      .todo-general-desc{margin-top:4px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}
      .todo-general-status{margin-top:4px;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}
      .todo-general-error{margin-top:4px;color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:18px}
      .todo-general-control{display:flex;flex:none;align-items:center;gap:4px}

      /* ---------------- 侧栏图标 / 计数 ---------------- */
      .todo-pending{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px;font-variant-numeric:tabular-nums;padding:0 2px}
      .todo-pending-dot{display:block;width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-state-business-primary)}
      /* 右上入口按钮：贴合宿主图标排的尺寸与配色 */
      .todo-headbtn{position:relative;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;padding:0;border:none;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;flex:none}
      .todo-headbtn:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
      .todo-headbtn:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:1px}
      .todo-headbtn .todo-pending-dot{position:absolute;top:3px;right:3px}
      /* 启动待办悬浮框：锚按钮下方、标签条右侧空白带，单行紧凑不遮对话；宿主 token 随外观适配 */
      .todo-bubble{position:fixed;z-index:10002;transform:translateX(-100%);display:inline-flex;align-items:center;gap:8px;padding:5px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);box-shadow:var(--dsw-elevation-prominent);font-size:12px;line-height:18px;white-space:nowrap;animation:todo-fade .18s ease}
      .todo-bubble-arrow{position:absolute;top:-5px;right:12px;width:8px;height:8px;transform:rotate(45deg);background:var(--dsw-alias-bg-layer-2);border-left:1px solid var(--dsw-alias-border-l2);border-top:1px solid var(--dsw-alias-border-l2)}
      .todo-bubble-view{border:0;background:none;padding:0;color:var(--dsw-alias-state-business-primary);font:inherit;font-size:12px;line-height:18px;cursor:pointer;text-decoration:underline;text-underline-offset:2px}
      .todo-bubble.overdue{border-color:var(--dsw-alias-state-error-primary)}
      .todo-bubble.overdue .todo-bubble-arrow{border-left-color:var(--dsw-alias-state-error-primary);border-top-color:var(--dsw-alias-state-error-primary)}
      .todo-bubble.running{border-color:var(--dsw-alias-state-business-primary)}
      .todo-bubble.running .todo-bubble-arrow{border-left-color:var(--dsw-alias-state-business-primary);border-top-color:var(--dsw-alias-state-business-primary)}
      .todo-bubble-live{width:7px;height:7px;border-radius:50%;flex:none;background:var(--dsw-alias-state-business-primary);animation:todo-dot-pulse 1.2s ease-in-out infinite}
      .todo-bubble-session{max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;vertical-align:bottom}
      /* 右栏标签体：撑满右栏面板高度 */
      .todo-pane{height:100%;min-height:0;display:flex;flex-direction:column}

      .todo-root :focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}
      .todo-root .todo-note:focus-visible{outline:none;box-shadow:inset 0 0 0 2px var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary)),var(--dsw-elevation-prominent)}
      .todo-root .todo-search input:focus-visible,.todo-root .todo-note-body:focus-visible,
      .todo-root .todo-editor input:focus-visible,.todo-root .todo-editor textarea:focus-visible,.todo-root .todo-editor select:focus-visible{outline:none}
      .todo-btn.todo-toggle:hover{background:var(--dsw-alias-interactive-bg-hover)}
      @keyframes todo-fade{from{opacity:0}to{opacity:1}}
      @keyframes todo-note-in{from{opacity:0;scale:.92}to{opacity:1;scale:1}}
      @keyframes todo-note-out{to{opacity:0;scale:.9}}
      @keyframes todo-dot-pulse{0%{scale:1}45%{scale:1.7}100%{scale:1}}
      @media (max-width:900px){.todo-brand .sub{display:none}}
      @media (max-width:720px){.todo-topbar{padding:10px 10px}.todo-statusbar{padding:8px 14px}}
      .todo-bulkbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 20px;border-bottom:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);font-size:12px;animation:todo-fade .15s ease}
      .todo-bulkbar select{height:26px;border:1px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px}
      .todo-bulkbar .n{color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
      .todo-check{width:14px;height:14px;accent-color:var(--dsw-alias-state-business-primary);cursor:pointer;flex:none}
      .todo-listview{position:relative;flex:1;min-height:0;overflow:auto;padding:8px 20px 16px;scrollbar-width:none;scrollbar-gutter:stable}
      .todo-listview::-webkit-scrollbar{display:none}
      .todo-list-inner{position:relative}
      .todo-list-inner table,.todo-list-inner label,.todo-list-inner h3{position:relative;z-index:1}
      .todo-list-group{margin:0 0 14px}
      .todo-list-group>h3{margin:0 0 6px;font-size:12px;font-weight:600;color:var(--dsw-alias-label-secondary);display:flex;align-items:center;gap:6px}
      .todo-list-table{width:100%;border-collapse:collapse;font-size:12.5px;table-layout:fixed}
      .todo-list-table col.c-check{width:34px}
      .todo-list-table col.c-title{width:auto}
      .todo-list-table col.c-status{width:110px}
      .todo-list-table col.c-workspace{width:150px}
      .todo-list-table col.c-end{width:120px}
      .todo-list-table col.c-actions{width:118px}
      .todo-list-table th{text-align:left;padding:4px 8px;color:var(--dsw-alias-label-tertiary);font-weight:500;border-bottom:1px solid var(--dsw-alias-border-l1);white-space:nowrap}
      .todo-list-table td{padding:5px 8px;border-bottom:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-primary);vertical-align:middle}
      .todo-list-table tr.selected td{background:var(--dsw-alias-interactive-bg-hover)}
      .todo-list-title{border:0;background:none;padding:0;color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;font-weight:600;cursor:pointer;text-align:left;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;vertical-align:middle}
      .todo-list-title:hover{color:var(--dsw-alias-state-business-primary);text-decoration:underline}
      .todo-list-table tr.child .todo-list-title{padding-left:14px;color:var(--dsw-alias-label-secondary)}
      .todo-list-table select{height:24px;border:1px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;max-width:140px}
      .todo-list-when{color:var(--dsw-alias-label-tertiary);white-space:nowrap;font-variant-numeric:tabular-nums}
      .todo-viewtoggle{display:inline-flex;box-sizing:border-box;height:32px;border:1px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-sm);overflow:hidden}
      .todo-viewtoggle button{border:0;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;padding:0 10px;height:100%;cursor:pointer}
      .todo-viewtoggle button[aria-pressed="true"]{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);font-weight:600}
      .todo-boxbtn{box-sizing:border-box;display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 12px;border:1px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:20px;cursor:pointer;transition:background-color .12s}
      .todo-boxbtn:hover{background:var(--dsw-alias-interactive-bg-hover)}
      .todo-boxbtn[aria-pressed="true"]{background:var(--dsw-alias-interactive-bg-hover);font-weight:600}
      .todo-boxbtn .n{color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}
      .todo-pile{position:absolute;cursor:grab}
      .todo-pile.dragging{cursor:grabbing;z-index:9998}
      .todo-pile-back{position:absolute;box-sizing:border-box;width:${NOTE_W}px;height:${NOTE_H}px;border-radius:12px;border:1px solid color-mix(in srgb, var(--todo-paper, var(--todo-paper-cream)) 72%, #7a621f);background:var(--todo-paper, var(--todo-paper-cream));box-shadow:var(--dsw-elevation-panel);opacity:.9}
      .todo-pile-top{position:absolute;left:0;top:0;z-index:1;width:${NOTE_W}px;height:${NOTE_H}px}
      .todo-pile-top .todo-note{box-shadow:-5px 1px 7px rgba(60,40,15,.35)}
      .todo-pile-badge{position:absolute;top:-8px;right:-6px;z-index:2;padding:2px 6px;border-radius:999px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary);font-size:11px;line-height:14px;font-variant-numeric:tabular-nums}
      .todo-pile-badge.side{top:86px;left:-24px;right:auto;box-sizing:border-box;writing-mode:horizontal-tb;text-orientation:mixed;letter-spacing:.5px;padding:4.5px 24px 4.5px 2px;clip-path:inset(0 calc(100% - 24px) 0 0);border-radius:6px 0 0 6px;font-size:10px;line-height:1.2;font-weight:400;color:#fff8ee;background:#c0392b;box-shadow:0 1px 3px rgba(0,0,0,.25);pointer-events:none;transition:background-color .25s}
      .todo-attach-thumb{width:34px;height:34px;object-fit:cover;border-radius:6px;border:1px solid rgba(120,100,60,.25);flex:none;cursor:zoom-in;background:rgba(255,255,255,.4)}
      .todo-preview-img{max-width:100%;max-height:60vh;object-fit:contain;border-radius:8px;display:block;margin:0 auto}
      .todo-preview-pre{margin:0;padding:10px 12px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);border-radius:8px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;line-height:1.6;white-space:pre-wrap;word-break:break-word;max-height:60vh;overflow:auto}
      .todo-preview-md{max-height:60vh;overflow:auto;font-size:13px;line-height:1.7;color:var(--dsw-alias-label-primary)}
      .todo-remind-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;margin-top:6px}
      .todo-remind-grid label{display:flex;flex-direction:column;gap:3px;font-size:11px;color:var(--dsw-alias-label-tertiary)}
      .todo-remind-grid input,.todo-remind-grid select{height:26px;border:1px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;padding:0 6px}
      /* 画布缩放控件 + SVG 依赖连线 + 置顶标记 + 周期控件 + 排期视图 */
      .todo-wall-wrap{position:relative;flex:1;min-height:0;display:flex;flex-direction:column;overflow:hidden}
      .todo-canvas-sizer{position:relative;min-width:100%}
      .todo-zoom-pill{position:absolute;right:14px;bottom:14px;z-index:12;display:inline-flex;align-items:center;gap:0;padding:2px;border:1px solid rgba(122,98,31,.28);border-radius:8px;background:color-mix(in srgb, var(--todo-paper-cream) 86%, #e4cfa8);backdrop-filter:blur(4px);box-shadow:0 2px 6px rgba(74,54,24,.14),inset 0 1px 0 rgba(255,255,255,.55);font-size:11.5px;color:var(--todo-ink-soft);opacity:.86;transition:opacity .15s,box-shadow .15s}
      .todo-zoom-pill:hover,.todo-zoom-pill:focus-within{opacity:1;box-shadow:0 3px 10px rgba(74,54,24,.18),inset 0 1px 0 rgba(255,255,255,.6)}
      .todo-zoom-pill button{display:inline-flex;align-items:center;justify-content:center;min-width:24px;height:22px;padding:0 6px;border:0;border-radius:6px;background:transparent;color:var(--todo-ink-soft);font:inherit;font-size:11.5px;font-variant-numeric:tabular-nums;cursor:pointer;transition:background-color .12s,color .12s}
      .todo-zoom-pill button:hover{background:rgba(120,100,60,.14);color:var(--todo-ink)}
      .todo-zoom-pill button:disabled{opacity:.38;cursor:default;background:transparent}
      .todo-zoom-sep{width:1px;height:12px;background:rgba(120,100,60,.2);flex:none}
      .todo-dep-svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:0;overflow:visible}
      .todo-dep-path{fill:none;stroke-width:1.6;transition:opacity .15s,stroke-width .15s}
      .todo-dep-path.pending{stroke:#c4783c;stroke-dasharray:5 3.5;opacity:.68}
      .todo-dep-path.done{stroke:#5f8c60;opacity:.32}
      .todo-dep-path.hi{stroke-width:2.3;opacity:.96}
      .todo-dep-path.dim{opacity:.14}
      .todo-note.pinned{z-index:3}
      .todo-pinned-badge{display:inline-flex;align-items:center;justify-content:center;vertical-align:-2px;margin-right:4px;color:#b8781d}
      .todo-editor-pin{position:absolute;top:10px;right:38px;width:24px;height:24px;display:inline-flex;align-items:center;justify-content:center;border:0;border-radius:6px;background:transparent;color:var(--todo-ink-faint);cursor:pointer;padding:0;transition:background-color .12s,color .12s}
      .todo-editor-pin:hover{background:rgba(120,100,60,.14);color:var(--todo-ink)}
      .todo-editor-pin[aria-pressed="true"]{color:#b8781d}
      .todo-label-chip.dep{background:rgba(196,120,60,.15);border-color:rgba(196,120,60,.36);color:#8f5020}
      .todo-label-chip.recur{background:rgba(76,120,168,.13);border-color:rgba(76,120,168,.3);color:#355d86}
      .todo-recur-box{display:flex;flex-direction:column;gap:6px;margin-top:2px}
      .todo-recur-cron{box-sizing:border-box;width:100%;height:28px;padding:0 8px;border:1px solid rgba(120,100,60,.3);border-radius:7px;background:rgba(120,100,60,.07);color:var(--todo-ink);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;outline:none}
      .todo-recur-cron:focus{border-color:var(--todo-ink-soft);box-shadow:0 0 0 2px rgba(93,86,72,.16)}
      .todo-recur-cron.bad{border-color:var(--todo-danger)}
      .todo-recur-bar{display:flex;align-items:center;justify-content:space-between;gap:4px;flex-wrap:nowrap}
      .todo-recur-right{display:inline-flex;align-items:center;gap:6px;margin-left:auto;flex:none}
      .todo-recur-run{height:24px;padding:0 6px;border:1px solid rgba(76,120,168,.38);border-radius:6px;background:rgba(76,120,168,.12);color:#2d547c;font:inherit;font-size:11px;font-weight:500;cursor:pointer;white-space:nowrap;transition:background-color .12s,border-color .12s}
      .todo-recur-run:hover{background:rgba(76,120,168,.22);border-color:rgba(76,120,168,.55)}
      .todo-note.recurring{border-top:3px solid #4d78a6}
      .todo-note.recurring.auto{border-top-color:#d92d20}
      .todo-note.recurring.ended{border-top-color:#9a9282}
      .todo-note.recurring .todo-note-title{padding-right:10px}
      .todo-note.recurring:has(.todo-recur-corner.shifted) .todo-note-title{padding-right:30px}
      .todo-editor.recurring{border-top:3px solid #4d78a6}
      .todo-editor.recurring.auto{border-top-color:#d92d20}
      .todo-editor.recurring.ended{border-top-color:#9a9282}
      .todo-recur-corner{position:absolute;top:4px;right:5px;z-index:2;display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;font-size:12.5px;line-height:1;font-weight:600;color:#4d78a6;pointer-events:none;user-select:none}
      .todo-recur-corner.auto{color:#d92d20}
      .todo-recur-corner.ended{color:#7a7265}
      .todo-recur-corner.shifted{right:22px}
      .todo-sched-row.recurring{border-left:3px solid #4d78a6}
      .todo-sched-row.recurring.auto{border-left-color:#d92d20}
      .todo-sched-row.recurring.ended{border-left-color:#9a9282}
      .todo-list-table tr.recurring td:first-child{box-shadow:inset 3px 0 0 #4d78a6}
      .todo-list-table tr.recurring.auto td:first-child{box-shadow:inset 3px 0 0 #d92d20}
      .todo-list-table tr.recurring.ended td:first-child{box-shadow:inset 3px 0 0 #9a9282}
      .todo-exec-seg{display:inline-flex;gap:2px;padding:2px;border-radius:7px;background:rgba(120,100,60,.09);border:1px solid rgba(120,100,60,.18);flex:none}
      .todo-exec-seg button{border:0;border-radius:5px;background:transparent;color:var(--todo-ink-soft);font:inherit;font-size:11px;padding:3px 6px;cursor:pointer;white-space:nowrap;transition:background-color .12s,color .12s}
      .todo-exec-seg button[aria-pressed="true"]{background:rgba(255,252,240,.9);color:var(--todo-ink);font-weight:600;box-shadow:0 1px 2px rgba(60,40,15,.12)}
      .todo-recur-check{display:inline-flex;align-items:center;gap:4px;font-size:11px;color:var(--todo-ink-soft);cursor:pointer;user-select:none;white-space:nowrap}
      .todo-editor .todo-field .todo-recur-check input[type="checkbox"],.todo-recur-check input[type="checkbox"]{width:13px;height:13px;min-width:13px;padding:0;margin:0;border:0;background:transparent;box-shadow:none;accent-color:#4d78a6;cursor:pointer;flex:none}
      .todo-recur-meta{font-size:11px;line-height:15px;color:var(--todo-ink-faint);margin:-2px 0 0}
      .todo-recur-meta.bad{color:var(--todo-danger)}
      .todo-sched-group{margin:0 0 16px}
      .todo-sched-head{display:flex;align-items:center;gap:6px;margin:0 0 8px;font-size:12.5px;font-weight:600;color:var(--dsw-alias-label-secondary)}
      .todo-sched-head.overdue{color:var(--dsw-alias-state-error-primary)}
      .todo-sched-head.today{color:#35628d}
      .todo-sched-head .n{font-weight:500;opacity:.75;font-variant-numeric:tabular-nums}
      .todo-sched-list{display:flex;flex-direction:column;gap:6px}
      .todo-sched-row{display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:9px;border:1px solid color-mix(in srgb, var(--todo-paper, var(--todo-paper-cream)) 74%, #7a621f);background:var(--todo-paper, var(--todo-paper-cream));color:var(--todo-ink);box-shadow:0 1px 2px rgba(60,40,15,.08)}
      .todo-sched-row.quiet{opacity:.68}
      .todo-sched-row .todo-sched-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}
      .todo-sched-row .todo-sched-top{display:flex;align-items:center;gap:6px;min-width:0}
      .todo-sched-title{border:0;background:none;padding:0;color:var(--todo-ink);font:inherit;font-size:13px;font-weight:600;text-align:left;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%}
      .todo-sched-title:hover{text-decoration:underline}
      .todo-sched-meta{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:11px;color:var(--todo-ink-faint)}
      .todo-sched-meta .overdue{color:#a8332c;font-weight:600}
      .todo-sched-actions{display:flex;align-items:center;gap:4px;flex:none}
      .todo-sched-actions select{height:24px;border:1px solid rgba(120,100,60,.28);border-radius:6px;background:rgba(255,255,255,.55);color:var(--todo-ink);font:inherit;font-size:11.5px;padding:0 4px;color-scheme:light}
      .todo-sched-btn{height:24px;padding:0 7px;border:1px solid rgba(120,100,60,.28);border-radius:6px;background:rgba(255,255,255,.5);color:var(--todo-ink-soft);font:inherit;font-size:11px;cursor:pointer;white-space:nowrap}
      .todo-sched-btn:hover{background:rgba(255,255,255,.85);color:var(--todo-ink)}
      @media (prefers-reduced-motion:reduce){.todo-mask,.todo-dialog{animation:none}.todo-note,.todo-note.arranging,.todo-note.removing,.todo-note.pulse .todo-tag .dot,.todo-note.pulse .todo-ribbon,.todo-editor .title,.todo-editor textarea,.todo-textview,.todo-bubble,.todo-bulkbar,.todo-switch,.todo-switch .knob,.todo-search{transition:none;animation:none}.todo-note:hover{margin-top:0}}
      /* 窄右栏响应式：chips 独立成行横滑，搜索与按钮收紧 */
      @container (max-width:560px){
        .todo-topbar{padding:10px 10px;gap:6px 8px}
        .todo-search{width:110px}
        .todo-tools{flex-wrap:nowrap}
        .todo-chips{order:3;flex:1 1 100%;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}
        .todo-chips::-webkit-scrollbar{display:none}
      }
      @container (max-width:400px){
        .todo-search{width:96px}
        .todo-brand h1{font-size:14px}
        .todo-btn{padding:0 8px}
        .todo-status-hint{display:none}
      }
      @container (max-width:360px){
        .todo-topbar{padding:6px 8px;gap:4px 6px}
        .todo-chip{padding:3px 7px;font-size:11.5px}
        .todo-statusbar{padding:4px 8px;gap:6px}
        .todo-live-badge,.todo-llm-badge,.todo-sync-badge{padding:2px 6px;font-size:10.5px}
        .todo-editor{width:calc(100% - 12px);padding:10px 10px 9px}
        .todo-bulkbar{padding:6px 8px;gap:5px}
        .todo-zoom{right:8px;bottom:34px}
      }
      .todo-note.recurring.paused{border-top-color:#b8860b}
      .todo-editor.recurring.paused{border-top-color:#b8860b}
      .todo-recur-corner.paused{background:rgba(184,134,11,.16);color:#9a6b00;border-color:rgba(184,134,11,.35)}
      .todo-recur-hist{display:flex;flex-direction:column;gap:4px;width:100%;margin-top:6px;padding-top:6px;border-top:1px dashed rgba(120,100,60,.22);box-sizing:border-box}
      .todo-recur-hist-head{font-size:11px;color:var(--todo-ink-faint);display:flex;align-items:center;justify-content:space-between}
      .todo-recur-hist-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:3px;max-height:110px;overflow-y:auto;overflow-x:hidden}
      .todo-recur-hist-item{display:flex;align-items:center;gap:6px;font-size:11px;color:var(--todo-ink-soft);font-variant-numeric:tabular-nums;min-width:0}
      .todo-recur-hist-item .ts{flex:none;white-space:nowrap}
      .todo-recur-hist-item .dot{width:6px;height:6px;border-radius:50%;flex:none;background:#16a34a}
      .todo-recur-hist-item .dot.err{background:#dc2626}
      .todo-recur-hist-item button{border:0;background:transparent;color:#2f6aa3;font:inherit;font-size:11px;padding:0;cursor:pointer;text-decoration:underline;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0;flex:1;text-align:left}
      .todo-recur-hist-item button:hover{color:#1d4f82}
      .todo-note.unlocked-pulse{animation:todo-unlock-pulse 1.6s ease-out}
      @keyframes todo-unlock-pulse{0%{box-shadow:0 0 0 0 rgba(22,163,74,.55)}60%{box-shadow:0 0 0 8px rgba(22,163,74,0)}100%{box-shadow:none}}
      .todo-conflict-box{margin-top:6px;padding:8px 10px;border-radius:8px;border:1px solid rgba(217,119,6,.45);background:rgba(245,158,11,.12);color:var(--todo-ink);font-size:11.5px;display:flex;flex-direction:column;gap:6px}
      .todo-conflict-actions{display:flex;gap:6px;flex-wrap:wrap}
    `

    /** 入口按钮先于墙面板挂载，CSS 必须全局注入一次，不能只靠面板组件内的 <style>。 */
    function ensureStyle() {
      if (typeof document === 'undefined') return () => {}
      const id = 'wysl-dsh-sticky-wall-style'
      let node = document.getElementById(id)
      let created = false
      if (!node) {
        node = document.createElement('style')
        node.id = id
        node.textContent = CSS
        document.head.appendChild(node)
        created = true
      }
      return () => {
        if (created && node && node.parentNode) node.parentNode.removeChild(node)
      }
    }

    function formatEntry(entry, params) {
      if (typeof entry !== 'string') return ''
      if (!params) return entry
      return entry.replace(/\{(\w+)\}/g, (match, name) => (params[name] === undefined ? match : String(params[name])))
    }

    function requestErrorText(t, result) {
      if (!result) return t('requestFailed')
      if (result.error === 'AUTH' || result.code === 'AUTH') return t('authError')
      const known = {
        NOT_FOUND: 'errNotFound',
        STATUS_INVALID: 'errStatus',
        TIME_INVALID: 'errTime',
        ATTACHMENTS_LIMIT: 'errAttachments',
        ATTACHMENT_INVALID: 'errAttachmentInvalid',
        WALL_FULL: 'errWallFull',
        CONFIG_INVALID: 'errConfig',
        PARENT_CYCLE: 'errParentCycle',
        DEPENDENCY_CYCLE: 'errDepCycle',
        DEPENDENCY_INVALID: 'errInvalid',
        RECURRENCE_INVALID: 'errRecurrence',
        SYNC_READ_ONLY: 'errSyncReadOnly',
        SYNC_OFFLINE: 'errSyncOffline',
        SYNC_AUTH_FAILED: 'errSyncAuth',
        SYNC_URL_INVALID: 'errSyncUrl',
        SYNC_TOKEN_REQUIRED: 'errSyncToken',
        SYNC_RATE_LIMITED: 'errSyncRateLimit',
        CONFLICT: 'errConflict',
        COLOR_INVALID: 'errInvalid',
        POSITION_INVALID: 'errInvalid',
        INVALID: 'errInvalid',
        SUBTASKS_INVALID: 'errInvalid',
      }
      const key = known[result.code]
      return key ? t(key) : t('requestFailed')
    }

    function pad(value) {
      return String(value).padStart(2, '0')
    }

    function toLocalInput(iso) {
      if (!iso) return ''
      const date = new Date(iso)
      if (Number.isNaN(date.getTime())) return ''
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
    }

    function fromLocalInput(value) {
      if (!value) return null
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return null
      return date.toISOString()
    }

    function formatWhen(value) {
      if (!value) return ''
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return value
      return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
    }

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
