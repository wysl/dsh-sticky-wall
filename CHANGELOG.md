# Changelog

## 0.3.1

### 前端

- 状态筛选视图（规划中 / 进行中 / 已完成 / 已撤销 / 归档）恢复拖动：各视图统一使用保存坐标，不再强制紧凑自动布局，也不再禁用拖拽。

### 兼容性

- 支持 DSH 0.3.0 系列（含预发布小版本）：`engines.dsh` 扩展为 `^0.2.2-rc.1 || ^0.2.3-alpha.2 || ^0.3.0-0`，README 兼容性表同步。

## 0.3.0

安全加固、后端与前端修复的整备版（从 0.2.0 起累积的问题一次修完）。

### 安全

- `/open` 不再经 `cmd.exe /c start` 启动（消除 Windows 命令注入与任意程序执行）：改为 `powershell.exe` 经环境变量 `DSH_OPEN_TARGET` 调 `Start-Process`；拒绝控制字符、非 `http(s)` 协议，并拦截 `.exe`/`.bat`/`.ps1`/`.vbs`/`.lnk` 等危险可执行与脚本后缀（返回 `400 ATTACHMENT_INVALID`）。
- `/open` 与 `/file` 仅接受**已登记在现有便签附件中**的路径/链接；未登记返回 `404 NOT_FOUND` 且不触盘，堵住任意本地文件读取与文件存在性探测。
- 所有 `POST` 路由强制 `Content-Type: application/json`，否则 `415 UNSUPPORTED_MEDIA_TYPE`，在 DSH 0.2.2-rc.5（忽略 `auth: 'required'`）下阻断浏览器 CSRF 简单请求。

### 后端 / LLM 工具

- `todo_trash` 修好：此前读错字段（`result.trash`）导致永远返回 "Trash is empty"，现正确列出回收站条目（id / 标题 / 删除时间）。
- `defaultWorkspaceId()` 统一 `\` 与 `/` 后再做前缀匹配，Windows 子目录工作区可正确自动关联，且 `E:\dsh-other` 不再误匹配 `E:\dsh`。
- 损坏的 `trash.json` 不再让插件启动崩溃：改名留档 `trash.json.corrupt-<时间戳>.json` 并重置为空；`tasks.json` 与 `trash.json` 均纳入 mtime+size 热重载。
- `todo_split` 修正父任务回溯（拆出 `planned` 子任务时父任务自身回到 `planned`）；`split` / `bulkUpdate` / `importWall` 改为先全量校验再落位，中途失败不再污染内存。
- `todo_duplicate` 对 200 字标题自动截断再拼 ` (副本)`，不再因超长报错；`duplicate` 与 `postpone` 返回克隆对象。
- `todo_arrange` 只排布未归档主便签，不再因归档/子任务占槽而留空洞。
- 导出 JSON 与 `todo_import` 往返保留 `labelDefs` 标签注册表。
- `writeJsonAtomic` 使用进程号+随机后缀临时文件并在失败时清理；`cascadeStatus` / `floorParentPlanned` 增加环检测，异常环形 `parentId` 不再死循环。
- `PLUGIN_VERSION` 改为读取 `package.json`，版本号不再漂移。

### 前端

- 列表视图下墙内快捷键（`Ctrl+Z`、`Delete`、`/`、`n`、`r`）恢复生效；切回墙视图重新绑定滚动虚拟化与宽度监听（含 `ResizeObserver` 与隐藏 tab 兜底）。
- 组合模式：先对全部非子任务、非「进行中」卡分堆再按锚点裁剪视口，视口外卡片不再从堆里丢失；拖动整堆按统一位移平移，第 2+ 堆不再瞬移/误带走其他卡；越界拖动松手不再卡顿 1.5s；组合模式下父卡图钉可正常就地巡览子任务。
- 导入导出往返：CSV 支持含换行与引号的多行正文、`archived` 与 `labels` 字段；Markdown 解析兼容导出的 `  - meta:` 前缀。
- `http(s)` 链接附件不再走本地 `/file` 预览而误报 404。
- 编辑卡：标签修改计入撤销栈、卸载保存读取最新草稿、打开预览/标签下拉按 `Esc` 不再连带关闭编辑卡、结束时间跟随外部变更。
- 取消空白草稿不污染 `Ctrl+Z` 撤销栈；批量条按 50 条分批，支持一次操作超过 50 张卡；「整理墙面」排除归档与子任务。
- 到期提醒文案按 `remind.leadMinutes` 动态显示（不再固定「1 小时」）；补齐子任务进度领先的琥珀色 chip 与「子任务」状态点配色；右键子菜单在窗口右缘自动向左弹出。
- 统一为**双击**便签进入编辑（自由墙与筛选用一致手势）。

### 工程

- `engines.node` 放宽到 `>=20.19.0`。
- 测试去掉硬编码绝对路径；`probe-interact.mjs` 的 HTML 调试输出改为 `DUMP_HTML=1` 时写入。
- 回归测试从 91 项增至 107 项，覆盖本轮全部修复。
- 同步 README / RELEASING / locale 文案（18 个工具含 `todo_labels`、11 种纸色、`todo_split` 默认继承父状态、`trash.json`、`v*` tag 发布流程）。

## 0.2.1

- 发布流程验证版：内容与 0.2.0 相同，首次改由 GitHub Actions（OIDC Trusted Publishing，staged publish + 人工批准）发布，用于验证 Trusted Publisher 配置。

## 0.2.0

- 子任务查看改为**原卡面就地牌堆**（同组合模式手感）：点图钉或悬停父卡按 ↑/↓，父卡原位变成子任务牌堆（i/n 徽标、滚轮/方向键循环、背后纸边），**不弹模态放大**；Esc 返回父卡。

- 子任务**默认不上墙**：墙（零散/组合）只渲染主任务；子任务经图钉巡览、编辑卡子任务清单、列表视图（缩进 ↳ 行，紧跟父行）查看；chips 计数、pending、到期提醒均只算主任务。

- **子任务关系与巡览**：父卡右上角红色圆柱图钉（有子任务才显示），点击或 ↑/↓ 依次巡览子任务（模态编辑卡 + 上一个/下一个）；编辑卡内子任务清单（状态点+标题+点击跳转）与完成进度；父状态滞后于子任务时以琥珀色「子 x/y」chip 与说明标明关系。状态逻辑：父→子级联同状态；子规划⇒父规划（向上回溯）；子完成不推父完成；split 子任务默认继承父状态。

- 组合分组简化为两档：仅按键 / 按键值（按卡首个标签键归堆，无标签单独一堆）；状态不再作为分组维度（由 chips 筛选）；移除按段/按状态选项。

- 标签审计修复：键字符校验（空格/`=:`/`,` 报 `LABEL_KEY_INVALID`，载入与 UI 同规则清洗）；导出携带 `labelDefs`、导入 replace 覆盖 / merge 并集恢复预置；展开卡标签行在外部变更且未聚焦时同步防覆盖；批量条新增「批量标签」（设为该标签 / 清空）。

- 标签值支持**路径式所属关系**（如 `公司: 平台/客户端api`）：`label:键=平台/` 前缀匹配（手动搜索与 `todo_list label` 同语义）；组合「分组依据」新增按第 1 段 / 前 2 段分堆；编辑区提示同步说明。

- **标签设定注册表**：⋯ 菜单新增「标签设定」弹层，注册标签键与可选值（存 config.labelDefs）；编辑器键/值输入接 datalist 候选；分组下拉并入注册键；新增 `/labels` 路由与 `todo_labels` 工具（注册表 + 在用键值计数），查询接口共用注册表。按需加载入口现十八个工具、路由 20 条。

- **标签 K/V**：便签新增 `labels`（≤12 组，键 ≤40 / 值 ≤120 字符）。手动：展开卡「标签 K/V」行编辑（失焦保存）、小卡与列表显示标签 chips；搜索语法 `label:k=v` / `label:k`；组合态新增「分组依据」选择（按状态 / 按标签 K），同状态内按标签值再分堆（无标签单独一堆），堆可整体拖拽。LLM：`todo_create`/`todo_update`/`todo_bulk_update` 支持 `labels`，`todo_list` 支持 `label` 过滤，`describe` 输出标签。

- 纸色扩展至 11 种：新增 peach 桃 / kraft 牛皮 / gray 灰 / tea 茶 / fog 雾；调色板、批量改色、LLM `color` 校验与导入导出同步。

- 能力对齐首批：新增 LLM 工具 `todo_trash`/`todo_empty_trash`/`todo_export`/`todo_import`/`todo_stats`/`todo_duplicate`/`todo_postpone`（按需加载入口现十七个工具）；手动右键新增「复制便签 / 延期 1 天 / 延期 1 周」，均接入 Ctrl+Z 撤销；replace 导入与清空回收站在 LLM 侧需显式 `confirm:true` 闸门。

- 放宽 `engines.dsh` 到 `^0.2.2-rc.1 || ^0.2.3-alpha.2`；老版本缺右栏服务时运行时降级为「左导航 + 主面板」，右栏服务就绪后自动撤销降级入口。

- LLM 工具链路对齐归档：`todo_list` 默认排除归档，新增 `archived=exclude|only|include` 参数；`describe` 输出归档标记 `<状态> -> archived`，模型可分辨归档与活跃便签。
- **真归档**：新增独立 `archived` 字段与 archive/unarchive 操作/路由/Agent 工具（`todo_archive`/`todo_unarchive`）；右键菜单与批量条支持归档/取消归档；归档 chip 改为活跃墙↔归档区切换（计数随区）；归档不删数据不改状态，Ctrl+Z 可撤销。按需加载入口现十个工具。

- 组合/零散切换为**即时切换（无过渡动画）**；曾尝试发牌/收拢动画，按用户要求移除。
- 组合/零散牌堆：整理右侧新增切换按钮；组合态同状态（除进行中）卡叠成牌堆，堆顶标题处滚轮循环切换（passive:false 原生 wheel），背后两层纸边 + i/n 计数；零散恢复自由摆放。

- 去除小卡与展开卡顶部胶带装饰；小卡尺寸定为 220×260、状态改左缘书签式竖排标签。

- 效率包：键盘流（Ctrl+Shift+T 开墙；墙内 `/` 搜索、`n` 新建、`e` 编辑、Delete 删除）；多选+批量条（wall Ctrl/⌘+点击、list 复选+全选，批量改状态/纸色/工作区/删除）；拖卡到状态 chip 直接改状态；双击墙面空白按坐标新建；**草稿便签（双击/新建）关闭时若没有任何编辑/选项操作自动取消创建**（拖动摆放不算修改）。
- 组织包：wall/list 视图切换（list 按状态分组表格）；**列表内点标题就地模态编辑，不再跳回墙视图**（复选仅选中）；归档开关（默认隐藏已完成/已撤销，带计数）；搜索 `status:`/`workspace:` 语法 + Enter 滚动定位首匹配。
- 提醒可配置：设置弹层提醒区（开关/提前量/临近与过期长显时长/再提醒间隔/复检间隔）持久化到 config.json，到期提醒全读配置。
- 数据包：导出 Markdown checklist / CSV；导入自动识别 .json/.md/.csv；附件图片缩略图 + 图片/md/txt 预览弹层（主机 /file 路由，≤5MB 白名单）。
- 修复：doExport/doImport 误置于 GeneralSettingsRow 导致 SettingsDialog 引用报错，移回 SettingsDialog。

- 查缺补漏 1–4：① 删除进回收站（trash.json，保留 50 条）+ 删除通知「撤销」+ 顶栏回收站弹层（恢复/清空）+ `todo_restore`；② 设置弹层备份与恢复（导出 JSON / 导入 merge|replace）；③ 大墙视口虚拟化渲染（rAF 滚动更新可见集合）；④ Agent 批量 `todo_bulk_update` 与 `todo_arrange`。按需加载入口现为八个工具。
- 到期提醒（复用启动悬浮框）：只检测设了 `planEndAt` 且仍待完成（planned/active）的卡；**1h 内临近**弹「N 个便签 1 小时内到期」气泡**持续 30min**，**已过期**弹「N 个便签已到期」（红边框）**持续 10min**；之后同一卡同一阈值**每 1h** 再提醒；5min 复检；与启动气泡互斥不同屏；无到期日的卡不检测。
- 启动待办提示为**悬浮框**（popover）：锚在顶栏便签按钮下方、右缘对齐按钮，落在标签条右侧空白带内（单行紧凑，不遮对话区）；带指向上方的小箭头、阴影圆角；启动约 2s 显示「N 个待完成 + 查看」，每次页面加载一次、6s 淡出、点外/Esc 关闭、resize 重新锚定不关闭；portal 挂 body；宿主 token 随浅色/深色/跟随系统适配。
- 卡面右键菜单（full）：小卡/展开卡右键弹出 fixed 菜单——展开/收起、编辑标题/正文、状态/纸色/工作区子菜单、复制标题/正文、删除进回收站；防出界、Esc/点外/滚动关闭、键盘可聚焦。

- Agent 侧查缺补漏：新增 `todo_delete`（永久删除、子便签只解绑）；`todo_list` 增加 `includeBody`（读全文与附件 id/路径）与 `offset` 翻页（回显 matched/offset/total）；顶栏入口按钮 tooltip 带待完成数。按需加载入口现为五个工具。

- 独立为 `@wysl/dsh-sticky-wall`（仓库 `wysl/dsh-sticky-wall`），脱离原 fork 网络；fork 自 `xia-sc/dsh-todo`（MIT），署名收敛于 LICENSE 原版权行与 README 出处声明（不在 contributors 列原作者）。
- 模块 id、locale NS、cordis patch 行、发布 workflow 同步改名；版本重置为 0.2.0。
- 数据目录仍为 `%DSH_HOME%\dsh-todo\`（config.json / tasks.json），以兼容既有便签，不迁移不改名。

## 0.1.4

- 关联工作区补缺陷：`todo_create` 省略 `workspaceId` 时按当前会话工作目录自动匹配注册工作区（最长前缀）并关联，结果文本回显工作区名；`todo_list` 附带工作区清单（id=标题）供模型显式指定。
- 正文轻量 Markdown 渲染：行内 code / 加粗 / 斜体 / `[文本](url)` 与裸 URL 可点（新标签打开），``` fenced code block 成等宽块；查看态与小卡均生效，编辑态仍为纯文本。
- 搜索匹配词在标题与正文中高亮（`<mark>`）。
- 窄右栏顶栏响应式（container query）：≤560px 时状态 chips 独立成行横滑、搜索收紧；≤400px 进一步收紧并隐藏底部操作提示。
- 附件行可点击：经主机 `/dsh-todo/api/open` 用系统默认程序打开文件、默认浏览器打开链接（Windows `start` / macOS `open` / Linux `xdg-open`）；文件不存在返回 404 不启动进程。

- 新增 LLM 工具 `todo_create`：模型可以直接新建便签（只有标题必填，其余可选），不再需要绕道手写存储文件。按需加载入口现在加载四个工具：`todo_list` / `todo_create` / `todo_update` / `todo_split`。
- 存储热重载：每次面板 / 工具读写前检查 `tasks.json` 的 mtime+size，外部改动（手改、别的进程写入）自动重载，不再需要重启 DSH；回写不会用内存旧数据盖掉外部改动。
- 修复非法 JSON 的 `tasks.json` 被静默清空的问题：现在与结构错误一样改名留档（`tasks.json.corrupt-<时间戳>.json`）后再从空清单开始；坏掉的 `config.json` 仍回落默认值。
- 视觉/无障碍审查修复：已完成/已撤销改以饱和度+边框淡化（弃用整体 opacity，深色主题文字对比达标）；标题/正文编辑态补键盘焦点指示；展开卡宽度自适应窄右栏、限高后卡内滚动；收起按钮不再压住标题；最小字号 11px、「清除」时间按钮 ≥24px 点击目标；色板选中环改用纸面墨色、未选描边加深；tape 内移防裁切并合并重复规则；日历指示器加深；已撤销状态加删除线；清理死代码。
- 卡片动效：展开/收回按小卡矩形做形变过渡（FLIP，同一张纸长大/缩回）；新建拍入、删除缩淡出；悬停微抬、纸色渐变、状态点脉冲、文本 view↔edit 淡入；全部遵循 `prefers-reduced-motion`。
- 便签交互改为查看/快捷改态：单击展开后标题与正文只读展示、双击才进入文本编辑；纸色/状态/起止时间/工作区/附件即改即存；点空白区域或 Esc 收回小卡面，未提交文本自动落盘。展开卡面可拖动摆放；非编辑态光标为指针（不再显示文本 I-beam / 抓取手）。
- 入口改到右侧栏：移除左侧导航「便签墙」行与主面板占用，改为会话标题栏右上图标按钮 + 右栏「开始」引导列表里的「便签墙」卡片，点开在右侧栏新开便签墙标签（`sidebar.right.pane.tab`），不盖住主对话区。
- 面板设置弹层、README 与双语文案同步更新。

## 0.1.3

- 时间输入放宽：编辑态默认只显示开始时间；结束时间点「+ 添加结束时间」才展开，点「清除」收起，只填开始也能保存。
- 无数据模型变更（`planEndAt` 仍可为空）。

## 0.1.2

- 兼容 DSH **0.2.2-rc.5**：`engines.dsh` 扩展为 `^0.2.2-rc.5 || ^0.2.3-alpha.2`，并在独立 profile 上实机验证面板、路由、设置行与整合交互。
- 无功能变更；0.2.2-rc.5 的 `webServer` 不识别 `auth: 'required'`，该版本下面板 API 没有登录门禁，仅限本机回环使用。

## 0.1.1

- 首个通过 GitHub Actions **OIDC（Trusted Publishing）** 发布、带 npm provenance 的版本。
- README 增加 npm 版本徽章，安装说明改为「从 npm 安装」。
- 无功能变更。

## 0.1.0

首个版本。

- 便签墙面板：便签自由摆放并记住位置，拖动时边缘自动滚动，整理按「状态 → 最近修改」码齐。
- 便签固定 240 × 200：标题、正文（超出在便签内部滚动）、状态小标签、起止时间；六种暖色纸可选，已完成 / 已撤销整张淡化。
- 点击便签原地展开编辑：标题、正文、纸色、状态、开始/结束时间；「更多字段」里维护关联工作区与文档附件。
- 顶栏搜索（标题/正文/时间）、状态筛选与数量、整理、新便签、设置入口；底部状态与 LLM 开关状态。
- LLM 工具按需加载：`todo_load_tools` 调用后才把 `todo_list` / `todo_update` / `todo_split` 注册进当前 agent；默认关闭，关闭时连入口一起撤销。
- 任务数据保存在 `%DSH_HOME%\dsh-todo\tasks.json`，设置保存在同目录 `config.json`；旧数据自动补摆放位置与默认纸色。
- 侧栏「便签墙」入口与设置 → 通用开关沿用宿主槽位。
