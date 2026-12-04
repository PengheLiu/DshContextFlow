# DSH 产物审阅/批注插件方向：Prior Art 调研

> 目标：为「DSH 交付一个可给人审阅的产物（本地 Markdown/PDF/Word/PPT，或一个 Web 页面）→ 用户直接在产物上批注/圈选/写修改意见 → 一键回到主对话让 agent 继续改」这一插件方向做同类调研。
> 日期：2026-12-01。DSH 版本：0.2.2-rc.5（本机安装包）。
> 证据等级：GitHub 仓库/官方文档/包 README 为一手；star 数为 2026-12-01 GitHub API 实时值；厂商文档中未公开的机制明确标注「未公开/未验证」。
> 平台侧扩展点事实（slot、documentPreview、prompt 链路）由并行任务 [dsh-platform.md](./dsh-platform.md) 逐条核对，本文聚焦「外部世界已经怎么做」，只在必要处引用平台约束。

---

## 0. 一页结论

1. **"在 Web 页面上直接圈选/批注"已经是 2026 年 AI 编码工具的标配**（v0、Lovable、Plannotator、Agentation、stagewise、DSH 社区 dsh-visual-edit），共识是：元素选择器/文本锚点 + 结构化输出 + 一次性打包发给 agent，而不是让用户用文字描述位置。
2. **"审阅计划/文档并结构化回传"也已经成熟**（Plannotator 15.9k★、VS Code Copilot Plan Review、DSH 的 dsh-plannotator），核心机制是：选中原文 → 逐条批注 → 一次性提交结构化 review → agent 按条修改 → 新版本 diff。
3. **但没有任何一个产品把"多格式本地交付物"统一做进审阅闭环**：Plannotator 覆盖 Markdown/文本/HTML/代码 diff，不覆盖 PDF/DOCX/PPTX；Agentation/v0/Lovable 只覆盖 Web DOM；PDF 类工具（pdf-redpen、PaperFlux）是"AI 给 PDF 画标注"的反方向。DSH 社区插件则各自只做一块（聊天选区、HTML 预览、文档预览划词），且**全部把批注拍平成文本塞进 composer**，没有持久化、可重读、可闭环的审阅对象。
4. **真正没被解好的四个点**：① 审阅结果如何结构化、可被模型消费且可被验证；② 模型改完一轮后锚点如何不失效（re-anchor/orphan）；③ 多文件类型如何统一锚点模型；④ 审阅状态如何闭环（谁改了、改完没有、是否确认）。
5. **对 DSH 插件最重要的判断**：DSH 已经具备做这件事的底座（右侧文档预览自带 PDF.js/Office→PDF/Markdown sourceLines/HTML/Excel，交付物卡片与右栏 tab/插槽体系、prompt/projection 两条回传链路），缺的不是预览器，而是**产物上的锚点层 + 结构化审阅协议 + 版本绑定/状态机**。这恰好是竞品的共同短板。

---

## 1. 调研范围与方法

- **官方目录**：`plugin_manager action=list_bundles`（只读，未做任何变更操作）返回 24 个 bundle 条目。结论见 §3.1。
- **本机安装包**：只读 `/Applications/DeepSeek Harness.app/Contents/Resources/app.asar/dsh/node_modules/@deepseek-ai/` 下 `dsh-experimental-auto-review`、`dsh-message-quotes`、`dsh-client-ui-deliverables`、`dsh-tool-present`、`dsh-client-ui-sidebar-documentpreview` 的 README，用于确认官方半成品边界。
- **社区插件**：两个社区目录 [hacksing/dsh-plugins](https://github.com/hacksing/dsh-plugins)（中英双语、最近复核 2026-10-16）与 [kejixiaoliang/awesome-dsh-plugins](https://github.com/kejixiaoliang/awesome-dsh-plugins)（353+ 条目），逐条抓取候选插件 README；star 数由 GitHub API 获取。
- **外部产品**：厂商官方文档优先（Plannotator docs、Claude Code docs、v0 docs、Lovable docs、VS Code docs、OpenAI Codex issue），第三方新闻只作交叉印证。
- **不作为结论依据**：社区目录中无法在 GitHub 上复核的条目、star 数异常宣传（如「两天 10 万 star」），本文一律不引用。

---

## 2. AI / Agent 领域的「产物上直接批注」产品

### 2.1 跨 Agent 的通用审阅层

#### Plannotator（最完整的同类）

- **链接**：[github.com/backnotprop/plannotator](https://github.com/backnotprop/plannotator)（15,894★，Apache-2.0 / MIT 双许可）、[plannotator.ai](https://plannotator.ai)、[文档](https://docs.plannotator.ai/open-source/workflows/plan-review)。
- **形态**：本地浏览器审阅工作台 + 各 agent 的 hook/命令/插件（Claude Code、Codex、Copilot CLI、Gemini CLI、OpenCode、Pi、Amp、Droid、Kiro，以及 **DeepSeek Harness**）。
- **批注对象**：Markdown 计划/spec/文档/agent 最后一条回复、渲染后的 HTML 页面/本地站点、代码 diff 与 GitHub/GitLab PR；**本次检索的官方文档中没有 PDF/DOCX/PPTX 的评审入口**。
- **批注粒度**：文本选区（块级 fallback）、整段/整体评论、diff 行级评论与代码建议；可删除标记、直接改 Markdown。
- **锚点与版本**：批注绑定当前计划/文档版本；agent 重新提交后用 **Plan Diff** 展示新增/删除/修改块，并允许在"变更块"上继续批注（[version-history](https://docs.plannotator.ai/open-source/workflows/version-history)、v0.9.0 release notes）。这解决的是"审阅者不必重读全文"，但**不是自动把旧锚点搬到新文本**。
- **反馈如何回到 AI**：`Send Feedback` 把结构化批注回传给 agent 会话（hook 的 PermissionRequest / DSH 的 `user-questions` waterfall），agent 下一轮据此修改；CLI 直接运行时打印到 stdout。措辞是"structured feedback"，但字段级 schema 未在公开文档给出（本次检索未找到）。
- **DSH 集成（重要竞品）**：[`@plannotator/dsh`](https://github.com/backnotprop/plannotator/blob/main/apps/dsh-plugin/README.md) 已在 npm，安装后在 DSH 里接管 `exit_plan_mode` 的计划审阅（Approve / Keep planning with feedback），并提供 `/plannotator-review`、`/plannotator-annotate`、`/plannotator-last` 命令与 Inbox；要求本机装 `plannotator` CLI，DSH 版本 0.2.1-rc.2 ~ 0.3.0。
- **优点**：目前覆盖"计划/文档/HTML/代码"最全、多 agent、Plan Diff + 版本历史、批注草稿自动保存、可分享审阅链接、Ask AI、Inbox（异步把 agent 的问题排队给人）。它是"审阅面"这个品类的标杆。
- **局限**：① 独立进程 + 独立浏览器页面，不是宿主内嵌，切回对话是"反馈作为新 turn 到达"；② 只做文本类/HTML/代码，本地 PDF/Office 交付物不在范围内；③ 反馈格式未公开，外部系统难以二次消费；④ 重（安装 CLI、hook、端口、远程模式）。

#### Agentation

- **链接**：[github.com/benjitaylor/agentation](https://github.com/benjitaylor/agentation)（5,513★，[agentation.com](https://agentation.com)）；npm `agentation`，许可证 **PolyForm Shield 1.0.0**（不是 OSI 开源，竞品用途受限）。
- **形态**：可嵌进 React 应用的 `<Agentation />` 组件 + 页面右下角工具栏 + 可选 MCP server（`npx -y agentation-mcp server`，本地 4747 端口）。
- **批注对象**：Web 页面 DOM 元素、文本选区、区域（含空白区域）；支持 open shadow root 与同源 iframe，可暂停 CSS 动画/视频以标注特定状态。
- **批注粒度**：点击元素（自动 CSS selector + class + 元素路径 + 位置）、选文、Cmd/Ctrl 多选、拖框区域。
- **反馈如何回到 AI**：两种——复制结构化 Markdown（含 selector、位置、上下文）粘贴给任意 agent；或通过 MCP server 让 agent 读取/监听"待处理批注"。
- **优点**：零依赖、接入成本极低、输出结构化（agent 可用 selector `grep` 到源码）、区域选择与动画暂停很实用；"annotate → copy → paste"是当前最轻的模式。
- **局限**：只 Web/React、需被审页面集成组件；非开源许可；无审阅状态（已解决/未解决）、无版本绑定、无多格式。

#### stagewise

- **链接**：[github.com/stagewise-io/stagewise](https://github.com/stagewise-io/stagewise)（6,837★，[stagewise.io](https://www.stagewise.io/)；AGPLv3 开放核心）。
- **形态**：浏览器工具栏 ↔ IDE 的桥；现已发展为"开源 Agentic IDE"（创建/编排 coding agent、预览、git 流程）。
- **批注对象**：前端页面元素/区域，收集 DOM 元素、截图、元数据后发给 IDE 里的 agent。
- **反馈如何回到 AI**：工具栏把选中上下文注入 agent 请求；不走文件/消息持久化。
- **优点**：把"页面点选"直接接到 IDE agent，上下文一步到位；开源可借鉴其 DOM→元数据打包方式。
- **局限**：依赖 IDE 侧集成；无审阅记录/状态；非 DSH 生态。

#### react-grab

- **链接**：[github.com/aidenybai/react-grab](https://github.com/aidenybai/react-grab)（7,746★，MIT）。
- **形态**：浏览器/dev 工具里的"选择即复制"。
- **批注对象**：React 组件树中的 UI 元素。
- **批注粒度 / 锚点**：选中元素 → 复制"元素 + 组件栈 + 源码位置（file:line:col）"。
- **反馈如何回到 AI**：复制到剪贴板，或直接进 agent prompt。
- **优点**：把"DOM 选择"升级成"源码位置"，agent 无需 grep；MIT。
- **局限**：只有"指路"没有"评论"，无批注正文、无审阅状态；只前端。

#### html-annotate（Claude Code skill，思路最接近"零侵入批注层"）

- **链接**：[github.com/GasonW/html-annotate](https://github.com/GasonW/html-annotate)（8★，MIT）。
- **形态**：Python 本地服务 + 浏览器端注入脚本 + Claude Code skill；**不改源 HTML**，运行时注入批注 UI。
- **批注对象**：任意 HTML 文件的文本选区（支持贴图）。
- **批注粒度 / 锚点**：`selectedText` + 评论 + base64 图片，JSON 落盘（`.annotations.json`）。
- **反馈如何回到 AI**：agent 读 JSON（脚本把图片抽成 PNG），逐条修改源 HTML，并把单条标记 `resolved` 回写，页面同步更新未解决数。
- **优点**：零侵入、JSON 可被 agent 直接消费、**有 resolved 状态回写**（闭环意识的雏形）、实现极简可抄。
- **局限**：只有 HTML；锚点仅存 selectedText（无 prefix/suffix/位置，文本重复时无法区分）；本地 Python 进程；JSON 无版本。

#### 代码 diff / PR 审阅（模型被复刻的对象）

- GitHub PR review comments 的数据模型（`commit_id + path + line/side + body + in_reply_to`）是被验证过的结构化审阅 schema（[REST API](https://docs.github.com/en/rest/pulls/comments)）；Plannotator 的代码审阅、DSH 的 `dsh-review-loop` 都在复刻它。
- 结论：**"锚定到具体位置 + 逐条评论 + 可回复线程 + 状态"** 这套 PR 评论模型，是产物审阅最值得照抄的交互骨架。

### 2.2 生成式产品内建

#### v0 Design Mode / Annotations（Vercel）

- **链接**：[v0.app/docs/design-mode](https://v0.app/docs/design-mode)；[AlphaSignal 报道](https://alphasignal.ai/news/vercel-s-v0-adds-drag-and-drop-design-to-kill-the-figma-handoff)（2026-06-17）。
- **形态**：v0 预览内建的浮动工具栏 + Layers/Properties 面板 + 设计模式。
- **批注对象**：运行中 Web 应用的元素。
- **批注粒度 / 锚点**：元素级 pin 评论；`Apply` 时把 **所有 annotation 打包成一条 prompt**（附元素截图与指令）发给 agent；改动落成新 v0 版本（可 diff/revert）。
- **优点**：版本安全（每次修改是标准 chat version）、可视化 + 自然语言双通道、面向 designer/PM 的 async review。
- **局限**：只 React/Next/Tailwind 的 Web 预览；只元素级；批注不跨版本重锚，靠"新版 + 截图"理解；不能审 PDF/Office。

#### Lovable Preview Toolbar

- **链接**：[docs.lovable.dev/features/preview-toolbar](https://docs.lovable.dev/features/preview-toolbar)。
- **形态**：应用预览内工具栏，四种模式：Select elements / Edit text inline / Draw annotation / Comments。
- **批注对象**：预览中的元素、文本、区域、整页。
- **锚点 / 交互**：**Comment pin 固定在被点的元素上**，线程可回复；"发送 thread 给 Lovable"或选择元素后在 chat 里描述；绘图模式把标注图 + 指令一起发；follow-up 可排队在当前任务后执行。
- **优点**：评论与"让 AI 改"是两条明确通道（评论给人看，发送给 AI 才走 build）；模式切换清晰；支持多选元素。
- **局限**：React Web 应用；评论线程与结构化反馈没有公开格式；不覆盖文档类产物。

#### Claude Code Artifacts（Web 页面产物 + 评论回流，最接近"一键回主对话"）

- **链接**：[code.claude.com/docs/en/artifacts](https://code.claude.com/docs/en/artifacts)。
- **形态**：Claude Code 把会话产物发布成 claude.ai 上的 live HTML/Markdown 页面（私有/组织内/公开链接），页面可随会话更新。
- **批注对象**：发布出去的 HTML/MD artifact 页面。
- **批注粒度**：页面上的评论线程；组织内有编辑权限的人评论；`Send to Claude` 或 `@claude` **激活线程**后进入会话。
- **反馈如何回到 AI**：Claude Code 会 watch 该 artifact；激活的评论**直接进入会话**，Claude 可读线程、回复、解决线程；有权限模式控制（自动回复/等批准/plan mode 暂停），限流 60 条/小时/artifact。也可以主动让 Claude "读这个 URL 的评论并修改"。
- **优点**：目前"产物 → 评论 → agent 会话"结合最紧的产品形态；评论是线程、可解决、可回复；有 watcher 与限流等工程化细节。
- **局限**：仅 HTML/MD artifact、依赖 claude.ai 托管与组织权限；**评论锚点实现未公开**；公开链接的访客看不到/不能加评论；产物本身不是本地 Word/PPT/PDF。

#### Claude Docs / Gemini in Google Docs（文档评论被 AI 消费）

- **Claude Docs 评论**：[support.claude.com](https://support.claude.com/en/articles/16923645-get-started-with-claude-docs)——文档内评论、`@Claude` 让 Claude 在 thread 里回复并改文档。
- **Google Docs 评论 + Gemini**：[Gemini 可读/回/按评论改文档](https://www.androidauthority.com/gemini-google-docs-comments-3692242/)；Google Docs MCP server 2026 起支持在 `read_doc` 中带评论、并管理评论（[release notes](https://developers.google.com/workspace/docs/release-notes)）；评论本体走 Drive API（[comments 资源](https://developers.google.com/workspace/drive/api/reference/rest/v3/comments)）。
- **启示**：文档评论（thread + resolve + @mention agent）是被 Office/在线文档验证多年的交互，AI 产品的复刻路径是"评论线程 + agent 作为参与者"。

#### VS Code Copilot Plan Review（计划审阅的标杆交互）

- **链接**：[code.visualstudio.com/docs/agents/run/planning](https://code.visualstudio.com/docs/agents/run/planning)。
- **形态**：Plan agent 产出 plan 文件（Markdown）→ **Review Plan 卡片**。
- **批注对象**：计划 Markdown 文件。
- **批注粒度**：可直接编辑计划文件、加 inline comments、在卡片 feedback 区写 overall comment；`Submit Feedback` 一次提交"整体 + 行内"给 agent，**不批准实现**；有 pending feedback 时禁止 approve。
- **优点**：把"审阅 → 反馈 → 批准"做成显式状态机（pending feedback 阻塞 approval），是我见过最干净的审阅门禁设计；计划是文件，天然可 diff。
- **局限**：只 plan 文件，不覆盖其它交付物；无逐条修改追踪（没有"这条已解决"）。

#### Cursor Plan Mode / OpenAI Codex（缺口证据）

- Cursor [Plan Mode](https://cursor.com/docs/agent/plan-mode)：计划可审阅、可在 chat 或 markdown 文件里修改；公开文档未提及"选中某段加行内批注"的能力。
- OpenAI Codex 的 feature request [issue #39920](https://github.com/openai/codex/issues/39920)（open）：明确要求给 Plan mode 计划加"选中片段 → Add comment → 多条一起提交"的能力，当前只能整份接受或写一段自由文本反馈；并请求"修改时保留未涉及段落，不要重写无关细节"。**这是"计划/文档批注"需求仍未被主流产品满足的直接证据**。

#### Figma / Google Docs 评论机制在 AI agent 里的复刻

- **Figma**：评论线程（pin 在画布位置）+ REST [comments API](https://www.figma.com/developers/api) + 社区 MCP/订阅桥（如 [figma-listen](https://socket.dev/npm/package/@realmikekelly/figma-listen)，把评论/回复/解决事件推给 agent）。
- **Google Docs**：同上，Drive comments API + Docs MCP 已能"读评论并据此改文档"。
- **复刻要点**：① 评论线程带 author/status/replies；② agent 是一个可 `@` 的参与者；③ 事件驱动（新评论唤醒 agent），而不是人肉复制；④ resolve 由人确认。DSH 插件如果只做"一次发送文本"，这四点会缺后两点。

### 2.3 小结：评论模型被复刻的三个层次

| 层次 | 代表 | 能力 |
|---|---|---|
| L1 指位置 | react-grab、stagewise、Agentation（复制模式） | 把"哪里"变成机器可读的 selector/坐标，交给 agent |
| L2 带意见 | v0、Lovable、Agentation（MCP）、html-annotate | 位置 + 评论正文，批量打包成一次请求 |
| L3 有审阅状态 | Plannotator、Copilot Plan Review、Claude Artifacts、Figma/Docs 评论 | 线程、版本、approve/deny、resolve、事件唤醒 |

当前所有产品在 L3 上都只覆盖各自的一种载体；**没有一个把 L3 做成"任意交付物"的通用层**。

---

## 3. DSH 自身生态现状（重点）

### 3.1 官方目录与内建能力：有底座，没有产物审阅

`plugin_manager action=list_bundles`（只读）返回 24 个 bundle 条目，**没有任何 artifact 批注/审阅插件**。最接近的官方能力：

| 官方包 | 实际能力 | 与"产物审阅"的距离 |
|---|---|---|
| `dsh-message-quotes`（Web bundle 内） | 会话消息里选中文字 → `insertQuote` → 以普通 Markdown blockquote 进入 composer；无引用元数据 | 是"会话内引用"，不是"产物批注"；证明选区交互与 composer 注入链路可用 |
| `dsh-client-ui-deliverables` | 回合结束的 changed-files 卡片、显式交付卡（`present`）、右侧 Sidebar 的 `changes-review` diff tab、inline-code 文件链接 | 已有的"交付物入口 + 审阅 tab 框架"，但没有批注层 |
| `dsh-client-ui-sidebar-documentpreview` | 右侧预览：Markdown/代码/纯文本（分页 + `sourceLines` 行导航）、PDF（pdf.js canvas + TextLayer）、HTML（iframe，sandbox/CSP 受限）、Word/PPT 经 Host 转 PDF、Excel（FortuneSheet canvas）；可注册自定义 renderer，有 `sidebar.right.tab.document.actions` / `.unpreviewable` 等插槽 | **最关键的底座**：PDF 可选中文本、Office 先转 PDF、Markdown 有源码行；但预览器本身"不注册任何 tool/session 事件"，纯 viewer |
| `dsh-tool-present` | 声明交付文件路径（不复制内容），回合尾显示卡片 | 交付物"声明"有了，但没有"审阅"语义 |
| `dsh-client-ui-plan` / plan mode | 计划审阅交互（plan-review） | 与 Plannotator/dsh-plannotator 的接入点 |
| `dsh-experimental-auto-review` | **名字像但完全不同**：每次工具调用前让当前模型做授权风险审查 | 命名冲突风险；与产物审阅无关 |
| `dsh-experimental-forge` | Git 仓库的 change request 面板/worktree | 代码变更审阅方向，非文档 |

**结论**：官方给了"预览 + 交付卡 + 侧栏 tab + 计划交互"的完整底座，但对"在产物上留意见、把审阅结果作为一等对象回传"完全没有抽象。

平台侧还有两个硬约束（详见 [dsh-platform.md](./dsh-platform.md) §3、§5）：
1. **内置 Browser 侧栏没有公开的 overlay/DOM 注入 API**（Web 是跨源 iframe，Desktop 的 bridge 只有 acquire/release/onOpenRequested）；要"在 DSH 里给网页批注"，只能自建渲染/审阅面，或改宿主。
2. 回传链路只有：`session.prompt`（会唤醒 agent，内容只支持 text/image/file 三种 part）、composer 注入（用户手动发）、slash command、`agent/pre-step` notice（不唤醒）。**结构化审阅数据只能塞进 text（Markdown/JSON 字符串）**，没有"附件式结构化块"。

### 3.2 社区插件：已经有"半成品"，但各自只做一块

以下均已在两个社区目录中收录，README 已逐一核对：

| 插件 | 形态与批注对象 | 反馈方式 | 状态/锚点 | 关键局限 |
|---|---|---|---|---|
| [dsh-annotation](https://github.com/omdsh-dev/dsh-annotation)（174★，MIT，npm `@changfenhuang/dsh-annotation`） | 纯浏览器 bundle；在**助手回复**和**侧栏文件预览（纯文本/Markdown/代码）**里选文字批注；编号 marker + 高亮，跨轮累积成「Annotations ×N」 | 回车时把"编号 + 原文 + 批注"协议块与问题一起发；要求模型按 `Annotation N:` 逐条回复；回复里的编号渲染成可悬浮芯片 | 引用块随消息持久；marker 恢复；**无版本绑定/无重锚** | PDF/图片/HTML iframe 不支持；协议是纯文本；靠 MutationObserver 隐藏气泡（实现脆弱） |
| [dsh-quote-annotate-pro](https://github.com/zhao-guang-ai/dsh-quote-annotate-pro)（5★，MIT） | 聊天划词 + **右侧文档预览（docx/pdf/xlsx/图片/Markdown/代码）**划词批注；文件批注先攒列表，底栏「全部发送」；Excel 用 Name Box 选区地址（`Sheet1!B2:D7`） | 位置行 `【批注 N · 文件 · path:L行/p页】` + 评语写入 composer；`sidebarRight.openResource` 点回来源 | localStorage 存"ref→锚点"（按会话最多 60 条）；刷新可回跳 | 纯文本协议；**模型改完文件后不重锚**；PDF 依赖可选中文本；Excel 不自动选中区域；无审阅状态机 |
| [dsh-visual-edit](https://github.com/Han-1413141/dsh-visual-edit)（1★，MIT） | DSH HTML 预览 / 桌面 Browser 内：Element / Arrow / Rectangle 三种标注；selector、文本、样式、源码位置、截图 | 「Add to chat & compare」插入 composer；发完后**自动前后对比快照**，人工 Confirm result | IndexedDB 按 session 存 note（最多 50），JSON 备份；元素失配时标注 fallback 并提示 stable id | 只 HTML/桌面 Browser；跨源 iframe、shadow DOM、canvas 不可靠；对比是视觉不是语义；截图不上传模型 |
| [dsh-plannotator](https://github.com/titanwings/dsh-plannotator)（15★，MIT，灵感来自 Plannotator） | 计划审阅：拖选/双击块级批注，多处评论 + 整体反馈，面板可折叠；支持 Ask AI（read-only 子 agent） | **走 DSH 现有 plan-review interaction**，反馈以结构化 Markdown 进入 tool result + Session Log，agent 留在 plan mode 出修订 | 草稿按 session/pending request/plan revision 隔离，计划版本变化拒绝旧草稿；引用原文 + 评论 | 只审 Markdown 计划；不是通用交付物；无跨修订重锚（用"版本变化就拒绝草稿"规避） |
| [dsh-review-loop](https://github.com/wuxiangru915/dsh-review-loop)（MIT） | 代码 diff 增量审阅面板 + `/review` 命令；批准即 checkpoint，下次只看新增变更 | `agent.inject()` 把批准意见作为 user message 送回 | checkpoint 按内容 hash 持久化到 `$DSH_HOME`；**这是 DSH 里状态闭环做得最好的一个** | 只代码 diff；行级评论在 roadmap；无文档产物 |
| [dsh-qingagent](https://github.com/void2anything/dsh-qingagent)（2★，Apache-2.0） | 写作场景：对话起草，右侧"宣纸"面板逐条审阅改动后落稿 | 审阅后提交落稿 | 改动 staged 在面板 | 绑定青简引擎，不是通用批注 |

**社区共识与共同缺口**：
- 已经验证了 DSH 里可以做：选区气泡、编号锚点、气泡隐藏、composer 协议块、侧栏文件预览划词、回跳定位、自动前后对比。
- 三家（dsh-annotation、quote-annotate-pro、plannotator）的共同做法都是 **"把批注编号 + 原文 + 评语拼成文本协议，要求模型逐条回复"**——这是在没有结构化消息通道时的合理 workaround，也暴露了平台缺口。
- **没有任何一家做**：修订后自动 re-anchor、批注状态（已处理/已确认/过期）、跨格式统一锚点、审阅对象持久化并可被模型工具读取。

### 3.3 已进入 DSH 的外部竞品：`@plannotator/dsh`

- 安装：`dsh plugin --profile <profile> add @plannotator/dsh`（或 Plugins 页添加），要求 DSH 0.2.1-rc.2 ~ 0.3.0 + 本机 `plannotator` CLI。
- 能力：接管 `exit_plan_mode` 的计划审阅（通过 DSH **user-questions waterfall** 回答 Approve / Keep planning + feedback）；`/plannotator-review`、`/plannotator-annotate <file|folder|URL>`、`/plannotator-last` 打开外部审阅页；可选 Inbox 工具，让人在外部面板回复、回复作为新 turn 唤醒会话。
- 意义：**最成熟的外部审阅产品已经以插件形态进入 DSH**，但它的边界是 Markdown/HTML/代码/计划；本地 PDF/DOCX/PPTX 交付物仍是空白，且它是"弹到浏览器"的 out-of-host 体验。
- 对 DSH 插件的启示：差异化必须落在 **in-host（右侧栏/交付卡上直接批注）+ 多格式 + 版本绑定/状态闭环 + 结构化回传**，而不是再做一个"外部审阅页"。

### 3.4 社区目录与市场（发现渠道）

- [hacksing/dsh-plugins](https://github.com/hacksing/dsh-plugins)：独立维护、双语、按分类列出 DSH 插件（"交互与体验"分类下已有 dsh-annotation、dsh-visual-edit、dsh-quote-annotate-pro 等）。
- [kejixiaoliang/awesome-dsh-plugins](https://github.com/kejixiaoliang/awesome-dsh-plugins)：353+ 条目、14 分类、带 star 与安装命令。
- 官方实验 bundle `dsh-experimental-plugin-market-bundle`：自定义 plugin index 的 Discover tab（可浏览/安装 bundle），目前默认关闭。
- 第三方市场/索引（由 dsh-quote-annotate-pro README 提到，未逐一核验）：`dsh.market`、`dsh-plugin.org`、`dsh.pub` 等；GitHub `dsh-plugin` topic 是社区约定。
- 含义：**插件发现渠道已存在**，同类插件已有先发者；新插件需要在 README/详情页明确"多格式 + 版本重锚 + 审阅状态"差异，否则容易被视为 dsh-annotation 的一个变体。

---

## 4. 通用批注 / 审阅基础设施（可直接复用或借鉴）

### 4.1 Web 标注标准与引擎

- **W3C Web Annotation Data Model**（[spec](https://www.w3.org/TR/annotation-model/)）：`Annotation` = target + body + selectors；selector 体系是跨格式锚点的通用词汇：
  - `TextQuoteSelector`（exact + prefix + suffix）——**内容锚，最抗编辑**；
  - `TextPositionSelector`（start/end 字符偏移）——精确但一改就偏；
  - `RangeSelector`（start/end selector 组合）——跨段落范围；
  - `CssSelector` / `XPathSelector`——结构锚，适合 DOM；
  - `DataPositionSelector`——适合二进制/结构化数据。
  实践共识：**quote 为主、position/range 为辅、结构 selector 兜底**。
- **Hypothesis**（[github.com/hypothesis/h](https://github.com/hypothesis/h) 3,191★，[hypothesis/client](https://github.com/hypothesis/client)）：Web 标注的事实标准实现。锚定采用 quote + position + range 多 selector 回退；页面内容变化时会产生 **orphan annotation**（找不到锚点的批注）——这是"重锚定失败要有显式状态"的直接先例。局限：面向人类协作，无 AI 反馈闭环。
- **Recogito**（[recogito.pelagios.org](https://recogito.pelagios.org/)，Apache-2.0，可自托管）：文本/图像标注、实体标注、provenance 与版本历史；证明"标注 + 版本 + 溯源"可以产品化。
- **Annotator.js**（[openannotation/annotator](https://github.com/openannotation/annotator) 2,760★）：老牌 Web 标注库，W3C 之前的自定义数据模型；现在更适合借鉴其"选区 → 存储 → 渲染"分层，而不是直接依赖。

### 4.2 PDF

- **pdf.js**（[mozilla/pdf.js](https://github.com/mozilla/pdf.js) 54,209★）：DSH 的 PDF 预览已经内置（canvas + TextLayer），可直接拿 TextLayer 选区做 `TextQuoteSelector`，拿 `pageIndex + viewport 坐标` 做几何锚。
- 自定义 overlay 的两种做法（Nutrient 的工程文）：[在 PDF 上用 React 渲染覆盖层](https://www.nutrient.io/blog/pdfjs-rendering-overlays-react-portals/)、[使用 pdf.js 官方 AnnotationLayer 渲染原生注释](https://www.nutrient.io/blog/pdfjs-native-annotation-layer-forms/)。
- 结论：PDF 是**最容易做到"文本锚 + 坐标锚双保险"**的格式；难点在扫描件（无 TextLayer）与 Office 转换后的坐标到源文件的回映射。

### 4.3 DOCX / PPTX

- **mammoth.js**（[github.com/mwilliamson/mammoth.js](https://github.com/mwilliamson/mammoth.js) 6,352★）：docx → 语义 HTML，适合预览/抽取文本，**有损**（样式、分页、批注都会丢），不适合作为"回写源文件"的锚点坐标系。
- **docxjs / docx-preview**（[github.com/VolodymyrBaydalka/docxjs](https://github.com/VolodymyrBaydalka/docxjs) 2,167★）：保真渲染 docx（分页/样式），适合做预览层；锚点仍建议用"段落索引 + 文本 quote"回映 OOXML，而不是 DOM 坐标。
- **PPTX**：**PPTXjs**（[github.com/meshesha/PPTXjs](https://github.com/meshesha/PPTXjs) 281★）把 pptx 转 HTML；生产更稳的方案是 **LibreOffice headless 转 PDF**（DSH 的 `office-kit` 就是这么做的：`.doc/.docx/.ppt/.pptx → PDF` 复用 pdf.js），代价是**丢失 slide/shape 结构 ID**，只能"slide 序号 + 文本 quote + 坐标"三件套；回写 PPT 需要额外的 OOXML shape 映射。
- 结论：DOCX/PPTX 的正解是 **"预览用保真渲染/转 PDF，锚点用文本 quote + 段落/slide/shape 结构 ID，回写走 OOXML 定位"**，三者分层；只用 DOM 坐标必然在导出/换页后失效。

### 4.4 Markdown / 文本

- **CriticMarkup**（[spec](http://criticmarkup.com/spec.php)）：纯文本内嵌的"修订 + 批注"语法——`{++新增++}`、`{--删除--}`、`{~~旧~>新~~}`、`{>>评论<<}`。优点是**批注与正文同文件、可 diff、git 友好**；缺点是污染源文件、模型容易改坏语法。
- **tether-md**（[github.com/tether-md/tether-md](https://github.com/tether-md/tether-md)，npm `tether-md` 0.2.0，4★）：目前最贴近"Markdown 锚定批注 + AI 闭环"的实现——批注存在 Markdown 内、用 W3C selector 做 **re-anchoring**、锚点失效进 `needs-review/orphan`、`tether status --check` 可在 CI 失败；agent 通过 CLI/MCP 读写，suggestion 只有人 accept 才落文、导出 byte-identical clean 文档。**它的"重锚定 + orphan + 人确认"三件套值得直接抄。**
- 结论：Markdown 场景不要另造格式；要么用 CriticMarkup 式内嵌语法（简单、可读），要么用侧车 JSON + 文本 quote 锚（干净、可多格式统一）。二者选一，不要混。

### 4.5 "引文 → 原文坐标"的反向技术

- **pdf-redpen**（[github.com/LeeGyeongPil/pdf-redpen](https://github.com/LeeGyeongPil/pdf-redpen)，PyPI 0.2.1，MIT）：把 LLM 审阅时引用的句子**模糊匹配回 PDF 坐标**（容忍空格/标点/页码漂移），然后写标准 PDF highlight + note 注释。这证明两件事：① 模型引文与原文不一致是常态，必须模糊匹配；② 输出锚点可以落到标准 PDF 注释放给任何阅读器。
- **PaperFlux**（[pypi](https://pypi.org/project/paperflux/)）：AI 给论文 PDF 做分类高亮 + 引文匹配报告，方向相反但同样说明"引文匹配"是 PDF 审阅的核心工程问题。
- 对 DSH 的直接含义：**不要把锚点指望在模型精确复述上**；锚点必须在插件侧由人/原文产生，模型只负责"引用与修改"。

### 4.6 结构化审阅数据模型（可参考的既有 schema）

- GitHub PR review comments：`path + line + side + commit_id + in_reply_to + body`（[REST](https://docs.github.com/en/rest/pulls/comments)），以及 suggestion block（直接嵌在评论里的替换内容）。
- W3C Annotation：`id + target(selector 链) + body + creator + created/modified`。
- Plannotator：评论 + 删除标记 + 替换建议 + overall comment，按版本提交（字段未公开）。
- tether-md：`id + quote + prefix/suffix + start/end + status + author + proposal`，可导出 JSON（`tether project`）。
- 结论：**锚点（selector 链）+ 意图（comment/replace/delete/insert）+ 状态 + 版本**是各家的最小公约数，可作为 DSH 插件 annotation schema 的底稿。

---

## 5. A. 竞品 / 同类能力对比表

### 5.1 AI 产品（外部）

| 名称 | 形态/宿主 | 批注对象 | 锚点与粒度 | 反馈回 AI | 主要局限 |
|---|---|---|---|---|---|
| [Plannotator](https://github.com/backnotprop/plannotator) | 本地 Web 工作台 + 各 agent hook/命令（含 [DSH 插件](https://github.com/backnotprop/plannotator/blob/main/apps/dsh-plugin/README.md)） | MD/计划/文档/agent 回复/HTML/代码 diff/PR | 文本选区 + 块级 + diff 行；版本历史 + Plan Diff | Send Feedback 结构化回传；approve/deny；反馈作为新 turn | 不支持 PDF/DOCX/PPTX；外部进程；schema 未公开 |
| [Agentation](https://github.com/benjitaylor/agentation) | React 组件 + 浏览器工具栏 + MCP | Web DOM 元素/选区/区域 | CSS selector + 元素路径 + 文本 + 位置；可多选 | 复制结构化 Markdown；MCP 让 agent 读取 | 只 Web/React；PolyForm Shield 非开源；无状态/版本 |
| [stagewise](https://github.com/stagewise-io/stagewise) | 浏览器工具栏 ↔ IDE / Agentic IDE | 前端元素/区域 | DOM + 截图 + 元数据 | 注入 agent 请求 | 依赖 IDE；无审阅记录 |
| [react-grab](https://github.com/aidenybai/react-grab) | 浏览器/dev 工具 | React 元素 | 元素 + 组件栈 + 源码位置 | 复制进 prompt | 只"指路"，无评论 |
| [html-annotate](https://github.com/GasonW/html-annotate) | 本地服务 + 注入脚本 + skill | HTML 文本 | selectedText（无 prefix/suffix） | JSON 落盘，agent 读；可回写 resolved | 只 HTML；锚点弱；Python |
| [v0 Design Mode](https://v0.app/docs/design-mode) | 内建预览 | Web 元素 | 元素 pin + 截图；打包成一条 prompt | Apply 即生成新版本 | 仅 React/Next 预览；元素级 |
| [Lovable Preview Toolbar](https://docs.lovable.dev/features/preview-toolbar) | 内建预览 | Web 元素/文本/区域/整页 | 元素 pin 评论线程；绘图转图片；多选 | 发送 comment thread / 元素上下文给 agent | 仅 Web 应用；反馈格式不公开 |
| [Claude Code Artifacts](https://code.claude.com/docs/en/artifacts) | claude.ai 托管 HTML/MD | Artifact 页面 | 页面评论线程 + @claude 激活（锚点未公开） | 评论直接进会话，Claude 读/回/解决；watcher + 限流 | 仅 HTML/MD；需 claude.ai；评论不公开 |
| [Claude Docs](https://support.claude.com/en/articles/16923645-get-started-with-claude-docs) / [Gemini in Docs](https://www.androidauthority.com/gemini-google-docs-comments-3692242/) | 在线文档 | 文档 | 文档评论线程 + @AI | AI 读评论并改文档 | 依赖在线文档平台；锚点由平台维护 |
| [VS Code Copilot Plan Review](https://code.visualstudio.com/docs/agents/run/planning) | IDE | 计划 Markdown 文件 | 行内评论 + 整体反馈 | Submit Feedback 一次提交；pending 阻塞 approve | 只计划；无逐条状态 |
| [Cursor Plan Mode](https://cursor.com/docs/agent/plan-mode) / [Codex #39920](https://github.com/openai/codex/issues/39920) | IDE/CLI | 计划 | 可编辑/聊天，无行内批注（Codex issue 明确要求） | 编辑后继续 | 缺口本身即证据 |
| [Figma comments](https://www.figma.com/developers/api) / [Google Docs 评论](https://developers.google.com/workspace/drive/api/reference/rest/v3/comments) | 设计/文档平台 | 画布/文档 | pin + 线程 + resolve；MCP 桥可让 agent 读评论 | agent 读评论、回帖、据此改 | 绑定各自平台数据 |

### 5.2 DSH 生态（官方 + 社区）

| 名称 | 形态 | 批注对象 | 锚点/粒度 | 反馈回 AI | 待补的能力 |
|---|---|---|---|---|---|
| 官方 `message-quotes` | Web bundle | 会话消息 | 选区 → Markdown quote | 用户手动发 | 无产物、无元数据 |
| 官方 `ui-deliverables` + `documentpreview` | Web bundle | 交付文件预览/代码 diff | 文件/行导航 | 无（纯 viewer） | **缺批注层与审阅对象** |
| [@plannotator/dsh](https://github.com/backnotprop/plannotator/blob/main/apps/dsh-plugin/README.md) | DSH 插件 + 外部 CLI | 计划/MD/HTML/代码 | 文本选区/块级；Plan Diff | user-questions waterfall；反馈作为新 turn | 非 in-host；不含 PDF/Office |
| [dsh-annotation](https://github.com/omdsh-dev/dsh-annotation) | 纯 client bundle | 助手回复、文本/MD/代码预览 | 选文 + 编号 marker；纯文本协议 | composer 协议块 + 要求逐条回复 | PDF/图片/HTML；重锚；状态 |
| [dsh-quote-annotate-pro](https://github.com/zhao-guang-ai/dsh-quote-annotate-pro) | 纯 client bundle | 聊天 + docx/pdf/xlsx/MD/代码预览 | 选文 + 文件路径:L/p；Excel 范围地址 | composer 文本块 | 重锚；状态；非文本选择场景 |
| [dsh-visual-edit](https://github.com/Han-1413141/dsh-visual-edit) | client + desktop bridge | HTML 预览/桌面 Browser | selector + 截图 + 坐标 | composer 插入 + 前后对比 | 语义级状态；跨 iframe；PDF/Office |
| [dsh-plannotator](https://github.com/titanwings/dsh-plannotator) | client + host RPC | Markdown 计划 | 选文 + 块级；引用原文 | plan-review interaction（结构化 Markdown） | 通用交付物；重锚 |
| [dsh-review-loop](https://github.com/wuxiangru915/dsh-review-loop) | host + client | 代码 diff | 文件/批次 checkpoint | `agent.inject()` | 行级评论（roadmap）；文档 |
| [dsh-qingagent](https://github.com/void2anything/dsh-qingagent) | client + 青简引擎 | 写作草稿 | 逐条改动 staging | 提交落稿 | 通用性 |

### 5.3 基础设施（可复用件）

| 基础设施 | 可复用点 | 风险/边界 |
|---|---|---|
| [W3C Web Annotation](https://www.w3.org/TR/annotation-model/) | 统一 selector 词汇：quote/position/range/CSS/XPath | 只是模型，不提供实现 |
| [Hypothesis client](https://github.com/hypothesis/client) | 多 selector 回退、orphan 状态 | Web 专用；无 AI 回传 |
| [pdf.js](https://github.com/mozilla/pdf.js) + [Nutrient overlay 实践](https://www.nutrient.io/blog/pdfjs-rendering-overlays-react-portals/) | PDF 文本层选区 + overlay/AnnotationLayer | 扫描件无文本；转 PDF 后坐标≠源文件结构 |
| [mammoth](https://github.com/mwilliamson/mammoth.js) / [docxjs](https://github.com/VolodymyrBaydalka/docxjs) | docx 预览/抽取 | mammoth 有损；docxjs 仅渲染 |
| [PPTXjs](https://github.com/meshesha/PPTXjs) / LibreOffice→PDF | pptx 预览 | 结构 ID 丢失；需 slide/shape 映射回 OOXML |
| [CriticMarkup](http://criticmarkup.com/spec.php) | 可内嵌、可 diff 的修订/批注语法 | 污染源文件；需模型遵守 |
| [tether-md](https://github.com/tether-md/tether-md) | MD 批注 + W3C re-anchor + orphan + 人确认 + clean export | 只 MD；生态新（4★） |
| [pdf-redpen](https://github.com/LeeGyeongPil/pdf-redpen) | LLM 引文 → PDF 坐标的模糊匹配 | 反方向（AI 标注给人类）；可借匹配算法 |
| [GitHub PR review API](https://docs.github.com/en/rest/pulls/comments) | 结构化评论 schema（path/line/side/commit/reply） | 绑定 git 场景 |

---

## 6. B. 这个方向目前没被解决好的空白点

### B1. 审阅结果怎么结构化地喂回模型

**现状**：
- DSH 生态内，所有插件最终都是"把批注拼成一段文本/Markdown 塞进 composer 或 interaction"（dsh-annotation 的 `我批注了 N 处…请用 Annotation N 回复`、quote-annotate-pro 的 `【批注 N · 文件 · path:L/p】`、plannotator 的 plan-review 结构化 Markdown）。这是**平台没有结构化消息 part** 的合理 workaround，但代价是：模型看到的是"散文里的编号"，不是可查询、可更新的对象。
- 外部产品同样如此：Claude Code Artifacts 的评论进入会话（格式未公开）、Plannotator 只说 "structured feedback"、v0/Lovable 打包成 prompt。**没有一家公开了字段级 schema，也没有一家提供"模型可调用的 review 对象 API"**（`review.list` / `review.resolve`）。
- 模型侧还要被"提示"才会逐条回复（dsh-annotation 甚至注入格式指令）；说明当前的"逐条对应"是提示工程，不是协议。

**缺什么**：
1. 一个**可持久化、可被工具读写**的 review 对象（annotation id、目标文件/版本、锚点、意图、状态、线程），而不是一次性文本；
2. 与人类回复/模型回复的**双向映射**（人的 `Annotation 3` ↔ 模型第 3 条修改 ↔ 实际 diff）；
3. 发送的**幂等/去重**（同一批批注重复发送、模型重复回答）；
4. 视觉标注（截图/框选）与文本意见的**分离表示**（截图作为 image part 是 token 昂贵的，坐标+描述更便宜）；
5. 审阅结果的**压缩表示**（一次修改可能几十条评论，要能按文件/状态分层，避免把整个审阅历史塞进 context）。

**对我们的含义**：把 review 做成"插件拥有的数据 + 一个 DSH tool（如 `review_read`/`review_resolve`）+ 一条精简的 user message"，而不是只往 composer 里灌文本。

### B2. 锚点如何在一轮修改后仍指向正确位置

**现状**：
- 最接近的只有三处：**tether-md**（W3C selector re-anchor + orphan/needs-review + `--check` 退出码；但只 MD）、**pdf-redpen**（LLM 引文模糊匹配到 PDF 坐标；但方向是 AI→文件，不是人审→AI 改）、**Hypothesis**（多 selector 回退 + orphan 概念；但无 AI 闭环）。
- Plannotator 的 Plan Diff 是"让你看到变了什么、在新变更上再批注"，**不是把旧批注自动搬过去**；DSH 的 dsh-plannotator 更保守——计划版本一变就直接拒绝旧草稿。
- DSH 社区插件（dsh-annotation、quote-annotate-pro、visual-edit）都**没有声明修订后重锚**：它们绑定的是"发送那一刻的 DOM/文本/位置"，模型改完文件后，锚点要么靠行号（会漂移）、要么靠文本（重复文本会错）、要么靠 CSS selector（结构一变就丢）。
- 模型侧还有个隐患：即使锚点没问题，模型也可能重写整段，导致"未涉及的内容"被改掉（Codex issue #39920 明确要求"保留未受影响段落"，说明这是通病）。

**缺什么**：
1. **三锚并存的锚点模型**：内容锚（TextQuote: exact + prefix/suffix + 归一化 hash）+ 结构锚（文件路径 + 行/页/段落/slide/shape/单元格/CSS selector）+ 几何锚（bbox/坐标）。任何单一锚都会在真实修改中失效。
2. **re-anchor 程序**：每次交付物版本变化后，对未解决批注重新定位；成功→更新锚点；失败→显式置 `stale/orphan`，在 UI 提醒"这条意见可能已不适用"，并让模型知道。
3. **版本绑定**：批注记录"针对哪个 revision/hash"，跨版本迁移要显式记录（而不是悄悄复用）。
4. **模型侧约束**：要求最小编辑、保留未涉及段落，并在回复里逐条对应批准/修改/不改及原因——否则再好的锚点也会被模型整段重写废掉。

**对我们的含义**：**"修订后仍能指对位置"是本插件最核心的差异化能力**，也是在 DSH 里能靠插件自建（不依赖宿主改动）的部分。建议在 MVP 就实现 re-anchor + stale 状态，而不是等后续版本。

### B3. 多文件类型如何统一

**现状**：
- 每个产品只做一种载体：Agentation/v0/Lovable/stagewise/react-grab 做 Web DOM；Plannotator 做 MD/HTML/代码；pdf-redpen/PaperFlux 做 PDF（但方向是 AI 批注）；html-annotate 做 HTML；DSH 社区插件各自绑一种预览（dsh-annotation 文本、visual-edit HTML、quote-annotate-pro 靠 PDF 文本层）。
- 载体之间的**能力不对称**：MD 有源码行可定位；HTML 有 CSS selector 但 iframe sandbox 限制大；PDF 有 TextLayer 可选中文本（扫描件没有）；docx/pptx 在 DSH 里**先转 PDF 预览**，能选字但坐标是 PDF 的，回写源文件需要 OOXML 映射；Excel 是 canvas，根本没有"选中文字"，只能用单元格地址（quote-annotate-pro 的做法是正确方向）。
- **预览保真 vs 可回写源文件**是根本矛盾：docx 用 mammoth 保真度低，转 PDF 保真高但丢结构；pptx 同理。

**缺什么**：
1. 统一的 `DeliverableRef + Anchor + Comment` 数据模型；
2. 每格式一个 **adapter 接口**：`resolveAnchor(anchor) → 视图坐标/高亮`、`anchorAt(用户操作) → Anchor`、`mapToSource(anchor) → 源文件定位（行/页/段落/shape/cell）`、`reanchor(oldAnchor, newRevision) → Anchor | null`；
3. **按格式分层支持策略**：MD/HTML/PDF 走"文本 quote + 位置"；Office 走"转 PDF 预览 + 文本 quote + 页/段落提示 + 源文件 OOXML 定位"；Excel 走"单元格范围地址"；图片走"区域坐标"；
4. 统一的 UI：同一套 pin/高亮/侧栏列表/状态徽标，背后按 adapter 分派。

**对我们的含义**：不要一开始追求"所有格式同等体验"，应先把 MD/HTML/PDF 做成同一条链路（DSH 预览现成、文本可选中），Office 走"转 PDF 的降级版"，Excel 单独走范围地址，但**数据模型从一开始就统一**。

### B4. 审阅状态如何闭环

**现状**：
- 有闭环意识的少数：html-annotate（agent 改完回写 `resolved`，页面显示未解决数）、dsh-review-loop（checkpoint 内容 hash，批准后只看新增变更）、Plannotator（版本历史 + Plan Diff + approve/deny）、Claude Artifacts（thread resolve + watcher）、Copilot Plan Review（pending feedback 阻塞 approve）。
- 大多数产品止步于"发送"：没有"模型是否真的改了""这条意见是否已解决""改得对不对"的状态；DSH 社区插件尤其如此。
- 缺一个统一的**审阅轮次（review round）**概念：本轮提交了 N 条 → agent 改了哪些 → 哪些批注被"应对"（claim）→ 人确认/驳回 → 剩余未解决项进入下一轮。没有这个，多人/多轮审阅会退化成"每次重新贴一遍意见"。

**缺什么**：
1. **状态机**：`draft → queued → sent → agent_addressed → verified(resolved) / rejected / stale / orphan`；
2. **revision 版本 + 审阅 diff**：每轮修改后展示"相对上一版改了什么"，用 diff 代替重读全文（Plannotator Plan Diff 的做法，可推广到文档）；
3. **模型声明 + 人确认两段式**：模型在回复里逐条标注"已改/不改/原因"，插件把它映射回 annotation；最终 resolved 必须由人（或明确规则）确认，不能模型自说自话；
4. **未解决项的持久化**：跨轮次保留，下次打开预览还能看到"这条还没处理"；不能随消息发送而清空（quote-annotate-pro 发送后清空列表，就是闭环缺失的表现）。

**对我们的含义**：MVP 至少要有"批注状态 + 发送记录 + 重新打开仍在"，进阶做"修订 diff + 逐条 resolve"；这是从"批注工具"升级为"审阅系统"的分界线。

---

## 7. C. 对插件设计最有价值的 5 条结论

### C1. 复用 DSH 宿主底座，插件只做"锚点层 + 审阅对象 + 回传"

DSH 已经有：右侧文档预览（Markdown 源码行、PDF text layer、Office→PDF、HTML iframe、Excel canvas）、交付物卡片/右侧 review tab、侧栏 tab 注册与插槽、计划审阅交互、composer 注入、`session.prompt`、`agent/pre-step` notice、session projection/storage。**插件不应自建预览器**，而应：
- 在已有预览/交付卡上挂批注入口（`sidebar.right.tab.document.actions` 等现成 seat，或注册自己的预览 tab 以获得完全可控的 overlay 层）；
- 用官方 `sidebarRight.openResource(address, { params:{ line } })` 做"点批注回跳"；
- 用 `documentPreviews.register` + 自定义 renderer 覆盖需要精确控制 DOM 的格式（MD/HTML）；
- 用 `session.prompt`（会唤醒）/composer 注入（不唤醒）两条链路做"审阅完成回对话"。
这是最低成本、与宿主体验最一致的路径；也是社区插件（dsh-visual-edit、quote-annotate-pro）已经验证可行的路径。

### C2. 数据契约先行：annotation JSON + 精简文本双表示 + 一个 review tool

- 落盘（Host storage/projection）结构化 `Annotation`：`id / target(deliverable path + revision) / anchor(selectors) / intent(comment|replace|delete|insert|region|element) / severity / body / author / status / round / replies`；
- 发给模型时压缩成编号 Markdown（保留 id、文件、位置、原文摘录、意见），并要求模型按 id/编号逐条回应；
- 注册一个 Host tool（如 `review.read` / `review.resolve`）让模型能主动读审阅、标"已处理/需确认"，而不是只靠一次性文本；
- 人看的 UI 从同一数据渲染，避免"消息里一份、插件里一份"两套真相。
理由：所有竞品的短板都在"反馈是不可重读的文本"；DSH 有 storage/projection/tool 注册能力，做这件事的成本比外部产品低。

### C3. 锚点用"三锚 + 版本 + re-anchor"，并把 stale 显式化

- 内容锚：TextQuote（exact + prefix/suffix + 归一化 hash）为主——跨格式通用、抗文本编辑；
- 结构锚：MD 行/段落、HTML CSS selector、PDF 页 + 文本、Office 段落/slide/shape、Excel 单元格范围、Web 元素路径；
- 几何锚：bbox/坐标用于高亮渲染和"区域/箭头/截图"类批注；
- 每个 annotation 绑定 `revision`（文件 hash 或交付版本），revision 变化时跑 re-anchor：成功更新锚点；失败置 `orphan/stale` 并在预览与侧栏显式提示。
理由：DSH 的交付物会被 agent 反复改写，行号/CSS selector 必漂移；tether-md、Hypothesis、pdf-redpen 分别证明了 quote 锚定、多 selector 回退、模糊匹配的可行性。**这是本插件最值得投入的工程护城河。**

### C4. 先做 MD/HTML/PDF 统一链路，Office/Excel 降级接入

- 第一阶段（MVP）：Markdown（DSH 有源码行的文本预览）、HTML（可自建可控渲染 + 元素/文本双锚）、PDF（pdf.js TextLayer 选文 + 页/坐标锚）——三者都能"选文/圈选 + 回跳 + 重锚"，且 DSH 预览已就绪。
- 第二阶段：DOCX/PPTX 走"Host 转 PDF 预览 + 文本 quote + 页/段落提示"，回写时用 OOXML 定位（段落索引/shape id），UI 明确标注"预览为 PDF、定位到源文件第 N 段/页"。
- 第三阶段：Excel 用单元格范围地址（`Sheet1!B2:D7`），区域/图表用坐标；图片用区域。
- Web 页面若指"DSH 内置 Browser 里的任意网页"，当前平台无公开注入 API（见 dsh-platform §3.3），要么自建预览面，要么作为第二阶段宿主增强项；不要把它当 MVP 承诺。

### C5. 体验要"轻 + 有闭环"，并明确与现有插件的差异位

- 轻：不打断预览/对话；选区即出小气泡（参考 dsh-annotation/quote-annotate-pro）；右侧栏一个可折叠批注列表；底部浮条「N 条待发送 / 发送审阅」；发送后可一键回到主对话（这就是用户要的"一键"）。
- 闭环：状态徽标（草稿/已发送/已处理/待确认/过期）、"只看未解决"过滤、修订后 diff 提示、发送幂等；发送后批注**不清空**（对比 quote-annotate-pro 发送即清空）。
- 差异位（相对已有竞品）：
  - vs **@plannotator/dsh**：in-host（右侧栏/交付卡直接批注，不跳外部浏览器）+ 覆盖 PDF/DOCX/PPTX + 版本重锚；
  - vs **dsh-annotation / dsh-quote-annotate-pro**：结构化 review 对象 + 状态闭环 + 修订后重锚 + 覆盖 HTML/区域标注；
  - vs **dsh-visual-edit**：不止 HTML/视觉对比，还有文本锚、跨格式、审阅状态与语义级"是否解决"。
- 命名注意：官方已有 `dsh-experimental-auto-review`（工具授权审查），插件命名/描述要避免"review"歧义，建议用 `artifact-review` / `deliverable-annotations` 一类明确指向"产物审阅"的名字。

---

## 8. 附：建议的统一批注数据模型（给设计/实现任务用）

```jsonc
{
  "id": "ann_01H...",              // 稳定 ID，人机共用
  "deliverable": {                 // 审阅目标
    "path": "reports/q3-review.docx",
    "kind": "docx",                // md | html | pdf | docx | pptx | xlsx | image | web
    "revision": "sha256:...",      // 内容 hash / 交付版本；重锚的依据
    "preview": { "renderer": "pdf", "source": "office-kit" } // 实际预览形态
  },
  "anchor": {
    "text": { "exact": "...", "prefix": "...", "suffix": "..." },   // 主锚
    "structure": { "line": 42, "page": 3, "paragraph": 7, "slide": 2, "shape": 5, "cell": "B2:D7", "css": "#main > p:nth-child(2)" },
    "geometry": { "x": 120, "y": 340, "w": 300, "h": 48 }            // 区域/高亮；可选
  },
  "intent": "replace",             // comment | replace | delete | insert | region | element
  "severity": "blocking",          // blocking | major | minor | question
  "body": "这里口径和上一版不一致，请改成 2025 口径",
  "proposal": "…替换文本（可选）",
  "author": { "kind": "human", "id": "local-user" },
  "status": "queued",              // draft | queued | sent | addressed | verified | rejected | stale | orphan
  "round": 2,                      // 第几轮审阅
  "thread": [{ "author": "agent", "body": "已按第 3 条修改，见 revision …" }]
}
```

状态机建议：`draft → queued → sent → (agent 声明 addressed) → verified / rejected`，revision 变化时未解决项进入 `re-anchor`，失败置 `stale/orphan`，**verified 只能由人（或显式规则）确认**。

---

## 9. 主要参考链接

- Plannotator：[仓库](https://github.com/backnotprop/plannotator)、[计划审阅](https://docs.plannotator.ai/open-source/workflows/plan-review)、[HTML 批注](https://docs.plannotator.ai/open-source/workflows/html)、[版本历史](https://docs.plannotator.ai/open-source/workflows/version-history)、[DSH 插件](https://github.com/backnotprop/plannotator/blob/main/apps/dsh-plugin/README.md)
- 页面批注： [Agentation](https://github.com/benjitaylor/agentation)、[stagewise](https://github.com/stagewise-io/stagewise)、[react-grab](https://github.com/aidenybai/react-grab)、[html-annotate](https://github.com/GasonW/html-annotate)
- 生成式产品：[v0 Design Mode](https://v0.app/docs/design-mode)、[Lovable Preview Toolbar](https://docs.lovable.dev/features/preview-toolbar)、[Claude Code Artifacts](https://code.claude.com/docs/en/artifacts)、[Copilot Plan Review](https://code.visualstudio.com/docs/agents/run/planning)、[Codex #39920](https://github.com/openai/codex/issues/39920)
- DSH 生态：[dsh-annotation](https://github.com/omdsh-dev/dsh-annotation)、[dsh-quote-annotate-pro](https://github.com/zhao-guang-ai/dsh-quote-annotate-pro)、[dsh-visual-edit](https://github.com/Han-1413141/dsh-visual-edit)、[dsh-plannotator](https://github.com/titanwings/dsh-plannotator)、[dsh-review-loop](https://github.com/wuxiangru915/dsh-review-loop)、[dsh-qingagent](https://github.com/void2anything/dsh-qingagent)、[社区目录 1](https://github.com/hacksing/dsh-plugins)、[社区目录 2](https://github.com/kejixiaoliang/awesome-dsh-plugins)
- 基础设施：[W3C Web Annotation](https://www.w3.org/TR/annotation-model/)、[Hypothesis](https://github.com/hypothesis/h)、[Recogito](https://recogito.pelagios.org/)、[Annotator](https://github.com/openannotation/annotator)、[pdf.js](https://github.com/mozilla/pdf.js)、[pdf.js overlay 实践](https://www.nutrient.io/blog/pdfjs-rendering-overlays-react-portals/)、[mammoth](https://github.com/mwilliamson/mammoth.js)、[docxjs](https://github.com/VolodymyrBaydalka/docxjs)、[PPTXjs](https://github.com/meshesha/PPTXjs)、[CriticMarkup](http://criticmarkup.com/spec.php)、[tether-md](https://github.com/tether-md/tether-md)、[pdf-redpen](https://github.com/LeeGyeongPil/pdf-redpen)、[GitHub PR review API](https://docs.github.com/en/rest/pulls/comments)
- 文档评论被 AI 消费：[Claude Docs](https://support.claude.com/en/articles/16923645-get-started-with-claude-docs)、[Gemini in Google Docs](https://www.androidauthority.com/gemini-google-docs-comments-3692242/)、[Google Docs API release notes](https://developers.google.com/workspace/docs/release-notes)、[Figma API](https://www.figma.com/developers/api)

## 10. 不确定项与未验证点

1. **结构化反馈的确切格式**：Plannotator、Claude Artifacts、v0、Lovable 都只说"structured/打包成 prompt"，未公开字段级 schema；本文对它们的"结构化程度"判断基于公开文档描述。
2. **Claude Artifacts 的评论锚点实现**未公开（只知道评论在页面上、可 activate、可 resolve）。
3. **@plannotator/dsh 的反馈细节**（如 Keep planning 时发给 DSH 的具体报文）仅在 README 描述层面，未安装验证（本任务不安装插件）。
4. **DSH 平台约束**（browser overlay 不可注入、prompt 只支持三种 part 等）以并行任务 [dsh-platform.md](./dsh-platform.md) 的一手核验为准；本文 §3.1/§7 引用其结论。
5. star 数、发布时间均截至 2026-12-01；社区目录中的部分条目未逐一打开仓库（只对本文列出的插件核对过 README）。
6. 未覆盖：Figma/Google Docs 的具体 MCP 工具清单、Word/PPT 回写 OOXML 的成熟库选型（属于实现阶段调研）、多用户协作/权限模型（当前 DSH 单用户场景，优先级低）。
