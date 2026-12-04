# DSH 平台扩展点事实清单（交付物审阅/批注插件可行性）

> 目的：为"在交付物（markdown/pdf/docx/pptx/web 页面）上批注、把结构化意见送回主对话"这一设计提供**事实依据**。不含设计文档。
>
> 环境与证据口径
> - 安装：DeepSeek Harness Desktop（macOS），`DSH_PROFILE=desktop`，版本以安装包 `@deepseek-ai/dsh` 的 `package.json` 为准（本机为 Desktop 打包 ASAR）。
> - 下文所有路径用 `<PKG>` 代表安装内 npm 根：
>   `<PKG>` = `/Applications/DeepSeek Harness.app/Contents/Resources/app.asar/dsh/node_modules/@deepseek-ai`
>   例：`<PKG>/dsh-tool-present/src/index.ts` = `/Applications/DeepSeek Harness.app/Contents/Resources/app.asar/dsh/node_modules/@deepseek-ai/dsh-tool-present/src/index.ts`
> - 文档根 `<DOCS>` = `<PKG>/dsh/docs`。
> - 标记：**[已确认]** = 直接读到源码/安装内文档/已挂载配置；**[未验证]** = 推断、或需要运行态/浏览器验证才能定论。
> - 本会话**没有** `cordis_inspect_*` 工具，所以所有"运行态注册情况"只能靠读源码 + 读 profile 组合配置得出；凡是"页面上看起来如何"的结论都标注为未验证。

## 0. 结论速览

| # | 问题 | 结论（一句话） | 置信 |
|---|---|---|---|
| 1 | present + 交付物 UI | `present` 只是"声明文件路径"的 Host 工具；卡片在 **turn tail** 渲染，卡片上有可插件注入的按钮位 `deliverables.file.actions`（但 owner props 只给鉴权 URL，不给文件路径）；想开"自定义页面"要靠注册自己的 `dsh-resource://` tab 类型 + `ctx.sidebarRight.openResource` | 已确认 |
| 2 | 文档预览侧边栏 | 自带 React 渲染器：md/代码/文本分页、图片、PDF（pdf.js）、HTML（iframe）、Office→Host 转 PDF、表格（FortuneSheet）；插件可注册**新扩展名渲染器** `ctx.documentPreviews.register()`，并可往 header 加按钮 | 已确认 |
| 3 | 内置浏览器侧边栏 | Web=iframe（sandbox），Desktop=Electron `<webview>`；可开任何 HTTP(S)（含 loopback dev server），但**插件不能注入 overlay、也没有公开 API 读当前 URL**（只有 kind/contentId 元数据） | 已确认（注入/读取为"不可行"结论） |
| 4 | Client slot 扩展点 | 116 个 slot，全屏/浮层用 `shell.overlay`（root list）、整页用 `main`（root keyed）；`ctx.slots.inject(key, () => ctx.slots.register(opts, Comp))`；session scope 组件直接拿 `sessionId/useSession/useProjection/useConversation/useInput/inputActions` | 已确认 |
| 5 | 把用户消息送回会话 | 四条可选链路：①`session.prompt(content, 'queue'\|'steer')` 立即 followup（唤醒 agent）；②`inputActions.insertQuote/insertText/setDraft` 只写 composer（不唤醒）；③`remote.commands.execute(sessionId, '/cmd args', attachments)`；④Host 侧 Remote `act` + 投影把"决定"在下一请求以非唤醒 notice 注入（action-cards 模式） | 已确认 |
| 6 | Host 插件 | `ctx.tools.register(defineTool(...))`、`export class X extends Service`、`defineDomain`+`ctx.storageDomain`、`ctx.sessionProjections.register({...,wire:{view}})`；Host↔Client 自定义 RPC 最实用是 `ctx.connection.fetch.register()` + 同源 `fetch('/api/...')`，其次 session 命令，Typert 需代码生成 | 已确认 |
| 7 | Client 打包约束 | `dsh.client:{platform:'web',inject,immediately,external}`；`client.js` 必须是 `window.__ModuleLoader__.load({id, factory(require){...}})` 的 lazy-CJS 工厂；React 等从冻结模块表 `require('react')`；第三方库**可以**打进来（官方 pdf.js 6.8MB chunk 为证），但必须自包含、离线、无 CDN | 已确认（模块表完整清单未验证） |
| 8 | auto-review | 是"每个工具调用执行前让 LLM 做权限/风险复核"，与"审阅交付物内容"无关，不能复用 | 已确认 |
| 9 | office-kit / tool-office | Host 本地把 docx/pptx/xlsx/doc/ppt/xls 转 PDF、把页/片/表区域渲成 PNG；依赖独立包 `@deepseek-ai/libreoffice-kit@0.2.3`（本机已装 darwin-arm64 原生引擎），**不用系统 LibreOffice、不联网下载** | 已确认 |
| 10 | 现有批注/引用机制 | `message-quotes`=往 composer 插 quote（Markdown 引用块）；`action-cards`=最像"结构化意见回送"的参考（kind 注册 + 卡上动作 + 记录决定 + 下轮 notice）；`user-questions`=阻塞式问答，回答即恢复同一工具调用 | 已确认 |

---

## 1. present 工具 + 交付物 UI

### 1.1 `dsh-tool-present`（Host 工具）**[已确认]**

证据：`<PKG>/dsh-tool-present/src/index.ts`、`src/types.ts`、`README.md`、`<PKG>/dsh-web-app/presets/standard.patch.yml:128-131`

- 工具名 `present`，agent-scoped 注册：`ctx.tools.register(defineTool({...}))`（`src/index.ts:38`）。
- Config：`maxFiles`（默认 **8**，挂载时校验正整数）。
- 参数 schema（`src/index.ts:45-58`）：
  ```ts
  files: Array<{ path: string; description?: string }> // required, 1..maxFiles
  ```
- 输出 schema（`src/index.ts:59-77`）：`{ turn: integer, files: [{path, description?}] }`，渲染为每行 `Presented <path>`。
- 生命周期：只有成功且最终的 `tools/result` 才 `session.append('deliverables/presented', { turn, callId, files })`（`src/index.ts:101-109`）。
- 数据契约（`src/types.ts:5-17`）：
  ```ts
  interface PresentedFile { path: string; description?: string }
  declare module '@deepseek-ai/dsh-session/types' {
    interface SessionEventMap {
      'deliverables/presented': { turn: number; callId: ToolCallId; files: PresentedFile[] }
    }
  }
  ```
- 路径经过 `ctx.fs.lstat/resolve/stat` 校验，落库为 `ctx.fs.processPath(target)` 的**绝对路径**；不看内容、不拷贝字节。
- 入参校验失败：`ToolArgsError('INVALID_ARGS')`、`ToolContextUnavailableError('TOOL_CONTEXT_UNAVAILABLE')`、`FsError`(`FS_NOT_FOUND`/`FS_NOT_REGULAR_FILE`/`FS_PERMISSION_DENIED`)。
- 挂载位置：`dsh-web-app/presets/standard.patch.yml`（即 `standard`/`ptc`/`cordis` preset 有；`minimal` 无）。本机 desktop profile 使用 `dsh-base + dsh-web-app + dsh-experimental-voice-input-bundle`（`$DSH_PROFILE_DIR/package.json`），所以 `present` **可用** **[已确认，配置层]**。

### 1.2 `dsh-client-ui-deliverables`（Client 交付物 UI）**[已确认]**

证据：`<PKG>/dsh-client-ui-deliverables/src/client/index.ts`、`src/client/Deliverables.tsx`、`src/client/turn-deliverables.ts`、`src/client/ReviewTab.tsx`、`src/present-open.ts`、`README.md`

它同时注册了 6 个面：

1. **回合尾部卡片**：`ctx.slots.inject('conversation.chat.turnTail', () => ctx.slots.register({ name:'conversation.chat.turnTail', id:'@deepseek-ai/dsh-client-ui-deliverables', locale:NS, children:{ 'deliverables.file.actions': {kind:'list', scope:'session'} }, inject: ... }, DeliverablesTail))`（`index.ts:64-84`）。
   - 渲染位置：**一个回合结束后的 turn tail**（收尾 assistant 消息 body 与 action footer 之间，"`a finished turn ends with the changed-files card`"）。
   - 形态：`present` 声明 → 交付文件卡片（basename + description/文类 + 打开控件）；1 个撑满一行，多个两列栅格、超过 4 个折叠；点击卡片 → 在右侧边栏预览该文件；卡片右侧"原生打开"控件（Desktop 才有，来自 `ui-open-in-app`）。`present` 工具的**工具调用行**另注册在 `tool.call.toolview` key=`'present'` → `PresentRow`（`index.ts:85-87`）。
   - 数据来源：Client 侧 `ConversationNodeDefinition` 折叠 `deliverables/presented` 事件（`turn-deliverables.ts:173-235`，`kind:'deliverables'`，写入 `ConversationTurnDataMap.deliverables`）。
2. **变更文件卡 + 评审 tab**（`README.md:41-53`）：turn 末尾的 changed-files 卡；点行 → 打开右侧边栏 `changes-review` tab（`dsh-resource://changes-review/session/<sessionId>/<seq>/<turn>`），左右对照 diff。
3. **tab 类型注册**（`review-definition.ts:38-49`）：
   ```ts
   ctx.sidebarRightTabs.register({
     id: '@deepseek-ai/dsh-client-ui-deliverables',
     kind: 'changes-review',
     patterns: ['dsh-resource://changes-review/**'],
     priority: 'builtin',
     canOpen: address => parseChangesReviewAddress(address) !== undefined,
     title: address => ...,
   })
   ```
   body：`ctx.slots.register({ name:'sidebar.right.pane.tab', key: CHANGES_REVIEW_ID, store: createReviewStore(), children:{ 'deliverables.review.file.actions': {kind:'list',scope:'session'} }, inject: ... }, ReviewTab)`（`index.ts:90-103`）。
4. **Node 半 HTTP 路由**（`src/index.ts` + `src/present-open.ts:20-54`）：`ctx.connection.fetch.register({ path, methods, requestBody:'buffered', fetch })`，路径常量 `/api/changes.summary`、`/api/changes.diff`、`/api/changes.open`，以及 presented 的 open/host 路由；Client 用**同源 `fetch(url)`** 读取（`src/client/changes-summary.ts` 的 `loadUrl`、`src/client/FileRouteAction.tsx:10-19`）。
5. **收尾正文里 inline-code 文件提及**：`ctx.provide('chatFileMentions', mentions)`（`index.ts:106-117`）。
6. 打开 Sidebar 的统一入口：`ctx.sidebarRight.openResource(changesReviewAddress(coordinates), { params: { index } })`（`index.ts:79-81`）。

### 1.3 能否在交付物卡片上"加按钮"、能否"打开自定义页面" **[已确认（部分 props 未逐字核对）]**

- 卡片内**可加按钮**：`deliverables.file.actions` 是一个 **list seat**（`replaceRisk: none`，现有占用者 `client-ui-open-in-app FileRouteAction id 'open-in-app'`）。
  owner 渲染时传入的 props（`Deliverables.tsx:114-120`，逐字）：
  ```ts
  renderSlot('deliverables.file.actions', {
    actionUrl: string,        // 该交付文件的鉴权 URL（presentedFileUrl(sessionId, seq, index)）
    available: boolean,       // Host desktop 是否可用
    pending: boolean,
    onAction: (action: 'open'|'reveal', application?: string) => void,
  })
  ```
  参考占用者签名：`<PKG>/dsh-client-ui-open-in-app/src/client/FileRouteAction.tsx:27-37`。
  **限制**：这个 seat **不传文件路径**，只传鉴权 URL → 按钮里拿不到"这是哪个文件"（除非自己按 actionUrl 反查，未验证可行性）。
- 评审 tab 内也有 `deliverables.review.file.actions`（`index.ts:93` 声明；README 说同样由 `ui-open-in-app` 占用）。owner props 未逐字核对 **[未验证]**。
- **打开自定义页面**：可以，但走的是"注册自己的 tab 类型"（见第 2.3 节）：
  `ctx.sidebarRightTabs.register({ id, kind, patterns /* dsh-resource://<your-type>/** */, priority:'extension', canOpen, title, multiple? })`
  \+ `ctx.slots.register({ name:'sidebar.right.pane.tab', key:<your id> }, YourBody)`
  \+ 任意位置 `ctx.sidebarRight.openResource('dsh-resource://<your-type>/...')`。
  官方"两段式注册"的活样例就是 `ui-sidebar-documentpreview`（`<PKG>/dsh-client-ui-sidebar-right/README.md:82-91`）。
- 也可以整页/浮层：`main`（root keyed，整页替换 main 列）与 `shell.overlay`（root list，帧级浮层），见第 4 节。

### 1.4 `dsh-deliverable-file-references` **[已确认]**

证据：`<PKG>/dsh-deliverable-file-references/src/index.ts`、`README.md`
- 它**没有 UI**：是"模型侧交付物/文件链接指引"（prompt/guidance）插件，Web 与 SDK bundle 分别挂载；`dsh-tool-present/README.md:28` 明确"Shared output and file-link guidance comes from dsh-deliverable-file-references, mounted separately by Web and SDK bundles"。
- 与本设计的关系：只影响模型"该用 `present` / 该在消息里链接文件"的话术，不影响 UI 扩展点。

---

## 2. 文档预览侧边栏 `dsh-client-ui-sidebar-documentpreview`

### 2.1 支持的格式与渲染方式 **[已确认]**

证据：`<PKG>/dsh-client-ui-sidebar-documentpreview/README.md`（尤其 `:33-70`、`:96-123`）、`src/client/index.ts`、`src/client/document/registry.ts`

- 作为**右侧边栏 tab 类型**注册：`id='@deepseek-ai/dsh-client-ui-sidebar-documentpreview'`、`kind='text'`、`priority='fallback'`、pattern=整地址 file-resource、`canOpen` 只接受 Session 地址（裸 `absolute` 拒绝）→ 见 `README.md:33`。占用的 body seat：`sidebar.right.pane.tab`（key=该 id）、标题 seat `sidebar.right.pane.tab.title`（前置 FileTypeIcon）。
- 各格式实现（全部**自带 React 渲染器**，不是通用 office 转换 iframe）：

| 格式 | 渲染 | 读取方式 |
|---|---|---|
| Markdown / 代码 / 纯文本 | 自研分页文本渲染（含 shiki 风格代码、frontmatter 块） | `remote.workspaceFiles.read(sessionId, path, {offset}, signal)` 分页 |
| 图片 PNG/JPEG/GIF/WebP/BMP/ICO/SVG | Blob URL + `<img>`（SVG 不进 DOM、不进 iframe） | `remote.workspaceFiles.readBytes(...)` |
| PDF | **pdf.js**，在包内 lazy chunk `lib/client.pdf.js`（≈6.8MB），canvas + TextLayer | 完整 bytes |
| HTML | **iframe**：Coding Tools 关闭时用 DOMPurify 静态文档 + 无权限 sandbox/CSP；开启时 `sandbox="allow-scripts"`（无 allow-same-origin）+ Blob | 完整 bytes + 直接引用的相对 `.js/.css` |
| Word/PowerPoint（`.doc/.docx/.ppt/.pptx`） | **Host 转 PDF**（office-kit），前端复用 PDF.js body；`loading:'renderer'` 模式 | `remote.officeKit.render(...)` |
| Excel（`.xlsx/.xls/.csv/.tsv`） | 浏览器内 FortuneSheet + ExcelJS + SheetJS CE + PapaParse（lazy chunk `lib/client.excel.js` ≈5.6MB） | 完整 bytes（Worker 解析） |
| 其他/未知 | 纯文本兜底；已知二进制容器后缀 + 无 renderer → "不可预览" | — |

- 关键结论：**md/pdf 的预览不是 iframe**（HTML 才是 iframe）；因此"在预览内容上叠批注层"在 md/pdf 上是同一 React 树内的覆盖层（可行），在 HTML 上是跨 iframe（受 sandbox 限制，见 3.3）。

### 2.2 插件如何注册"自己的文档渲染器" **[已确认]**

- 客户端服务：`ctx.documentPreviews`（`DocumentPreviewRegistry`，由本包 `ctx.reflect.provide('documentPreviews', previews)` 提供；`src/client/index.ts:92`）。
- 注册 API（`src/client/document/registry.ts:9-33, 99-118`）：
  ```ts
  ctx.documentPreviews.register({
    id: string,                        // 唯一，且同时是 sidebar.right.tab.document 的 key
    extensions: string[],              // 不带点；支持复合后缀 tar.gz
    binaryExtensions?: string[],       // 必须包含在 extensions 内，否则 register 抛错
    priority?: 'builtin' | 'extension',// extension 高于 builtin；默认 extension
    title: () => string,
    loading: 'text-pages' | 'bytes-complete' | 'renderer',
    wrap?: boolean,
    sourceLines?: boolean,
  })
  ```
- body 注册到 **keyed slot `sidebar.right.tab.document`**，key = 定义 id（`README.md:37`；slot 目录 `keyDomain: 'open: any string ...'`，existing occupants = Code/Markdown/HTML/Image/PDF/Office/Excel/Text 8 个）。
- body 的 owner props（`DocumentBodyOwner`，slot 目录 ownerProps 逐字）= `{ resourceAddress, content, wrap, scrollportRef, addResource, setResources }`；另加框架标准 props（含 `useTabInfo`/`useResource`）。slot 级注入：`{ hooks: { tabInfo } }`。
- 其它可注入的 seat（`slot-catalog` + `README.md:34`）：
  - `sidebar.right.tab.document.actions`（list，session）：header 里预览控件之后的按钮位，owner props 传 **`absolutePath`**（README 原文；slot-catalog 的 ownerProps 为空 → 以 README 为准，**[未验证逐字类型]**）；占用者 `ui-open-in-app`。
  - `sidebar.right.tab.document.unpreviewable`（list）：不可预览空态。
  - `sidebar.right.tab.document.action`（keyed）：渲染器工具栏控件位。
  - `sidebar.right.tab.document.office.pdf`（keyed）：Office body 内嵌 PDF 的 seat。
- 导航 API：`ctx.sidebarRight.openResource(fileAddress, { params: { line } })`（1-based 行导航，`README.md:128`）。

### 2.3 右侧边栏框架 `dsh-client-ui-sidebar-right` 的扩展点 **[已确认]**

证据：`<PKG>/dsh-client-ui-sidebar-right/README.md`（`:80-129`）

- 两个服务 + 两个阶段：
  1. **类型**：`ctx.sidebarRightTabs.register({ id, kind, patterns?, priority?, canOpen?, title, guide?, keepMounted?, multiple? })`，返回 disposer；`id` 全局唯一（一个 kind 最多 1 个 builtin + 1 个 extension）。
     - `patterns`：`dsh-resource://` 地址 glob；含 `:` 匹配整地址，无 `:` 匹配路径任意深度。
     - `priority` 波段：`extension`（外部插件最高，默认）> `builtin` > `fallback`；同波段再比 pattern 长度、注册顺序。
     - `kind` 也可用 `openTab(kind)` 直接开（guide/files 这类"页面型"）。
  2. **body**：`ctx.slots.register({ name:'sidebar.right.pane.tab', key: definition.id }, Body)`；`useTabInfo()` 提供 `{ sidebar, panel:{id,isFloating}, tab:{ id, record, visible, navigation, signal, actions } }`。
- 其它 seat：`sidebar.right.pane.tab.title`（keyed，标题）、`sidebar.right.tab.guide`（chain，替换 guide body）、`sidebar.right.tab.guide.entry`（keyed，guide 卡）、`sidebar.right.tab.guide.actions`（list，root，"More tools" 菜单行）、`sidebar.right.tab.menu.item`（list，tab 右键菜单项）。
- 导航控制器 `ctx.sidebarRight`：
  - `openResource(address, { params?, kind?, paneId?, replaceTab?, preferNewPane?, revealIfOpened?, destination?: 'sidebar'|'float' })`
  - `openTab(kind, options?)`
  - `close(tabId)` / `hide(tabId)` / `active()` / `isExpanded()` / `toggleExpanded()` / `toggleFullscreen(target)` / `focus` / `split` / `float` / `dock`
  - `openTabs`（可观测的 OpenTab 元数据）、`mounted`（当前屏上 session）
  - 两种呈现：`push`（默认，占列宽）与 `fullscreen`（覆盖视口）；布局持久化在 `localStorage` key `dsh.sidebar-right.v1.<sessionId>`。
- 重要：**没有"插件自定义 tab 化 panel"以外的面板 seat**（README 明确："No seat exists for pane-level actions or for collapsed-state controls yet"）。所以"右侧栏里加一个新 tab/panel" = 注册 tab 类型，这是唯一正路 **[已确认]**。

---

## 3. 内置浏览器侧边栏 `dsh-client-ui-sidebar-browser`

### 3.1 实现方式 **[已确认]**

证据：`<PKG>/dsh-client-ui-sidebar-browser/README.md`（`:56-75`）、`src/client/index.ts`、`src/client/definition.tsx`、`src/types.ts`

- Web：**iframe**，默认 `sandbox="allow-scripts allow-forms allow-same-origin allow-popups allow-popups-to-escape-sandbox"`；可对"当前 tab 一次性"关 sandbox（不持久化）。
- Desktop：**Electron `<webview>`**（`ElectronWebViewImpl`，`keepMounted`），主进程做 guest lease/导航/权限策略；preload 只暴露 scoped bridge（`globalThis.dshDesktop.browser`）。
- 不是 BrowserView / 不是自建窗口；Desktop 按"规范化 workspace CWD"共享进程内存储分区。
- 协议：只接受 HTTP/HTTPS（含 loopback）；拒绝 `file:`、script/data/blob、内嵌凭据、DSH 应用自身 origin。

### 3.2 能否打开本地 dev server 页面 **[已确认]**

- 可以：loopback 同策略；程序化打开方式（`README.md:43`）：
  ```ts
  ctx.sidebarRight.openTab('browser', { params: { url } })   // browser tab 类型: kind='browser'
  ```
  类型声明（`src/client/index.ts:36-41`）：`SidebarRightTabParamsMap.browser = { readonly url?: string }`；`definition.tsx`：`kind:'browser'`, `multiple:true`, `priority:'builtin'`, 带 guide entry（快捷键命令 `browser.new`）。
- Web profile 默认关闭，Desktop 默认启用（`README.md:28`）。

### 3.3 插件能否注入批注 overlay / 读取当前 URL **[已确认：两者均不可行（公开 API 层面）]**

- **注入 overlay：不可行。**
  - Web：跨源 iframe，即使同源也不向被访问页暴露宿主能力；iframe 的 sandbox/CSP 属于被访问页。
  - Desktop：`DesktopBrowserBridge`（`src/types.ts`）只有 `acquire(workspace)` / `release(lease)` / `onOpenRequested(lease, listener)` —— 是"申请 guest 预约、销毁、接收新窗口请求"，**没有任何 `executeJavaScript`/IPC/DOM 通道**；README 明确 "The package never injects Electron or Node access into visited content"。
  - 另外插件实践规范禁止"读另一个插件的 DOM"（`<PKG>/dsh-agent-preset/skills/dsh-doc/references/practices.md:35`），就算能拿到 DOM 也违规。
- **读取当前 URL：无公开 API。**
  - 可观测的 tab 清单 `ctx.sidebarRight.openTabs` 记录类型是（`src/client/tab-inventory.ts:8-14`）：
    ```ts
    interface SidebarRightOpenTab { sessionId; tabId; kind: string; contentId: string }
    ```
    **不含 URL / params / title**。
  - 浏览器的 store/controller 是包私有（`createBrowserStore` 未导出为服务；包只 `inject` 了 `slots/locale/sidebarRight/sidebarRightTabs`）。
  - 已知可获得的是"打开时你自己传的 url"、"持久化布局里保存的 title/url 检查点"（README `:108`）以及 Desktop 上"用户点击链接会 `onOpenRequested(url)` 通知"——但那是宿主 shell 的行为。
  - **[未验证]** `contentId` 对 browser tab 是否编码了 URL（`multiple:true` 页面型 tab 的 contentId 由 sidebar-right 私有组装，`contract/seed.ts`，未逐字读）。
- 结论：若要"在 web 页面上批注"，需要 DSH 宿主改动（例如给 browser 类型加 overlay API），**当前平台不支持插件级实现**。

---

## 4. Client 插件 UI 扩展点清单

### 4.1 总览：116 个 slot **[已确认]**

证据：`<PKG>/dsh-cordis-client-runner/src/client/slot-catalog.ts`（生成物，329KB，"every SlotMap key a browser half can register into"；我把它导出后按 key 解析，共 **116** 个 slot）。权威说明：`<DOCS>/subsystems/slots.md`。

按"能不能承载全屏/大面板/独立页面"挑重点：

| slot | kind | scope | 说明 / 谁声明 | 承载 |
|---|---|---|---|---|
| `shell.overlay` | list | root | frame 级浮层，在所有列之上、滚动容器之外（`client-ui-layout` 声明） | **弹窗/浮层/全屏遮罩**（现有占用者：context menu、toast、shortcut reference、onboarding 等 15+） |
| `main` | keyed | root | main 列按 key 分派（`shadows-shipped-ui`） | **整页替换**（`ui-plugin-manager`、`ui-schedule` 都往 `main` 注册整页） |
| `rightbar` / `rightbar.session` | single/keyed | root/session | 右侧栏宿主（`rightbar.session` 按 session 渲染） | 侧栏容器级 |
| `sidebar.right.pane.tab` / `.title` | keyed | session | 侧栏每个 tab 的 body/标题 | **自定义侧栏页面** |
| `sidebar.right.tab.document` | keyed | session | 文档预览的渲染 body | 新文档渲染器 |
| `sidebar.right.tab.document.actions` / `.unpreviewable` / `.action` / `.office.pdf` | list/keyed | session | 预览 header 按钮、不可预览空态、工具栏控件、Office 内嵌 PDF | 文档预览上的按钮 |
| `deliverables.file.actions` | list | session | turn tail 交付卡片按钮位 | 交付物卡片按钮 |
| `deliverables.review.file.actions` | list | session | changes-review tab 按钮位 | 评审页按钮 |
| `conversation.chat.turnTail` | list | session | 回合尾部特性条（before action row） | **回合级卡片（含自建审阅卡）** |
| `conversation.chat.node` | keyed | session | 对话流节点分派（按 kind） | 自建"对话行" |
| `conversation.chat.assistant-actions` | list | session | assistant 消息操作区 | 消息级按钮 |
| `conversation.chat.text-interaction` | keyed | session | 选中文本后的浮动操作（message-quotes 的 quote 就在这里） | **划词批注入口** |
| `conversation.chat.user.before` / `.user.content` / `conversation.user.text.node` | chain/factory/keyed | session | 用户消息渲染扩展 | 消息渲染定制 |
| `conversation.composer.dock` / `conversation.input.overlay` / `.left` / `.right` / `.activity` | list/single | session | composer 周边（dock 在输入条上方） | **composer 上方审阅条** |
| `conversation.session.header.actions` / `.utilities` / `.corner` / `.views.actions` | list/single/root | session | 会话 header 按钮区 | header 按钮 |
| `sidebar.panellist` / `sidebar.panellist.actions` / `sidebar.footer.action` | list/root | root | 左侧栏面板行 / More 菜单 / 底部动作 | 左侧栏入口 |
| `tool.call.toolview` | keyed | session | 工具调用行的渲染（key=tool name） | 自定义工具结果 UI |
| `plugins.*` | 多种 | root | 插件管理页 | 插件管理页扩展 |
| `settings.section` / `settings.general.item` 等 | list/root | root | 设置页 | 设置项 |

> 完整 116 项清单见 `<PKG>/dsh-cordis-client-runner/src/client/slot-catalog.ts`（`CLIENT_SLOT_API`），或运行时 `cordis_inspect what:"client"`（本会话无此工具）。

### 4.2 注册方式与组件输入 **[已确认]**

证据：`<PKG>/dsh-agent-preset/skills/dsh-doc/templates/decoration/client.js`、`<DOCS>/subsystems/slots.md:19-132`、ui-plugin.md

```js
ctx.slots.inject('<slot key>', () => ctx.slots.register({
  name: '<slot key>',
  id?: string,            // list 必填；keyed 用 key
  key?: string,           // keyed 必填
  order?: number,         // list 排序
  locale?: string,        // 声明后组件拿到 t()
  store?: ...,            // 声明后组件拿到 useStore/actions
  children?: { '<child seat>': { kind: 'list'|'single'|..., scope: 'session'|'root' } },
  inject?: (sessionId?) => ({ hooks: {...}, ...callbacks }),  // 本 entry 私有数据/回调
}, Component))
```
- 组件输入：owner props（`PropsRuntime<K>`）+ 标准 scope props + 子 slot 渲染器 + `useStore` + `inject` 面 + `t`。
- 框架标准 props（`slots.md:103-120`）：
  - 所有 scope：`useSessions`、`useSessionStatus`、`useSessionRetainInfo`、`useSessionAccess`、`useWorkspaces`、`useWorkspaceAccess`、`useRemoteAccess`、`usePanelInfo`
  - `session` scope 追加：`sessionId`、`useSession`、`useProjection`、`useAccess`、`useConversation`、`useInput`、`inputActions`、`useChat`、`useTrajectory`
- 生命周期：`inject` 的回调在"声明者挂载期间"持有注册，声明折叠/owner 卸载即释放（`slots.md:27`）。
- 注意（第三方插件）：不要 `require('@deepseek-ai/dsh-client-ui-primitives')` 等 Harness Client 包当运行时模块，自己写控件 + 用主题 token（`--dsw-alias-*`）（`practices.md:35`）。

### 4.3 拿"当前 session / 当前 workspace 文件" **[已确认]**

- **当前 session**：session scope 的 slot 组件直接拿 `sessionId` prop（最稳）；或用 `ctx.sessions`（client 服务，见 5.2）。
- **当前 workspace / 文件**：
  - `useWorkspaces`（快照 selector）/ `useWorkspaceAccess(workspaceId, action)` 标准 props。
  - 文件读：`ctx.remote.workspaceFiles.read(sessionId, path, { offset }, signal)`、`.readBytes(...)`、`.stat(...)`（`documentpreview` README `:58-60`；`api-workspace-files` 提供）。
  - 文件打开（右侧栏预览）：`ctx.sidebarRight.openResource(fileAddressFor(sessionId, cwd, path), { params?: { line } })`；`fileAddressFor` 来自 `@deepseek-ai/dsh-util-workspace-path`（`src/index.ts:92`，签名 `(sessionId, cwd, path) => 'dsh-resource://file/...'`），官方用法见 `<PKG>/dsh-client-ui-chat/src/client/apply.ts:277-279`。
  - 文件上传（附件）：`ctx.remote.fileUploads.*` + composer 的 `addAttachments`；`ui-attachment` 负责 UI 渲染（见 5.4）。

---

## 5. 【最关键】从 Client UI 把一条用户消息送回当前会话

### 5.1 结论：四条链路，语义不同

| 链路 | 调用 | 是否立刻跑一轮 | 能否带结构化数据 | 证据 |
|---|---|---|---|---|
| A. 直接发 prompt | `session.prompt(content, 'queue'\|'steer')` → `remote.session.prompt(...)` | **是**（Host 侧 `agent.followup()` / `agent.steer()`） | content 只有 text/image/file 三种 part；结构化只能塞进 text（Markdown/JSON 字符串） | 已确认 |
| B. 只写 composer（不唤醒） | `inputActions.insertQuote(text, summary?)` / `insertText(text, span)` / `setDraft(text)` / `addAttachments(ids)` / `submit()` | 否（等用户点发送） | 同上（quote 是 Markdown 引用块） | 已确认 |
| C. 跑一条 slash 命令 | `ctx.remote.commands.execute(sessionId, line, attachments)` | 取决于命令实现（命令可自己 followup） | 命令参数是字符串 + 附件 | 已确认 |
| D. Host 记录"决定"→ 下一请求非唤醒注入 | Host Remote（如 `remote.actionCards.act`）+ `agent/pre-step` notice | 否（README：`The notice neither starts a turn nor wakes an idle conversation`） | 任意 JSON（投影 + notice 文本） | 已确认 |

### 5.2 链路 A：client 侧 API 与类型 **[已确认]**

证据：`<PKG>/dsh-api-session-controller/src/client/contract/sessions.ts`（`ISessions`）、`src/client/sessions/service.ts:105-108`（`SessionBinding`）、`src/client/contract/session.ts:86-124`、`src/client/sessions/session.ts:259-323`、`src/types.ts:80-88`

- 客户端会话服务 `ctx.sessions`（`ISessions`）关键方法：
  - `retain(target, { source, signal? }) => SessionReference`（`ref.binding`、`ref.ready`、`ref.release()`）
  - `using(target, { source }, async ref => ...)`（自动 release）
  - `binding(id) => SessionBinding | undefined`；`sessionOf(ctx)`；`scope(id)`
  - 以及 `create/fork/refresh/search/refreshProjections`
- `SessionReferenceSource` 是**可声明合并**的字符串表（`src/client/index.ts:80-88`：`interface SessionReferenceSourceMap` → `SessionReferenceSource`），第三方包可 `declare module` 增加自己的 source key（**[未验证]**：运行期是否校验未知字符串；`retain` 注释说是"consumer source keys are declaration-merge extensible"）。
- `SessionBinding = { readonly sessionId: SessionId; readonly session: SessionFace; ... }`（`service.ts:105-108`）。
- `SessionFace.prompt`（`contract/session.ts:98-103`）：
  ```ts
  prompt(
    content: PromptContentPart[],
    mode: 'queue' | 'steer',
    signal?: AbortSignal,
    requestId?: SessionRequestId,
  ): Promise<RemoteResult<{ accepted: true }>>
  ```
- `PromptContentPart`（`src/types.ts:80-88`）：
  ```ts
  type PromptContentPart =
    | { type: 'text'; text: string }
    | { type: 'image'; mediaType: ImageMediaType; data: string; name?: string }
    | { type: 'file'; receiptId: Branded<'file-upload-receipt-id'> }
  ```
- 实际 wire 调用（`sessions/session.ts:282-290`）：
  ```ts
  result = await this.remote.session.prompt({
    requestId: requestId ?? randomUUID(),
    sessionId: this.sessionId,
    mode,                 // 'queue' | 'steer'
    content,
    clientTimeZone: resolvedClientTimeZone(),
  }, signal)
  ```
  客户端 inject 需声明 `'remote'`、`'remote.session'`（样例：`dsh-client-ui-deliverables` `inject` 列表含 `'remote','remote.session'`）。
- Host 侧落点（`<PKG>/dsh-api-session-controller/src/commands.ts:321-387`）：
  ```ts
  async prompt(request, source) {
    const agent = await this.resolveAgent(request.sessionId)
    ...
    const content = await this.ctx.attachments.admitPromptContent(admission.content)
    const message = createUserMessage({ content, source })
    if (request.mode === 'steer') agent.steer(message)
    else agent.followup(message)      // ← A 链路"立刻进一轮"的根因
  }
  ```
  空 content + `mode:'queue'` 有特殊含义：仅对"可继续的失败/空闲会话"触发 `agent.followup(createUserMessage({content:[], source}))` 续跑（`:324-339`）。
- 可照抄的最小调用链（第三方 client 插件内）：
  ```js
  // apply(ctx) 中 inject: ['sessions']（或 ['sessions','remote','remote.session']）
  const ref = ctx.sessions.using(sessionId, { source: '<your-source-key>' }, async (ref) => {
    return await ref.binding.session.prompt(
      [{ type: 'text', text: '<审阅意见 Markdown/JSON>' }],
      'queue',
    )
  })
  ```
  说明：`session.prompt` 用 `'queue'` = 追加到当前 turn 之后/空闲时开始新 turn；`'steer'` = 打断当前 turn。两者都会"唤醒"agent。

### 5.3 链路 B：写入 composer 的公开动作 **[已确认]**

证据：`<PKG>/dsh-client-ui-conversation/src/client/contract/input.ts:264-293`（`InputActions`）、`<PKG>/dsh-message-quotes/src/client/index.ts` + `src/client/QuoteSelection.tsx` + `src/client/quote-rule.ts`

- `InputActions`（session scope 标准 prop，任何 session scope slot 组件都有）方法：
  ```ts
  insertQuote(text: string, summary?: QuoteSummary): boolean   // 非空文本，作为 Markdown blockquote 进入草稿
  captureInsertion(): TokenSpan                                // 带 revision 的选区快照
  insertText(text: string, span: TokenSpan): boolean           // 不打断后续编辑的纯文本插入
  setDraft(text: string): void                                 // 整体替换草稿（会清掉引用 chip）
  persistDraft(): void
  addAttachments(ids: readonly DraftAttachmentId[]): boolean
  removeAttachment(id: DraftAttachmentId): void
  pruneAttachments(ids): void
  submit(): void                                               // 走完整提交事务
  ```
- `message-quotes` 的完整样例（本设计最接近的"选区→意见"模式）：
  - 注册选区交互：`ctx.uiConversation.interactions.register({ id:'quote', onInteraction(req){ if (req.trigger!=='selection' || req.readText()===null) return; ...; req.open() } })`
  - 注册浮动按钮：`ctx.slots.inject('conversation.chat.text-interaction', () => ctx.slots.register({ name:'conversation.chat.text-interaction', key:'quote' }, QuoteSelectionAction))`
  - 按钮实现：`inputActions.insertQuote(text)` → `clearSelection()` → `dismiss()`（`QuoteSelection.tsx:22-31`）
  - 消息落盘时是**普通 Markdown blockquote**，没有引用元数据（`README.md:12`、`:59`）：模型侧看到的就是 `> ` 前缀的普通文本。
- 对设计的直接含义：若走 B 链路，**结构化审阅意见可以做成"引用块 + 自定义文本/JSON"**，由用户确认后自己按发送；平台不提供"附件式的结构化块"类型，除非把 JSON 放进 text part。

### 5.4 链路 C/D：命令与"决定→notice" **[已确认]**

- 命令：客户端 `ctx.remote.commands.execute(sessionId, line, attachments)`
  - 证据：`<PKG>/dsh-client-ui-commands/src/client/service.ts:423`；`<PKG>/dsh-api-session-controller/src/client/sessions/session.ts:414`（同一个 remote 面）。
  - Host 侧命令注册见 `<DOCS>/subsystems/commands.md`（`ctx.commands`）；`user-actions.md` 建议"UI 动作与 agent 工具共用同一个 Host 服务方法，UI 通过 session command + `ctx.remote.commands.execute()` 调"。
- "决定投递"模式（action-cards，最接近"结构化意见回送"）：
  - Host：`ctx.actionCards.register(kind)`；工具 `propose_action`；**Remote `act(sessionId, callId, verb, payload?)`**；`ctx.actionCards.record()` 记录决定；
  - Session projection（`stateVersion:2`）折叠 proposal/decision，Client view `{proposals, decisions}`；
  - 决定后由 **`agent/pre-step` 监听器**在下一请求追加"status notice"（JSON 数组：`action, callId, title, phase, <kind 自定义字段>`），README 明确"不启动 turn、不唤醒空闲会话"。
  - 证据：`<PKG>/dsh-action-cards/README.md:36-60, 98-117`。
- 结论：**"立刻让 agent 继续改"= A（prompt/followup）；"只把意见放进上下文、等用户下一句或下一轮再处理"= D（projection + pre-step notice，非唤醒）**。平台两种都提供。

### 5.5 附件/图片/文件引用支持 **[已确认]**

- prompt 支持 `image`（base64 data + mediaType）与 `file`（`receiptId`，来自 `dsh-client-file-upload` 的预上传）；Host 会把 image 升级成 durable 引用，file receipt 由 `resolvePromptFileReceipts` 解析（`commands.ts:340-343`）。
- 模型必须声明 image 输入模态，否则 `session/attachment-invalid` + `MODEL_DOES_NOT_SUPPORT_IMAGES`（`commands.ts:349-360`）。
- **不支持**任意 JSON/结构化 part：`PromptContentPart` 是封闭 union（上面三种）。
- 文件"引用"的另一形态：模型消息里 inline-code 路径会被 `dsh-client-ui-deliverables` 的 `chatFileMentions` 服务识别并变成可点链接（`README.md:55-57`）——这是"UI 侧渲染"能力，不是消息协议。

---

### 5.6 附件 / 图片上传（`dsh-client-ui-attachment` + `dsh-client-file-upload`）**[已确认]**

证据：`<PKG>/dsh-client-file-upload/README.md`、`<PKG>/dsh-client-ui-attachment/README.md`、`<PKG>/dsh-api-session-controller/README.md`（"Prompt admission consumes opaque receipts from the injected `fileUploads`"）

- 流程：浏览器侧把 `Blob` / 精确 bytes / `ReadableStream<Uint8Array>` 交给 Host（按 Session 寻址）→ 得到**不透明 `receiptId`**（`Branded<'file-upload-receipt-id'>`）→ 在之后的 prompt 里用 `{ type:'file', receiptId }` 引用；Host 侧 `resolvePromptFileReceipts` 解析成 durable 附件。图片上传同理，可作为 image part。
- `dsh-client-ui-attachment` 只负责**展示**（composer 下的草稿附件轨道、拖拽入口、历史图片画廊、lightbox），它注册到 `conversation.input.attachments`、`conversation.chat.message.images`、`conversation.chat.user.images`、`conversation.trajectory.images`、`tool.call.images` 这些 seat；数据/上传状态/回调来自 slot owner（`ComposerAttachmentsOwnerProps`，`contract/slots.ts:76-103`）。
- 对设计的意义：**"把交付物文件本身作为审阅目标送进对话"不必走附件**（`present` 已经记录了路径、模型可用 `read`/工具读原文件）；只有"截图/导出图片"这类需要模型直接看图时，才走 receipt/图片 part（且模型必须声明 image 输入）。

---

## 6. Host 插件：tool / service / 存储 / 投影 / RPC

### 6.1 注册 tool **[已确认]**

模板/权威样例：`<PKG>/dsh-tool-present/src/index.ts`（完整可抄）

```ts
export const name = 'my-tool'                 // Loader identity
export const inject = ['tools', 'fs', ...]    // 依赖服务
export const Config = z.object({ ... })       // schemastery
export function apply(ctx, config) {
  ctx.tools.register(defineTool({
    name: 'my_tool',
    description: '...',
    parameters: { /* JSON-schema-ish 对象字面量，required 字段用 required: true */ },
    output: {
      schema: { /* JSON schema */ },
      render: (_args, value) => [{ type: 'text', text: '...' }],
    },
    async execute(args, exec) {
      // exec.agent / exec.callId / exec.signal / exec.turn?
      return { /* 与 output.schema 对应 */ }
    },
  }))
  // 结果观察：ctx.on('tools/result', (exec, result) => ...)
}
```
- 错误类型：`ToolArgsError`（`INVALID_ARGS`）、`ToolContextUnavailableError`（`TOOL_CONTEXT_UNAVAILABLE`）、`FsError` 等，均来自 `@deepseek-ai/dsh-tools` / `dsh-fs`。
- 常用 Host 服务：`ctx.agents.turnBoundaryOf(session)` → `{ openTurnStartSeq, lastTurn }`；`ctx.workingDirectory.ensure(agent, signal)`；`ctx.fs.*`；`ctx.session.append(type, data)`（受 Session 格式约束，见 practices：**不要**自造 session event 类型）。
- 工具可见性：`ctx.tools.restrict/guard`、`when`（action-cards 的 `propose_action` 用 `when` 做条件注册）。

### 6.2 注册 service **[已确认]**

证据：`<PKG>/dsh-storage/src/index.ts:47`（`export class Storage extends Service`）、`<PKG>/dsh-session-projection/src/index.ts:282`、`<PKG>/dsh-action-cards/src/index.ts:162`（`static inject = [...]`）、技能 reference `host-plugin.md:58-65`

- 形式一（推荐）：`export class MyService extends Service`（`@deepseek-ai/cordis`），`static inject = ['...']`，**默认导出该类**；Cordis 按类名/声明提供 `ctx.myService`。
- 形式二：`apply(ctx)` 内 `ctx.provide('name', obj)` 或 `ctx.reflect.provide('name', obj)`（client 侧样例：documentpreview `ctx.reflect.provide('documentPreviews', previews)`）。
- 资源注册一律放进 `ctx.effect()` / `ctx.on()` 并返回清理函数（`host-plugin.md:62-65`）。

### 6.3 持久化：`dsh-storage` / `dsh-storage-domain` / `dsh-storage-json` **[已确认]**

证据：`<PKG>/dsh-storage-domain/README.md`、`<PKG>/dsh-storage-json/README.md`、`<DOCS>/subsystems/storage.md`、`<PKG>/dsh-base/cordis.patch.yml:172-200`

- 本机 desktop profile **挂载**（`dsh-base` 层）：
  ```yaml
  - id: session-projection   name: '@deepseek-ai/dsh-session-projection'
  - id: storage              name: '@deepseek-ai/dsh-storage'
  - id: storage-json         name: '@deepseek-ai/dsh-storage-json'
      config: { root: !!js dshHomePath('storages') }     # → $DSH_HOME/storages
  - id: storage-domain       name: '@deepseek-ai/dsh-storage-domain'
      config: { backend: json }
  - id: session-projection-cache ...
  ```
- API 形状：
  ```ts
  // 声明（owning package，一次）
  const spec = defineDomain({
    name: 'my-review', version: 1,
    tables: { comments: domainTable(commentSchema /* zod */), threads: domainTable(threadSchema) },
  })
  // 使用
  const domain = await ctx.storageDomain.open(spec)     // handle
  await domain.table('comments').put(id, record)        // 写前转 durable 才 resolve
  const rec = domain.table('comments').get(id)          // 同步内存读
  domain.table('comments').update(id, r => ({ ...r }))
  domain.table('comments').delete(id); domain.table('comments').deleteMany(ids)
  domain.global.get() / domain.global.set(v)
  domain.close()                                         // 用 ctx.effect 归还
  ```
- 事件 `domain/changed`（进程内，不是跨进程推送）；错误码 `already-open / facet-unsupported / invalid-record / missing-key / closed / version-mismatch`。
- 后端：`dsh-storage` 是 hub（`ctx.storage` 后端注册），`dsh-storage-json`（backend 名 `json`，`single` 或 `per-record` 布局，默认 single 整单元重写），另有 SQLite 后端（本机未安装该包，README 引用 `storage-sqlite`）。
- 与 Session 日志的边界（practices 原则）：**模型可见的事实必须能从 session log 重建**；插件自有数据放 storage。

### 6.4 把 Host 派生数据送到 Client：`sessionProjections` + `wire.view` **[已确认]**

证据：`<PKG>/dsh-session-projection/README.md:34-64`、`<DOCS>/subsystems/session-projection.md`、`useProjection` 绑定 `<PKG>/dsh-client-ui-session/src/client/index.ts:171-183, 268-277`

```ts
const handle = await ctx.sessionProjections.register({
  key: 'myReview',
  stateSchema: reviewStateSchema,        // zod
  stateVersion: 1,                       // 改字段/折叠语义必须 bump
  init: (header, inheritedEventCount) => initialState,
  apply: (state, event) => /* 同步、纯、无关事件返回同一引用 */,
  wire: {                                // 不给 wire → 仅 Host 可见
    viewSchema: reviewViewSchema,
    view: state => ({ ... }),            // 必须引用稳定；Object.is 抑制重复发布
    summary: false,                      // 可选：不进 Session 摘要
  },
})
handle.stateOf(session)                                  // Host 同步读
ctx.sessionProjections.snapshot(session, keys?)          // { asOfSeq, values }
```
- Client 端：session scope slot 组件用 `useProjection(key)`（或 `binding.session.projections.faceOf(key)`）；Host 也可通过 `session.projections` remote 拉基线。
- 关键约束：`apply` 同步、`wire.view` 不能返回 Promise；`SessionProjectionMap` 是**声明合并**的类型表（第三方包可 `declare module` 加自己的 key，**类型层面**；运行期注册即生效）。

### 6.5 Host↔Client 自定义 RPC 的正确做法 **[已确认]**

按"代价从低到高"排序（都有已发布实现为证）：

1. **同源 HTTP 路由 + 同源 fetch（最实用，无需代码生成）**
   - Host（Node 半）：`ctx.connection.fetch.register({ path: '/api/my-thing', methods: ['GET','POST'], requestBody: 'buffered', fetch: (request) => Promise<Response> })`
     证据：`<PKG>/dsh-client-ui-deliverables/src/present-open.ts:20-54`（同一插件里 `inject` 了 `connection`）。
   - Client（浏览器半）：直接 `fetch('/api/my-thing')`（同源、走 connection 的鉴权栅栏）。
     证据：`<PKG>/dsh-client-ui-deliverables/src/client/FileRouteAction.tsx:10-19`、`src/client/changes-summary.ts`（`loadUrl`）。
   - 挂载确认：`dsh-web-app/cordis.patch.yml:238` 挂 `connection`（`@deepseek-ai/dsh-client-connection`）。
2. **Session 命令**：Host `ctx.commands` 注册；Client `ctx.remote.commands.execute(sessionId, '/my-cmd args', attachments)`（`user-actions.md` 推荐做法；`api-session-controller` 的 remote 面）。
3. **Host Remote 事件推送**：`ctx.remote.$on('<host event>', cb)`（样例：`<PKG>/dsh-web/README.md:97` `ctx.remote.$on('web/providers-changed', ...)`）。
4. **Typert Remote service（重量级）**：Host 业务类 `extends TypertRemoteService`，方法加 `@Remote` / `@RemoteScope`（来自 `dsh-typert-protocol`），strict 模式读 `ctx.typert.local` 的**生成描述符**（`InvocationDescriptor`），Client 侧 `ctx.remote.<namespace>.<method>`。证据：`<PKG>/dsh-api-gateway/README.md`、挂载 `<PKG>/dsh-base/cordis.patch.yml:46-53`（`typert` / `typert-loader` / `typert-gateway`）。
   - **[未验证]**：第三方本地插件能否在不参与仓内 `gen-*` 生成流程的情况下自造 strict 描述符；SRC 模式（无描述符时按参数名解析）只在开发回退路径存在。→ 对本地插件不建议走 4。

---

## 7. Client 插件打包约束

### 7.1 `dsh.client` manifest 字段 **[已确认]**

证据：`<DOCS>/subsystems/client-modules.md:13-58`（`WebBootEntry` 逐字）、`<PKG>/dsh-client-modules/README.md:32-59`、模板 `<PKG>/dsh-agent-preset/skills/dsh-doc/templates/decoration/package.json`

```json
{
  "name": "@local/my-plugin",
  "type": "module",
  "exports": { ".": "./index.js", "./client": "./client.js" },
  "dsh": {
    "bundle": { "patch": "./cordis.patch.yml" },
    "client": {
      "platform": "web",                                  // 必填；Web GUI 浏览器半
      "immediately": true,                                // 可选：stage-one 预取（bootstrap 阶段就下载脚本、注册 factory）
      "inject": ["@deepseek-ai/dsh-client-ui-conversation"] // 可选：package 级依赖边（factory 到达顺序 + Cordis 组合）
      // "external": [...]                                 // 可选：非基线模块请求（由动态包行或静态表 key 提供）
    }
  }
}
```
- 语义逐条：
  - `platform: 'web'`：唯一取值（扫描条件）。
  - `inject`：**只用于排序**"哪个包的行先到/先激活"，不产生模块依赖（`client-modules.md:33`）。Cordis 侧的 `inject` 另写在 client.js 返回的 `{ inject: [...] }` 里（服务依赖）。
  - `immediately`：进入 stage-one（bootstrap 阶段脚本，启动即注册 factory）。
  - `external`：**精确**的非基线模块 specifier 列表，必须是"某个动态包行"或"静态模块表 key"；类型导入被擦除不产生请求；禁止自请求/同步环（`client-modules.md:55`）。
- 入口：`exports["./client"]` 必须存在且是**已构建**产物（`client-modules.md:59`：host 只服务 built bundle）。

### 7.2 `client.js` 怎么写（lazy factory / require 语义）**[已确认]**

证据：模板 `<PKG>/dsh-agent-preset/skills/dsh-doc/templates/decoration/client.js`；真实产物 `<PKG>/dsh-client-ui-deliverables/lib/client.js` 头部

```js
window.__ModuleLoader__.load({
  id: '<package name>',                 // 必须等于 package name
  factory(require) {
    const React = require('react')                 // 从冻结模块表来
    const { jsx } = require('react/jsx-runtime')
    // ... 模块体（CSS 注入等副作用只能写在这里，factory 执行时才跑）
    return {
      inject: ['slots'],                           // Cordis 服务依赖
      apply(ctx) { /* ctx.slots.inject/register ... */ },
    }
  },
})
```
- 真实产物就是**工厂形式 CJS**：`window.__ModuleLoader__.load({id:\`@deepseek-ai/dsh-client-ui-deliverables\`,factory:require=>{...}})`，依赖 `require("react")`、`require("react/jsx-runtime")`、`require("@deepseek-ai/dsh-client-store")`、`require("@deepseek-ai/dsh-client-ui-primitives")`（见 7.4 的基线说明）。
- lazy-CJS 语义（`<PKG>/dsh-client-modules/README.md:75-77`）：bundle 执行**只注册 factory**；模块体副作用（含 CSS）在 materialization 时跑；`require` 解析顺序 = 平台种子表 → 已缓存模块 → boot graph 行 → 已注册 factory，其余抛错；**同步 require 不允许环**；`require.async('./client.<name>.js')` 由 tsdown 把 `import()` 编译而来，用于包内 lazy chunk，且 **chunk 必须自包含**（entry/chunk 之间不能同步 require 相对的其他 `client*.js`）。
- 样式：不要引其它插件的样式文件；组件内 style 元素或 `ctx.effect` 注册；主题用 `--dsw-alias-*` token。

### 7.3 能否把 pdf.js / mammoth / docx-preview / marked 等第三方库打进来 **[已确认"可以"，构建方式部分未验证]**

- **可以**，证据就在安装包里（同一路径 `lib/` 下的真实产物）：
  - `<PKG>/dsh-client-ui-sidebar-documentpreview/lib/client.pdf.js` ≈ **6.85 MB**（pdf.js + worker 源码 + 内嵌支持数据），按需 `require.async` 加载，不在启动 `client.js`（217 KB）里；
  - `lib/client.excel.js` ≈ **5.61 MB**（FortuneSheet + ExcelJS + SheetJS CE + PapaParse，含第三方 license 文本）；
  - `lib/client.frontmatter-fields.js` ≈ 137 KB（YAML parser）。
  - 读法：`README.md:68-70, 89`（"package-local `client.pdf.js` chunk only when a PDF preview mounts；PDF.js, its Worker source... stay out of the startup client.js"）。
- 也就说明：**第三方库随插件包一起分发、离线可用、无 CDN**，体积按 chunk 拆分（启动包与 lazy chunk 分开），路由 `/plugins/<pkg>/client.<name>.js?rev=<rev>` 提供。
- 构建工具：仓内 monorepo 用 **tsdown**（`client-modules.md` 提到 "A source `import()` split by tsdown compiles to `require.async(...)`"）。**[未验证]**：本地/第三方插件如何配置 tsdown（或 esbuild/rollup）产出这个"`window.__ModuleLoader__.load` + factory + CJS require"格式；模板给的是**手写** client.js 的形态，说明小插件可以完全不构建，但要把 pdf.js 这类 ESM/Worker 库塞进去，需要自建 bundling 步骤并把产物包成上述 factory 形式（技术上可行：把 bundle 放 factory 内，或 `require.async` 自包含 chunk）。
- 体积/离线限制：
  - 没有文档化的总体积上限；实际约束是：`/plugins` 组合脚本 URL ≤ **3 KiB**（只是 URL 长度，不是包体）、bundle 首 GET 后缓存（Desktop forwarder 会把缓存头改成 `no-store`）、lazy chunk 首次 GET 才物化；
  - 离线：完全离线可运行（Desktop 自带一切），不许依赖 CDN；
  - 不能 `require` 未在模块表/其它包行里的模块（否则抛错），所以第三方库要么打进本包 chunk，要么声明 `external` 并确保有供给方。
- 参考实现（可直接读来抄）：
  - `<PKG>/dsh-client-ui-sidebar-documentpreview/src/client/pdf/index.ts`、`.../excel/index.ts`（三方库怎么注册进 lazy chunk）
  - `<PKG>/dsh-message-quotes/`（最小 client 插件样例：`client/index.ts` 30 行）
  - 模板：`<PKG>/dsh-agent-preset/skills/dsh-doc/templates/decoration/{package.json,cordis.patch.yml,index.js,client.js,locale,docs}`

### 7.4 冻结模块表（React 从哪来）**[部分确认]**

- 事实：shell 在启动时 seed 一张**冻结的模块表**（`PLATFORM_MODULES`），所有动态 bundle 的 externals 都解析到这张表（`<PKG>/dsh-client-modules/README.md:55`）；`dsh.client.external` 只能追加"精确的非基线请求"。
- 可 `require` 的 specifier（从 91 个声明了 `dsh.client` 的包所发布的 `lib/client*.js` 里 `require()` 反推，出现次数）：
  `react`(72)、`react/jsx-runtime`(75)、`react-dom`(17)、`react-dom/client`(1)、`@deepseek-ai/cordis`(23)、`zod`(14)、`@deepseek-ai/dsh-client-store`(55)、`@deepseek-ai/dsh-client-ui-primitives`(71)、`@deepseek-ai/dsh-client-ui-slots`(7)、`@deepseek-ai/dsh-client-ui-dockkit`(1)、`@tanstack/react-virtual`(3)、`@deepseek-ai/dsh-api-gateway/client`(6，经 `external` 声明)、`url`(1)。
  **注意**：其中 `dsh-client-store / ui-primitives / ui-slots / ui-dockkit` **没有作为独立包安装在 node_modules**（我逐个 `fs.existsSync` 为 false）→ 它们只存在于 shell 的模块表里；第三方插件可以 `require('react')`、`require('@deepseek-ai/dsh-client-store')`，但**拿不到它们的源码/类型**（这也解释了 practices 的"不要依赖 primitives"）。
- **[未验证]**：权威的完整基线清单随 `@deepseek-ai/dsh-client-web`（shell 包）发布，而该包**未安装**在 node_modules（由 `dsh-web-frontend/dist` 打包），因此无法从安装内读到 `PLATFORM_MODULES` 源码；上面是反推结果。

### 7.5 Client 插件可用的 Client 服务（inject 名）**[已确认]**

从各包 `inject` 列表归纳（安装内共 91 个包声明了 `dsh.client`；`inject` 名称来自这些包的 client 源码）：
- 基础设施：`slots`、`locale`、`remote`（+ 各 remote namespace 如 `remote.session`/`remote.workspaceFiles`/`remote.fileUploads`/`remote.userQuestions`/`remote.officeKit`）、`sessions`、`uiSession`、`uiConversation`、`uiChat`、`uiWorkspace`、`uiLayout`、`uiTheme`、`sidebarRight`、`sidebarRightTabs`、`resources`、`shortcuts`、`commandUi`、`contextMenus`、`configForms`、`remoteAccess`、`modules`、`hmr`、`documentPreviews`、`inputTriggers`、`modelDirectories`、`pluginNavigation` 等。
- 具体服务的 README 位置：`<PKG>/dsh-client-ui-*/README.md`、`<PKG>/dsh-api-*/README.md`。

---

## 8. `dsh-experimental-auto-review` 是什么 **[已确认]**

证据：`<PKG>/dsh-experimental-auto-review/README.md`、`cordis.patch.yml`

- 它是 **"每次工具调用执行前，用当前 agent 的模型做一次风险/权限复核"** 的实验性能力：
  - 挂载后新增 permission preset `Auto`（带 EXP 徽标），在 composer 的 permission picker / `/permission auto` 选择；
  - 拦截 `tools/pre-execute`：把策略 system prompt + 环境 + 保留的会话事实 + 待执行调用发给当前 provider/model，返回严格 JSON `{risk, decision, reason?}`，只接受 `low+allow / medium+allow|deny / high+deny`；允许则 Full access 执行，拒绝则按 approval policy `ask`/`never` 处理（拒绝时 `AUTO_REVIEW_DENIED`）；
  - 每次被评审的调用**多一次模型请求**；拒绝/失败不执行 body。
- 与"审阅交付物"的关系：**无关**。它审的是"agent 要执行的工具调用是否安全"，不是"交付物内容对不对"。
- 能否复用：只能当**模式参考**（"调用前让 LLM 当 reviewer + 结构化 JSON 决策 + 拒绝路径"），其代码/服务不可直接用于内容审阅；而且默认不安装（`dsh-base`/`dsh-web-app` 都不含它，属独立 bundle，需 profile 显式安装）。

---

## 9. `dsh-office-kit` / `dsh-tool-office` **[已确认]**

证据：`<PKG>/dsh-office-kit/README.md`、`<PKG>/dsh-tool-office/README.md`、`<PKG>/dsh-client-ui-sidebar-documentpreview/README.md:96-123`

### 9.1 Host 能力（`ctx.officeKit`，`office-kit` 行）

| 方法 | 作用 | 返回 |
|---|---|---|
| `convert()` | Office → PDF（预览用） | 调用方拥有的 PDF bytes + cache key |
| `renderImages()` | 选定页/幻灯片/表格区域 → PNG（需要 `maxImages/maxPixels/maxDimension/maxBytes`） | 按文档顺序的图片 + 页码/表/区域 + 总页数 + DPI |
| `convertTo()` | 格式转换（pdf/docx/odt/txt、xlsx/ods/csv、pptx/odp…） | 输出文件的 Host 路径 + 大小 + PDF 页数 |
| `recalculate()` | xls/xlsx/ods 重算 | 新工作簿 Host 路径 + 大小 |

- 支持输入：**DOC/DOCX/XLS/XLSX/PPT/PPTX**（预览）；操作还支持 OpenDocument；`renderImages()` 也接受 PDF。
- 依赖：独立包 **`@deepseek-ai/libreoffice-kit@0.2.3`**（kit 的 `optionalDependencies` 选 native 引擎包或 WASM）。**不需要**系统安装 LibreOffice、**不联网下载**（"neither searches for system LibreOffice nor downloads an engine at runtime"）。
- 本机实测安装情况 **[已确认，文件层]**：
  - `node_modules/@deepseek-ai/libreoffice-kit` 存在（0.2.3，optionalDeps 列为 `koffi`、`libreoffice-kit-{darwin-arm64,darwin-x64,wasm,win32-*}`）；
  - `node_modules/@deepseek-ai/libreoffice-kit-darwin-arm64@0.2.3` **存在**（本机是 arm64 macOS）→ 原生引擎在位，**docx/pptx→PDF 本地转换可用**；
  - `libreoffice-kit-wasm` 不存在（走 native）。
  - **[未验证]**：实际跑一次转换（需 Runtime 调用，本会话不做）。
- Client 侧消费：`remote.officeKit.render(sessionId, path, priority)` + `remote.officeKit.generation`，PDF bytes 走 Connection 的 multipart binary 传输；Office 预览有 transient 缓存（`office.maxCachedEntries/maxCachedBytes/maxPending/maxReaders`）。
- 反向：**没有** docx/pptx → HTML 的 API；能给 HTML 的是"Markdown/代码/HTML 文件"预览；Office 一律渲成 PDF 再 pdf.js 显示。

### 9.2 `dsh-tool-office`（模型侧三工具）

- 加载任一 Office skill（`office`/`office-docx`/`office-xlsx`/`office-pptx`）后，模型获得：`office_render`、`office_convert`、`office_recalculate`（`activationSkills` 可配）。
- `office_render` 返回图片（进对话附件，要求模型路由声明 image 输入）；`office_convert`/`office_recalculate` 返回 office-kit 私有输出目录里的临时文件路径（模型用 shell 复制）。
- 配置：`maxImages`(20)、`maxImagePixels`(8388608)、`maxImageDimension`(8192)、`maxImageBytes`(32MiB)。挂载：`dsh-web-app/presets/standard.patch.yml:130-131` + `office-kit` 行（`dsh-web-app/cordis.patch.yml:291`）。

---

## 10. 最接近"批注/引用"的现有机制

### 10.1 `dsh-message-quotes`（引用消息）**[已确认]**

- UI：选中对话文本 → 浮动按钮"引用"（`conversation.chat.text-interaction` keyed seat，key=`quote`）；点击后 `inputActions.insertQuote(text)` 写进 composer，显示为引用 chip。
- 数据：**无结构化元数据**；发送时是普通 Markdown blockquote（每行 `> `）；`UserTextRule` 只负责把 blockquote 渲染成 quote 原子节点（`quote-rule.ts`，`order:-10`）。
- 复用价值：**"划词→意见"入口范式可直接抄**；但"引用/批注的数据结构"没有，需要自建（Host storage/projection 或塞进文本）。

### 10.2 `dsh-action-cards`（结构化动作卡）**[已确认]**

证据：`<PKG>/dsh-action-cards/README.md`、`<PKG>/dsh-client-ui-action-cards/src/client/mount.ts`

- Host：`ctx.actionCards.register(kind)`，kind 声明 `action / skill / 邀请语 / details zod schema / 允许的用户动作 + 各自需要的权限（global Remote、只读会话拒绝 writes）/ 各 phase 的 dismiss 规则 / 状态文本字段 / reconcile / handler`。
- 模型：`propose_action` 工具（条件注册，仅当 root agent 本轮加载了该 kind 的 skill）；每 turn 只允许 1 张卡；新卡替换未开始的旧卡。
- 用户动作：Remote `act(sessionId, callId, verb, payload?)`（`session projection` 记录 decision，`reconcile` 先跑，写操作在只读会话被拒）。
- 回送：`agent/pre-step` 追加 status notice（JSON 数组），**不启动 turn、不唤醒**；模型下轮看到。
- UI：`conversation.chat.turnTail`（`ActionCardTail id '@deepseek-ai/dsh-client-ui-action-cards'`）。
- 复用价值：这是"**用户在 UI 上做结构化决定 → Host 记录 → 下一个请求让 agent 看到**"的完整参考实现，与"审阅意见回送"的形态最接近；但注册面只对"host 服务的 kind 注册者"开放（需要自己写 Host 服务 + client 卡体），且 kind 依赖 skill 激活 `propose_action`（若不需要模型发起卡片，可以不用它的工具侧，只借它的 projection+notice 模式）。

### 10.3 `dsh-user-questions`（阻塞式问答）**[已确认]**

证据：`<PKG>/dsh-user-questions/src/types.ts`、`src/index.ts:162-260`、`<PKG>/dsh-client-ui-user-questions/src/client/index.ts:56, 382-400`

- 数据结构：
  ```ts
  AskUserQuestionItem { id, question, detail?, header?, options?: {label, description?}[], multiSelect?, intent? }
  AskUserQuestionIntent =
    | { kind:'plan-review'; detail; approve: string; callId? }        // 计划审批
    | { kind:'approval'; approve; reject; always?; subject?; display? } // 权限卡
  AskUserQuestionAnswer { answers: [{ id, selected: string[], custom? }] }
  ```
- UI：`conversation.composer`（chain seat）+ `conversation.chat.node`（keyed by question node）+ `conversation.plan-review.actions`（list）+ `conversation.approval.detail`（single）。
- 回答路径：client `ctx.remote.userQuestions.answer(sessionId, callId, answer)`（`index.ts:295`）、`attachWait`（`:222-227`）；Host `ctx.userQuestions.answer(agent, callId, answer)`（`src/index.ts:170`）**恢复挂起的工具调用**（同一 turn），并在日志写 `source:{kind:'user-question-reply', callId, outcome:'answered'}` 的 user 消息、内容为 `answer_to_pending_question`（`:192-197`）。
- 复用价值：**"人回答 → 同一 turn 继续"** 的机制；但它绑定到"一个已挂起的 ask 工具调用"，不适合"任意时刻提交审阅意见"。

---

## 11. 本机 desktop profile 的实际挂载（事实）**[已确认]**

- `$DSH_PROFILE_DIR/package.json`：bundles = `@deepseek-ai/dsh-base`、`@deepseek-ai/dsh-web-app`、`@deepseek-ai/dsh-experimental-voice-input-bundle`。
- `dsh-base/cordis.patch.yml`：`typert`(typert-registry:46)、`typert-loader:49`、`typert-gateway`(api-gateway:52)、`session-projection:172`、`storage:179`、`storage-json:182`、`storage-domain:187`、`session-projection-cache:196`。
- `dsh-web-app/cordis.patch.yml`：`webserver:183`、`connection:238`（client-connection）、`api-remotes:252`、`office-kit:291`、`ui-sidebar-documentpreview:315`、`ui-sidebar-browser:319`、`message-quotes:355`、`ui-deliverables:384`、`ui-user-questions:491` 等。
- `dsh-web-app/presets/standard.patch.yml`（standard agent preset）：`present:128`、`tool-office:130`。
- GUI 地址：`http://127.0.0.1:50107`（`DSH_WEB_URL`，Desktop 交付的 HTTP loopback 页面；页面加载需要鉴权 token，直接 `curl` 会得到 "dsh web authentication required"——所以本报告里"页面视觉/运行期 slot 实况"均未验证）。

---

## 12. 待验证清单（明确留给后续）

1. **[运行态]** 用 `cordis_inspect what:"client"` 拉 live slot 树 + 各 seat 的当前占用者/owner props（本会话无该工具）。
2. **[API]** `deliverables.file.actions` 的完整 owner props 类型（路径缺失问题）与 `deliverables.review.file.actions` 的 owner props；是否有官方途径拿到"当前卡片对应文件路径"。
3. **[API]** `turn.data` 是否对第三方插件声明可见（`ConversationTurnDataMap` 声明合并 vs 只读 Map），以及第三方 `ConversationNodeDefinition` 能否折叠 `deliverables/presented`。
4. **[API]** `ctx.sessions.retain/using` 的 `source` 是否接受第三方自定义 key（运行期校验）。
5. **[构建]** 本地插件如何把 ESM 第三方库（pdf.js / mammoth / docx-preview / marked）打成 `window.__ModuleLoader__.load({id,factory})` 自包含 chunk；tsdown 配置是否可复用；宿主对包体大小是否有实际限制。
6. **[运行态]** Office→PDF 实际转换（本机已装 darwin-arm64 原生引擎，但未跑）。
7. **[运行态]** Desktop 页面（`dsh-app:` vs `http://127.0.0.1`）下同源 `fetch('/api/...')` 行为；本次只从代码确认了 client 用同源 fetch + Host 用 `connection.fetch.register`。
8. **[API]** browser tab 的 `contentId` 是否编码 URL（能否间接恢复"用户当前在看的网页地址"）。
9. **[接口]** `sidebar.right.tab.document.actions` 的 owner props 精确形状（README 说 `absolutePath`，slot-catalog 的 ownerProps 为空）。
