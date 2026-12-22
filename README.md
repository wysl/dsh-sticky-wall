# 便签墙 TODO（`@wysl/dsh-sticky-wall`）

[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE) [![npm](https://img.shields.io/npm/v/@wysl/dsh-sticky-wall.svg)](https://www.npmjs.com/package/@wysl/dsh-sticky-wall)

> **出处 / Attribution**：本仓库为独立维护版，fork 自 [xia-sc/dsh-todo](https://github.com/xia-sc/dsh-todo)（MIT）。依 MIT 要求保留原版权声明与许可文本（见 [LICENSE](LICENSE)，含 `Copyright (c) 2026 xia-sc`）；本仓库的修改与新增同样以 MIT 发布（`Copyright (c) 2026 wysl`）。与原仓库已无 fork 网络关系，上游更新不会自动同步。

把 TODO 当成暖色便签贴在 DSH 右侧栏的墙上：自由摆放、原地展开编辑、不遮挡主对话区。**只有标题必填**，工作区、会话、排期、附件、标签、依赖与循环规则均为可选。开启开关后，LLM 可通过同一套数据接口直接建卡和管理墙面，并通过 SSE 实时同步到界面。

## 核心特性

- **多视图与空间导航**：墙视图（零散 / 按标签叠成牌堆）、列表视图、排期视图（`已逾期 · 今日 · 本周 · 之后 · 无排期`）；支持画布缩放（`50%–150%`）、卡片置顶与 SVG 依赖连线（`blockedBy`）。
- **Crontab 周期循环任务**：独立于一次性四态流程，支持标准 5 段 Crontab、执行空间（当前 session / 新建 session）、到点后台自动执行、截止自动结束变灰（`Ⓓ`），以及顶栏实时运行态悬浮提示（可一键跳入执行会话）。
- **交互式 Checklist 与子任务**：正文支持 Markdown 与直接点击勾选的 `- [ ]` 清单；支持面板手动或 LLM 拆解子任务，父卡右上红图钉就地翻看。
- **深度会话联动与实时推送**：新建/粘贴便签默认关联当前工作区与会话；右键「快速执行」一键发送到输入框、当前会话或对应会话；Agent 改墙经 SSE 实时刷新并脉冲高亮。
- **省 Token 的 LLM 工具策略**：默认关闭；开启后直连轻量 `todo_create`（1 步建卡，支持 `"HH:mm"` 当天本机时间简写），其余 17 个管理工具经 `todo_load_tools` 按需加载。
- **多机同步（Server / Client）**：一台 DSH 设为服务端（独立同步端口 + 256-bit Bearer Token），其他机器设为客户端填地址与密钥即可通过 SSE 实时同步全部便签；写操作透传服务端串行落盘零冲突，断网展示本地缓存并自动重连。
- **安全与兜底**：回收站（近 50 条）、真归档、`Ctrl/⌘+Z` 撤销、JSON/Markdown/CSV 备份恢复、外部文件变更自动重载与坏文件留档保护。

## 预览

**零散模式**：便签自由散落在牛皮纸墙上，左缘竖排状态书签、标签 chips、起止时间一目了然；含子任务的卡右上角钉有红图钉（点击或悬停按 `↑/↓` 就地翻看）。

![零散模式：便签自由散落在牛皮纸墙上](docs/preview-wall.png)

**组合模式**：按标签键 / 键值叠成牌堆（左下角枫叶红 `i/n` 计数尾牌），滚轮或 `←/→` 翻牌，整堆可一起拖拽；「进行中」的卡单独铺开不堆叠。

![组合模式：按标签把便签叠成牌堆，可整体拖拽](docs/preview-group.png)

## 安装与入口

### 从 npm 安装（推荐）

```js
plugin_manager({ action: 'install_bundle', target: '@wysl/dsh-sticky-wall' })
```

也可在 **Plugins → 添加插件** 中填入 `@wysl/dsh-sticky-wall`。

### 从本地目录安装（开发）

```js
plugin_manager({ action: 'install_bundle', target: 'E:\\path\\to\\dsh-sticky-wall' })
```

本地目录直接链接，修改 `client.js` / `index.js` 后重载插件即可（修改 `index.js` 需重启 DSH 宿主以刷新 Node ESM 缓存），无需构建步骤。界面语言随 DSH 切换（zh / en，默认中文）。

### 入口位置

| 位置 | 说明 |
| --- | --- |
| 会话标题栏右上图标排 | 便签按钮（`todo-wall`），带待完成蓝点与悬浮提醒/循环运行提示框 |
| 右栏「开始」引导列表 | 「便签墙」卡片，点开在右侧栏切换至便签墙标签 |
| 右侧栏标签 | 便签墙主面板（快捷键 `Ctrl+Shift+T`，被占自动退让） |
| 设置 → 通用 / 墙内 `⋯ → 设置` / 底部 `LLM` 按钮 | 「允许 LLM 读取和改写任务」开关（默认关闭） |
| 底部状态栏右侧 `Host / Server / Client` 按钮 | Host（蓝点）/ Server (N)（绿点）/ Client · M（读写）/ Client · S（只读，水绿点），点击弹出多机同步配置 |

## 使用指南

### 基础操作与快捷键

- **新建与编辑**：双击墙面空白、按 `n` 或右键空白新建/粘贴为便签（空白草稿关闭自动取消）；双击便签原地展开，再双击标题或正文进入文本编辑（标题 `Enter`、正文 `Ctrl/⌘+Enter` 或失焦提交），点空白或 `Esc` 收起。
- **拖拽与状态**：一次性任务固定四种状态——`规划中`、`进行中`、`已完成`、`已撤销`（左缘竖排书签）。按住小卡或展开卡可自由拖动，**拖到顶栏状态 chip 上松手即可直接改态**；支持十一种暖色纸色（米黄为默认，桃色为 LLM 循环卡默认，灰色在最后且循环结束自动切换）。
- **Markdown 与交互式 Checklist**：查看态与小卡支持行内代码、加粗、斜体、链接、代码块与交互式 `- [ ]` / `- [x]` 复选框（直接点击勾选即时持久化）；LLM 建卡时默认将步骤列表规范为 `- [ ]` 清单。
- **多选、归档、回收站与撤销**：墙视图 `Ctrl/⌘+点击` 或列表复选后出现批量条（批量改态/纸色/工作区/标签/归档/删除）；归档独立于状态，由顶栏「归档」chip 切换；删除进回收站（保留近 50 条）可恢复；`Ctrl/⌘+Z` 支持撤销。
- **常用快捷键**：`Ctrl+Shift+T` 开墙、`/` 聚焦搜索、`n` 新建、`Delete` 删除、`r` 整理网格、`Ctrl/⌘+Z` 撤销、`Ctrl/⌘ + 滚轮 / + / - / 0` 画布缩放（输入框内不抢键）。

### 视图、搜索与空间导航

- **顶栏筛选与搜索**：支持 `全部 · 规划中 · 进行中 · 已完成 · 已撤销 · 循环` 状态筛选，以及 **「本工作区」**（打开或切换会话默认选中）、**「本会话」**、**「归档」** 三个开关 chip，各计数随当前范围实时聚焦；点击顶栏左侧放大镜图标或按 `/` 在下方展开整行搜索栏，支持 `status:`、`workspace:current|<值>`、`session:current|<值>`、`label:k=v|k=前缀/|k` 与自由文本（同步匹配会话名），`Enter` 滚动定位首匹配。
- **`⋯` 菜单**：统一收口 **墙视图 / 列表视图 / 排期视图**、**零散排布 / 组合（仅按键）/ 组合（按键值）**、整理（`R`）、回收站、标签设定与设置。
- **排期视图**：按 `已逾期 · 今日 · 本周 · 之后 · 无排期` 分栏，支持行内改态、`设为今日` / `+1d` 延期、直接触发循环执行与就地模态编辑。
- **画布缩放与置顶**：墙视图右下角悬浮缩放条（`50%–150%`，点百分比回 `100%`），缩放下拖拽、双击新建与大墙视口虚拟渲染坐标自动对齐；右键或展开卡右上图钉可**置顶**（层级优先，列表/排期/整理置前）。
- **前置依赖连线（`blockedBy`）**：在「更多字段 → 前置依赖」或右键子菜单增删依赖（前后端自动防环）；墙面绘制 SVG 贝塞尔箭头（未完成为琥珀虚线并显示 `⏳ 待前置 N`，已完成为淡绿实线，悬停高亮链路）；删除被依赖卡自动清理引用。

### 周期循环任务（Crontab）

- **配置方式**：在展开卡排期区下方点 `+ 设置周期 (Crontab)` 输入标准 5 段 Crontab（如 `0 9 * * 1-5`、`*/2 * * * *`、`5-59/4 * * * *`），下方实时显示开始时间、自然语言周期说明与截止时间，回车或收起卡片自动保存。
- **复用开始与结束时间**：循环卡不进入一次性四态流程（隐藏左缘状态书签与四态切换，顶栏独立为「循环」chip，列表独立分组，排期不计入逾期）：
  - **开始（`planStartAt`）** = 下次执行时间；
  - **结束（`planEndAt`）** = 循环截止时间（闭区间，留空表示无限循环）。
- **执行空间与自动结束**：可选 **当前 session**（卡上关联的会话；若原会话在本机不存在，会自动降级新建 session 执行并回写绑定，后续均在该新会话中继续执行不再重复新建）或 **新建 session**（在关联工作区新建独立会话），支持手动点 **「立即执行」** 或开启 **「自动执行」**（右栏收起时也由顶栏后台单例每 30 秒检查触发，经后端 `/tasks/recur-run` 去重）。
  - 视觉角标：手动循环为蓝边 + `↻`，自动执行为正红顶边 + **`Ⓐ`**；
  - 最后一次执行完成后自动写入 `recurrence.ended = true`、停止触发、将纸色切换为**灰色**并将角标改为 **`Ⓓ`**（也可随时右键循环卡点 **「终止执行」** 立刻停止并变灰 `Ⓓ`；延后或清空结束时间即自动恢复）。
- **顶栏运行态悬浮提示**：循环任务从开始派发到目标会话执行完毕期间，顶栏便签按钮下方持续显示 **`● 正在执行循环任务  查看会话`**，点击蓝色「查看会话」链接直接跳入该会话，任务完成后自动隐藏。

### 子任务、标签与附件

- **子任务（`parentId`）**：在展开卡「子任务」栏展开后点 `+` 或输入标题回车新建、从下拉挂载已有主卡、悬停点 `×` 解绑；打开子卡顶部显示 `↳ 父任务` 返回与解绑，右键「子任务」子菜单同样可用。子任务不上墙，点击父卡右上**红图钉**或悬停按 `↑/↓` 就地翻看。状态联动：父改态级联全子，任一子回「规划中」强制父回「规划中」，子完成不自动推父完成（滞后时显示琥珀 `子 x/y` 徽标）。
- **标签 K/V**：展开卡「标签 K/V」展开后点 `+` 新增（≤12 组，失焦保存）；`⋯ → 标签设定` 维护全局预设键与可选值（与 `todo_labels` 工具共用）。
- **文档附件**：在「更多字段 → 文档附件」点「选择本地文件」调起系统原生多选弹窗（优先定位关联工作区），或粘贴路径/URL 回车添加、桌面端直接拖入；支持图片/Markdown/文本预览弹层及系统默认程序打开（拦截可执行脚本）。

### 会话联动、提醒与备份

- **关联会话与快速执行**：面板新建/粘贴便签、新增子任务或 LLM `todo_create` 时默认自动关联当前工作区与会话（小卡不展示会话标签以保持简洁，列表/排期/右键/更多字段可查看跳转）。右键 **「快速执行」** 支持一键**发送到输入框**、**交给当前会话执行**或**交给对应会话执行**。
- **Agent 改墙实时推送**：经同源 SSE（`GET /dsh-todo/api/events`）实时同步 Agent 或外部对数据文件的写入并高亮脉冲变更卡片，不可用时自动退回轮询。
- **启动与到期悬浮提醒**：启动约 2 秒显示待完成数量；「设置 → 提醒」可配提前量与展示时长，仅检测一次性待完成便签（排除循环卡），已到期便签底部时间标为深红。
- **备份与恢复**：「设置 → 备份与恢复」支持导出 JSON / Markdown / CSV，导入自动识别格式并支持合并（只补新 id）或替换整墙（需确认）。

### 多机同步（Server / Client）

- **快捷入口**：点击底部状态栏 `SSE` / `LLM` 右侧的 **`Host` / `Server (N)` / `Client · M`（读写）/ `Client · S`（只读）** 胶囊（指示灯：**Host 蓝色 · Server 绿色 · Client 水绿色 · 异常红色**）即可弹出运行模式配置框，也可在 `⋯ → 设置` 中调整。
- **单机（默认 `standalone`）**：不监听任何额外端口、不发起外连，零开销。
- **服务端（`server`）**：切为「服务端」后独立监听同步端口（默认 `0.0.0.0:17895`，可自定义）并自动生成高强度随机密钥（`dsw_sync_...`，支持一键复制与重置），页面直接列出本机局域网可连地址与已连客户端数量。
- **客户端（`client`）**：填入服务端地址（可只填 IP/域名，如 `192.168.1.10` 或 `http://192.168.1.10`，不填端口默认连 `17895`）与密钥，点「测试连接」验证后保存，即可通过 SSE 毫秒级同步服务端全部便签（含标签预设、回收站与工作区名称表）。跨机存在**同名工作区**时自动识别映射（下拉展示、顶栏「本工作区」筛选与搜索均生效，无同名时显示 `工作区名 (服务端)`）；客户端默认可读写（所有面板与 LLM 写操作透传服务端串行落盘，天然零冲突），也可勾选「仅只读模式」；**本机原有 `tasks.json` 完整保留不覆盖**，远端镜像另存于 `sync-cache.json`（断网可离线看墙并指数退避重连，切回单机/服务端自动恢复原有本机便签），同时支持一键「合并本地便签到服务端」。
- **安全与防重跑**：独立同步端口仅暴露 `/sync/ping`、`/sync/state`、`/sync/events`、`/sync/op`（强制 Bearer Token 恒定时间比对 + IP 失败限流），绝不暴露本机 `/open`、`/file`、`/pick-file`、`/config` 接口；客户端默认不自动触发循环卡（防止多机重复跑），按需可在设置里单独开启（即使勾选了「仅只读」也可通过本机去重独立执行而不改服务端数据）；跨公网建议配合 Tailscale / ZeroTier 或 HTTPS 反代使用。
- **独立自托管同步中心（Docker Compose / K8s + PostgreSQL）**：仓库内 [`sync-server/`](sync-server/README.md) 目录提供了可直接部署的独立同步中心（支持多副本 PostgreSQL `LISTEN/NOTIFY`、按设备独立签发/吊销 RW·RO Token、cert-manager TLS 与 Nginx SSE 禁缓冲配置），部署后所有机器均可统一以 Client 模式连接，无需任何一台 DSH 常开。

## LLM 工具（直连 + 按需加载）

工具默认关闭（`config.json` 中 `llmTools: false`），开启后采用 **「高频直连 + 低频按需」** 的省 Token 策略：

1. **常驻 2 个轻量工具**：直接暴露 **`todo_create`**（1 步新建普通卡/清单卡/循环卡，支持 `"HH:mm"` 当天本机时间简写，免查日期/时区与额外加载轮次）和按需入口 **`todo_load_tools`**。
2. **按需加载其余 17 个工具**：需要查列表、修改、拆解、归档、导出导入等管理操作时，模型调用一次 `todo_load_tools` 即可把其余 17 个工具注册进当前 agent 作用域（同时返回本机当前时间）。
3. **即时生效**：关闭开关立即撤销全部直连与已加载工具，不删数据、无需重启。

| 工具 | 作用 | 主要参数 |
| --- | --- | --- |
| `todo_create` | **直连常驻**：1 步新建普通卡/清单卡/循环卡；省略工作区/会话自动关联当前（`""` 显式不关联）；自动规范 `- [ ]` 清单；循环卡默认桃色并复用 `planEndAt` 为截止时间 | `title`（必填）、`note`、`checklist`、`status`、`color`、`parentId`、`workspaceId`、`sessionId`、`planStartAt`、`planEndAt`（支持 `"HH:mm"` 或 ISO）、`attachments`、`labels`、`pinned`、`blockedBy`、`recurrence` |
| `todo_load_tools` | 按需加载入口：将下方其余 17 个管理工具加载到当前 agent 并返回本机当前时间 | 无 |
| `todo_list` | 查询便签（只读）：默认返回待完成一次性卡 + 活跃循环卡（排除归档与 `[RECURRING_ENDED]`）；支持单卡 `id` 直查与多维筛选 | `id`、`parentId`、`status`、`workspace`、`session`、`query`、`label`、`recurring`、`recurringEnded`、`schedule`、`pinned`、`blocked`、`limit`、`offset`、`includeBody`、`archived` |
| `todo_update` | 修改单张便签（含局部 `appendNote` / `appendChecklist` / `checkItems` / `uncheckItems` 免全文重写，及 `clear` 清空可选字段） | `id`（必填）、`title`、`note`、`appendNote`、`appendChecklist`、`checkItems`、`uncheckItems`、`status`、`color`、`workspaceId`、`sessionId`、`parentId`、`planStartAt`、`planEndAt`、`clear`、`addAttachments`、`removeAttachments`、`labels`、`pinned`、`blockedBy`、`recurrence` |
| `todo_split` | 拆解为 1–12 张子便签（默认继承父状态、工作区与会话） | `id`（必填）、`subtasks`、`note`、`status`、`markParentActive`、`inheritWorkspace` |
| `todo_delete` | 删除便签进回收站（子便签只解绑不连带删除） | `id`（必填） |
| `todo_restore` | 从回收站恢复便签 | `id`（必填） |
| `todo_bulk_update` | 批量修改 ≤50 张便签（状态、纸色、置顶、工作区、会话、排期、标签） | `ids`（必填）、`status`、`color`、`pinned`、`workspaceId`、`sessionId`、`planStartAt`、`planEndAt`、`labels` |
| `todo_arrange` | 将活跃墙主便签按置顶→状态/循环→最近修改码成网格 | `columns`（1–12，默认 4） |
| `todo_archive` / `todo_unarchive` | 归档 / 取消归档（≤50 张，独立于状态） | `ids`（必填） |
| `todo_trash` / `todo_empty_trash` | 查看回收站 / 清空回收站（清空需 `confirm: true`） | `confirm` |
| `todo_export` / `todo_import` | 导出 `json`/`md`/`csv` / 导入（`merge` 或 `replace` + `confirm: true`，保留 `labelDefs`） | `format` / `mode`、`tasks`、`content`、`labelDefs`、`confirm` |
| `todo_stats` | 概览计数（各状态、活跃与已结束循环、归档、逾期、临期、回收站） | 无 |
| `todo_duplicate` | 复制便签（连同附件/排期/工作区，偏移落位） | `id`（必填） |
| `todo_postpone` | 预计结束时间后推 N 天 | `id`（必填）、`days`（1–365，默认 1） |
| `todo_labels` | 查看或维护全局标签预设表（`defs`）与在用计数（`inUse`） | `set`、`removeKeys` |

## 数据存储与兼容性

### 本地数据文件

| 文件 | 内容 |
| --- | --- |
| `%DSH_HOME%\dsh-todo\tasks.json` | 便签数据（原子写入；损坏时改名 `*.corrupt-<时间戳>.json` 留档） |
| `%DSH_HOME%\dsh-todo\trash.json` | 回收站（保留最近 50 条） |
| `%DSH_HOME%\dsh-todo\config.json` | `{ "llmTools": false, "remind": {...}, "labelDefs": {...}, "sync": {...} }` |
| `%DSH_HOME%\dsh-todo\sync-cache.json` | 多机同步客户端本地只读镜像缓存（不覆盖本机 `tasks.json`） |

文件被外部修改时会自动按 `mtime + size` 重载，回写不覆盖外部改动；卸载插件不会删除数据目录。

### DSH 兼容性

| DSH 版本 | 状态 | 说明 |
| --- | --- | --- |
| 0.3.0 系列（含预发布） | ✅ 已验证 | 全功能可用（含右栏面板、会话桥接、SSE 实时同步与 `auth: 'required'`） |
| 0.2.3-alpha.2 | ✅ 已验证 | 面板、设置行与 LLM 工具可用 |
| 0.2.2-rc.5 | ✅ 功能可用 | `webServer` 无登录门禁，仅建议本机回环使用 |
| 0.2.2-rc.1 ~ rc.4 | ⚠️ 降级支持 | 缺失右栏/快捷键/工作区服务时自动降级 |
| < 0.2.2-rc.1 | 拒绝安装 | 低于 `engines.dsh` 下限 |

### 限制

- 面板 API 前缀为 `/dsh-todo/api`，写接口强制 `Content-Type: application/json`，`/open` 与 `/file` 仅限已登记附件且禁止启动可执行脚本；无 `webServer` 的纯 CLI 宿主仍可使用 LLM 工具。
- 便签纸采用固定暖色板以在浅/深色主题下保持纸面观感，界面壳层跟随宿主主题 token。
- 附件仅存路径/链接引用，不复制原文件；触屏上正文触摸滚动会被拖动手势优先占用。

## 许可证

MIT，见 [LICENSE](LICENSE)。

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
