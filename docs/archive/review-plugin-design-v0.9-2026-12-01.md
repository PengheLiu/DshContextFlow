# DSH 交付物审阅插件（Review）· 原型设计

> 版本：v0.9（**M1 第一版已实现并安装** · 命名 dsh-context-flow / 回流）
> 状态：**设计阶段**，未开始实现；待用户确认 §10 的决策点后进入 M1。
> 名称：`dsh-context-flow`（显示名「回流 · Context Flow」）；tagline：**把审阅意见变成上下文，回送到对话。**
> 命名理由：核心是 context 回传（审阅意见 → agent 上下文 → 当前对话）；npm 与 DSH 插件生态查重：`dsh-context-relay`、`dsh-context`、`dsh-echo`、`dsh-marginalia` 已被占用，`dsh-context-flow` 可用且不与它们语义冲突。
> 安装形态：DSH Bundle 插件（v1 以 Client 为主，M4 起加 Host）。
> 命名说明：用"回流"表达"审阅意见变成上下文回到对话"，避开 `dsh-context-relay`（换会话接力）与 official `dsh-experimental-auto-review` 的语义。
> 配套材料：
> - 交互原型（可点击）：[`prototype/review-prototype.html`](../prototype/review-prototype.html)
> - 平台可行性事实清单（带源码证据）：[`research/dsh-platform.md`](../research/dsh-platform.md)
> - 同类产品/既有能力调研：[`research/prior-art.md`](../research/prior-art.md)（124 个外链，含 5.1/5.2 对比表与 JSON 模型建议）

---

## 1. 问题与目标

### 1.1 现状痛点

DSH 交付可给人审阅的产物（md / pdf / docx / pptx / web 页面）之后，用户给修改意见只能：

1. 在对话里用文字描述位置（"第 3 页那个图下面的第二段"）—— 指代模糊、来回确认；
2. 截图 + 手工标记 + 上传 —— 上下文割裂、操作重；
3. 自己动手改文件 —— 但用户要的是"提意见让 agent 改"。

结果：审阅 → 表达 → 等 agent 猜对，反复消耗轮次。

> 调研结论（§3）：DSH 里已有"批注→文本"的社区插件，但**没有任何一个**做到"多格式统一 + 修订后自动重锚 + 审阅状态闭环"。本插件的目标就是补上这三件。

### 1.2 目标

在 DSH 内形成**产物原生的审阅闭环**：

```
agent present 交付产物 → 用户进入「审阅」在产物上原位批注（划词 / 框选 / 写意见）
→ 一键把结构化意见作为一条用户消息送回主对话（agent 立即开始处理）
→ agent 修改并重新交付 → 复审：标记已解决 / 追加新意见
```

### 1.3 非目标（v1 明确不做）

- 多人协作 / 邀请评论 / 审批流；
- 编辑产物本身（PDF 重排、改 pptx），只产出"意见"；
- 版本对比 / diff 视图（由 DSH 已有的 changes-review 承担）；
- 跨会话审阅中心（审阅数据跟随会话）；
- 对**运行中的 web 页面**做 DOM 级批注（平台当前不支持，见 §7.2；v2 用截图批注替代）。

---

## 2. 典型场景

| 场景 | 产物 | 用户动作 | 回传内容 |
|---|---|---|---|
| S1 方案评审 | `report.md` | 划选一段 → "这段结论和 §4 冲突，改成…" | 文件 + 标题路径/行号 + 引用原文 + 意见 + 建议改法 |
| S2 汇报稿 | `deck.pptx`（Host→PDF 预览） | 第 4 页图表上框选 → "同比口径和图例不一致" | 页号 + 区域坐标 + 区域截图 + 意见 |
| S3 合同/报告 | `contract.pdf` | 圈出条款 → "补一条免责说明" | 页码 + 坐标 + 选中文本 + 意见 |
| S4 图片稿 | `cover.png` | 框选区域 → "这里留白太多" | 图片 + 区域坐标 + 意见 |
| S5 网页验收 | 运行中的 web 页面（DSH 内或默认浏览器） | DSH 内：截图后框选；默认浏览器：页面内浮层直接划词/框选 | 截图+区域，或 URL+selector+quote+区域+意见 |

---

## 3. 调研结论

> 完整证据与对比表见 [`research/prior-art.md`](../research/prior-art.md)（同类产品）与 [`research/dsh-platform.md`](../research/dsh-platform.md)（DSH 平台）。

### 3.1 DSH 里已有的、与"审阅"相关的能力（复用/不重复造）

| 现有能力 | 位置 | 和本插件的关系 |
|---|---|---|
| `present` 工具 + 交付卡片 | Host `dsh-tool-present` → Client `dsh-client-ui-deliverables`（turn tail） | 交付"入口"；卡片点击可打开右侧栏预览。**卡片按钮位拿不到文件路径**，v1 不作为主入口 |
| 右侧栏文档预览 | `dsh-client-ui-sidebar-documentpreview`：md/代码/文本、图片、**PDF（pdf.js）**、**Office→Host 转 PDF**、HTML(iframe)、Excel | 本插件的前置入口（工具栏加「审阅」）与渲染参考；审阅面自己控制 DOM 才能做批注层 |
| `message-quotes` 划词引用 | `conversation.chat.text-interaction` | 现有"轻量版"：只把引用块塞进输入框，无结构、无状态。本插件是它的"结构化多意见 + 闭环"升级 |
| `changes-review`（改动文件 diff） | `dsh-client-ui-deliverables` | 代码 diff 审阅已有；v2 可给它的行加批注 |
| `action-cards` | Host `dsh-action-cards` | **最接近的参考实现**："UI 上做结构化决定 → Host 记录 → 下一请求以 notice 给 agent（不唤醒）"。M4 状态回写可借这个模式 |
| `user-questions` | 阻塞式问答 | 可借鉴数据形态，但绑定"挂起的工具调用"，不适合任意时刻提交意见 |

### 3.2 竞品格局：底座齐全，但"多格式 + 版本重锚 + 状态闭环"是空白

**外部最强竞品：Plannotator（15.9k★）**，且已经有 [`@plannotator/dsh`](https://github.com/backnotprop/plannotator/blob/main/apps/dsh-plugin/README.md) 进入 DSH：接管 `exit_plan_mode` 计划审阅、`/plannotator-review|annotate|last` 命令、外部浏览器审阅页、Plan Diff + 版本历史。**但它不覆盖本地 PDF/DOCX/PPTX，且是 out-of-host 体验（弹到浏览器，反馈作为新 turn 到达）。**

**DSH 社区已有 4 个半成品（都只做一块）**：

| 插件 | 覆盖 | 反馈方式 | 缺什么 |
|---|---|---|---|
| `dsh-annotation`（174★） | 助手回复 + 文本/MD/代码预览划词 | 编号协议块进 composer，要求模型按 `Annotation N:` 回复 | PDF/图片；版本重锚；状态 |
| `dsh-quote-annotate-pro`（5★） | 聊天 + docx/pdf/xlsx/MD/代码预览划词 | `【批注 N · 文件 · path:L/p】` 写进 composer | 重锚；状态；非文本场景 |
| `dsh-visual-edit`（1★） | HTML 预览 / 桌面 Browser 元素/区域标注 | 插入 composer + 自动前后视觉对比 | 语义级状态；跨 iframe；PDF/Office |
| `dsh-plannotator`（15★） | Markdown 计划 | 走 DSH plan-review interaction | 通用交付物；跨修订重锚 |

共同模式：**"批注拍平成文本塞进 composer"**，没有持久化审阅对象、没有修订后重锚、没有状态闭环、没有跨格式统一锚点。

**外部产品同样各自为战**：v0/Lovable/Agentation/stagewise 只做 Web DOM；Claude Code Artifacts 只在 HTML/MD 上有"评论 → 会话"回流；Copilot Plan Review 只在计划上有"pending feedback 阻塞批准"；OpenAI Codex [issue #39920](https://github.com/openai/codex/issues/39920) 是"计划行内批注"需求仍未满足的直接证据。

### 3.3 四个空白点 → 我们的答案（差异化定位）

| 空白点 | 现有最好做法 | 本插件 |
|---|---|---|
| B1 审阅结果如何结构化喂回模型 | 全部是"散文编号"，无字段级 schema、无 review 对象 API | **结构化审阅对象（JSON schema 对齐 W3C selector + GitHub PR 评论模型）+ 精简 Markdown 消息双表示**；M4 提供 Host 工具 `context_flow.*` 让模型可读取/标记，而不是只靠一次性文本 |
| B2 一轮修改后锚点如何不失效 | tether-md（MD re-anchor）、Hypothesis（orphan）、pdf-redpen（引文模糊匹配）分别验证了可行性，但无人整合进 AI 闭环 | **三锚并存（内容 quote / 结构 / 几何）+ revision 绑定 + 自动 re-anchor + 显式 stale/orphan 状态**——这是本插件最核心的护城河 |
| B3 多文件类型如何统一 | 各产品只做一种载体 | **统一 `DeliverableRef + Anchor + Comment` 模型 + 每格式 adapter**；先统一 MD/文本/图片/PDF，Office 走"Host 转 PDF 降级接入"，Excel 走单元格地址，web 走截图 |
| B4 审阅状态如何闭环 | html-annotate 回写 resolved（仅 HTML）、Copilot pending 阻塞批准、Plannotator 版本历史 | **状态机 + 发送后批注不清空 + 未解决项跨轮持久化**；模型声明"已处理"、人确认"已解决"两段式；M4 加逐条 notice |

差异化一句话：**Plannotator/社区插件做"一次性的批注文本"，我们做"有版本、能重锚、可闭环的审阅对象"，而且 in-host、覆盖 PDF/Office。**

### 3.4 可复用的工程经验

- **W3C Web Annotation selector 体系**：`TextQuoteSelector`（exact + prefix + suffix）做内容锚、`TextPositionSelector` 做偏移、`RangeSelector` 做范围、结构 selector 兜底；
- **tether-md 三件套**：re-anchor + orphan/needs-review + 人确认；
- **pdf-redpen**：模型引文与原文不一致是常态，必须模糊匹配（去空白/标点/全半角）；
- **GitHub PR review**：`path + line/side + commit + body + in_reply + suggestion` 是被验证过的评论 schema；
- **CriticMarkup / 侧车 JSON**：Markdown 场景两种流派——我们选**侧车 JSON + quote 锚**（干净、可多格式统一），不污染源文件。

## 4. 关键设计决策

| # | 决策 | 结论 | 依据 / 理由 |
|---|---|---|---|
| D1 | 审阅工作台形态 | **覆盖视口的「审阅」工作台**：左侧产物画布 + 右侧意见栏 + 顶部文件条 + 一键"发送并返回对话"。<br/>v1 承载：右侧栏注册 `review` Tab 类型（`dsh-resource://review/...`），打开后可放大/全屏；v2 在平台暴露 View 切换 API 后迁到会话主区域 View（原型即目标形态） | 主区域 View 最原生，但**当前没有"程序化切换会话 View"的公开 API**（`conversation.view` 可注册、`activate()` 只激活 target，不切换 tab 选择）；右侧栏 Tab 的 `openResource` 是稳定 API，覆盖率 100%，且聊天始终在主区域可见，天然满足"回到对话" |
| D2 | 标注模型（统一） | **一个 Mark 承载全部标注能力**：标记形状（高亮/下划线/删除线/矩形/椭圆/箭头/直线/画笔/序号/文字）+ 锚点（文本选区 / 页面区域）+ 可选批注 + 可选「建议改为」+ 状态；标记、批注、建议是同一对象的三个**可选层** | 阅读器（高亮/划线/批注）与截图工具（框/圈/箭头/序号）在数据与交互上合并，避免两套模式、两套 UI、两套消息格式 |
| D3 | 回传方式 | **一条用户消息**（自然语言 + 精确引用 + R 编号），默认**直接发送并唤醒 agent**；可设置"先放入输入框" | 消息即真相（进 session log、可回放/fork）；平台发送链路已确认：`session.prompt(content,'queue')` 会 `agent.followup()` 立即开轮 |
| D4 | 版本模型（核心差异化） | **标注只属于它审阅的那个产物版本**：产物版本（文件 version token）变化 → 旧标注**自动归档为历史版本**，当前版本从空白开始；历史按版本保留（每版 ↔ 该版标注），可查看但只读；**不做跨版本自动重锚**（旧意见漂到新内容上只会误导） | 用户明确要求：产物变化后旧 context 不必继续挂在当前产物上，但要以历史版本形式保留。版本化比"自动重锚"更可靠、更可解释 |
| D5 | 覆盖范围 | **M1：markdown / 纯文本 / 代码**；**M2：图片 + PDF**；**M3/M4：Office（Host 转 PDF 复用 PDF 批注）+ Excel 单元格锚点**；**M5：web/HTML 截图批注**、交付卡片直达、agent 回写状态 | Office 预览本身走 `remote.officeKit.render` → PDF，成本低；web 页面**无法注入 overlay、读不到 URL**（平台限制），只能截图后批注 |
| D6 | 数据与闭环 | **审阅对象是插件持有的一等数据，不是一次性文本**：状态机 `draft → queued → sent → addressed(模型声明) → verified/resolved(人确认)`，另加 `stale / orphan / rejected`；发送后批注**不清空**、未解决项跨轮持久化；v1 存 localStorage，M2.5/M4 迁 Host `storage` + `sessionProjections` + 工具 `context_flow.read/mark` | 竞品通病是"发送即消失、无状态、不可重读"；DSH 有 storage/projection/tool 能力，做这件事成本低于外部产品；"模型自说自话不算解决"，verified 必须人确认 |
| D7 | 实现与打包 | Client 插件手写入口 + esbuild 预打包（`window.__ModuleLoader__.load({id, factory})` lazy-CJS；React 从冻结模块表；pdf.js/markdown 库进包内自包含 chunk，离线无 CDN）；审阅组件与宿主解耦，便于 D1 迁移 | 官方 pdf.js 6.85MB / Excel 5.6MB 的 lazy chunk 已证明可行；第三方库必须自包含 |
| D8 | 差异化边界 | **不重复造预览器、不做外部审阅页、不和 `@plannotator/dsh` 抢计划审阅**：定位"in-host 的产物审阅层"；计划审阅继续交给现有方案，我们负责"交付物（文件/图片/PDF/Office）" | Plannotator 已进 DSH 生态但 out-of-host 且无 PDF/Office；社区插件各自只做一块；空白点就是我们的产品位 |
| D9 | 统一标注内核 | **一套 overlay + 一套手势状态机 + 格式 adapter**：所有标注都渲染在同一个 SVG 覆盖层上（文本标注 = 选区矩形集合，图形标注 = 形状/路径），选区、绘制、选中、移动、删除、撤销走同一套逻辑；每种格式只提供"取文本/取页面尺寸/坐标换算"的 adapter | 统一交互的前提是统一渲染与命中测试；若文本标注和图形标注分属两套实现，必然出现两套气泡、两套状态、两套撤销 |
| D10 | 版本历史 | 存储按 `{version, marks, history[]}` 组织；打开时版本不一致 → 当前标注 moves 到 `history`（最多保留 20 版），新版本空白；发送消息带版本号；历史面板按版本列出该版的标注（只读） | 让"某一版产物 ↔ 那一版的审阅记录"可追溯；历史不参与发送，避免旧意见污染新一轮上下文 |

---

## 5. 交互设计：一套统一的「标注语言」

> 可点击原型：[`prototype/review-prototype.html`](../prototype/review-prototype.html)（双击打开；演示态见 §9）。

### 5.0 心智模型：一个标注 = 标记 + 锚点 + 三层可选内容

阅读器教我们"标记句子"（高亮 / 下划线 / 批注），截图工具教我们"标记区域"（框 / 圈 / 箭头 / 序号 / 画笔）。本插件把它们**合并成一个对象**：

```
                     ┌─ 标记形状：高亮 / 下划线 / 删除线 / 矩形 / 椭圆 / 箭头 / 直线 / 画笔 / 序号 / 文字
                     │
  一个 Mark（标注）─┼─ 锚点：文字选区（字符锚） 或 页面区域（几何锚）
                     │
                     ├─ 批注（可选）：意见正文
                     │
                     ├─ 修改建议（可选）：「建议改为 …」
                     │
                     └─ 状态：草稿 / 已发送 / 已处理 / 已解决 / 已过期
```

三句话：

1. **一支笔、一套颜色、一个气泡、一个索引、一条消息**——不管你在标注文字还是圈一张图；
2. **只标不写 = 重点/圈选；写了意见 = 批注；写了"建议改为" = 修改指令**，三层自由组合，不强制；
3. **标注是对象不是像素**：可选中、改色、改样式、移动、删除、撤销；发送时再"拍平"成消息 + 截图。

### 5.1 工作台布局

![审阅工作台：统一工具栏 + 标注索引](images/prototype-02-review-md.png)

```
┌──────────────────────────────────────────────────────────────────────┐
│ 会话标题            [ 对话 ] [ 审阅 ●N ]              ⟳  ⋯          │
├──────────────────────────────────────────────┬───────────────────────┤
│ 文件条 [report.md ×] [deck.pptx] [＋添加]     │  标注  6 条   [全部][有批注]│
│                                              │  ─────────────────────  │
│   ┌────────────────────────────────────┐      │  R1 ● 批注 · 必改       │
│   │  产物画布（可划词 / 可框选 / 可画） │      │   引用原文…             │
│   │  · 文本标注 = 高亮矩形              │      │   意见…                 │
│   │  · 图形标注 = 矩形/箭头/序号…       │      │  R2 ● 下划线 · 疑问      │
│   │                                    │      │  …                     │
│   └────────────────────────────────────┘      │                        │
│                                              │  [发送 N 条标注 →]      │
│        ┌────────────────────────────────┐     │                        │
│        │ V H U S N │ R O A L P 1 T │ ●●●● │     │                        │
│        └────────────────────────────────┘     │                        │
└──────────────────────────────────────────────┴───────────────────────┘
```

- **顶部统一工具栏（HUD）**：截图工具式的悬浮工具条，12 个工具 + 4 色 + 撤销；阅读时自动收起为「标注」胶囊，`⌘M`/点击展开；
- **右侧标注索引**：按文档顺序列出全部标注，可筛选、点击定位、打开气泡；
- **阅读器浮条**：选中文字后在光标附近浮出，点色即高亮；
- **统一批注气泡**：任何标注（文字/图形）点开都是同一个气泡组件。

### 5.2 统一工具栏（HUD）与手势

| 组 | 工具 | 快捷键 | 手势（选中该工具后） |
|---|---|---|---|
| 选择 | 选择 | `V` | 划词出阅读器浮条；点标注打开气泡；拖拽移动图形（M2 支持缩放） |
| 文本 | 高亮 | `H` | 划选文字 → 立即高亮（当前颜色），0 弹窗 |
| 文本 | 下划线 | `U` | 划选文字 → 立即加下划线 |
| 文本 | 删除线 | `S` | 划选文字 → 立即加删除线 |
| 文本 | 批注 | `N` | 划选文字 → 高亮 + 直接打开批注气泡 |
| 图形 | 矩形 | `R` | 在任意位置拖拽出矩形 |
| 图形 | 椭圆 | `O` | 拖拽圈出区域 |
| 图形 | 箭头 | `A` | 从起点拖到终点（带箭头） |
| 图形 | 直线 | `L` | 拖拽画线 |
| 图形 | 画笔 | `P` | 按住自由绘制 |
| 图形 | 序号 | `1` | 点击放置自动递增序号（1,2,3…，自动带进消息） |
| 图形 | 文字 | `T` | 点击放置文字标注，气泡里编辑内容 |

- **颜色即语义**：黄=重点 / 红=必改 / 蓝=建议 / 绿=已确认；发送时颜色自动映射成消息里的级别（可手改）。
- **同一手势，不同对象**：选好工具后，"划"作用于文字、"拖"作用于区域；不需要先切换"文本模式/图片模式"。
- **通用快捷键**：`⌘/Ctrl+Z` 撤销 · `⌘/Ctrl+Enter` 完成气泡 · `Esc` 关闭气泡 → 回到选择工具 · `Delete` 删除选中标注 · 数字键切换工具（见上表）。

### 5.3 文本标注：阅读器式「0 弹窗」

![划词即出阅读器浮条](images/prototype-03-reader-selection.png)

- 选择模式下**划词** → 光标上方浮出：`4 色圆点 · 下划线 · 删除线 · 批注 · 复制`；
- 点任意颜色 → **立即高亮并关闭浮条**（零弹窗，和 Kindle/Readwise 一样快）；
- 点「批注」→ 高亮 + 打开气泡写意见（可选填"建议改为"）；
- 已有标注：点末尾的编号徽标或右侧索引 → 统一气泡；可在气泡里把"高亮"改"下划线/删除线"，不必重画；
- 支持跨段落选择（记为一组矩形，引用原文进入锚点）。

> 与现有社区插件的差异：它们要求"选中 → 弹输入框 → 写 → 发送"；这里划词即落笔，意见是可选层。

### 5.4 空间标注：截图工具式「对象可编辑」

![同一套工具可直接在页面/幻灯片上画](images/prototype-04-region-drawing.png)

- 任意产物**任意位置**都能画：Markdown 里可以圈一段表格、PDF/Office 页上可以圈图表、图片上可以框细节；
- 矩形 / 椭圆 / 箭头 / 直线 / 画笔 / 序号 / 文字，拖拽即得；选中后可改色、删除；M2 支持移动、缩放、线宽、双击改文字；
- **序号工具**自动编号（1、2、3…），与消息里的条目对应，适合"箭头指三个问题"；
- 发送时把**同一页的所有图形标注合成一张圈选图**（带编号），随消息附图——agent 看到的就是你圈的那张图。

### 5.5 统一批注气泡：一个组件承载所有标注

![统一批注气泡（文字与图形共用）](images/prototype-05-unified-popover.png)

| 区域 | 内容 |
|---|---|
| 头部 | `R3` 编号 · 标注类型 · 状态徽标（待处理/已过期/已解决） |
| 引用 | 文本标注显示引用原文；图形标注显示"第 N 页 · 矩形" |
| 样式 | 文本标注可切：高亮 / 下划线 / 删除线 |
| 意见 | 多行输入（可留空，仅做标记） |
| 建议改为 | 文本标注专有：给 agent 一个可直接替换的文本 |
| 颜色 / 级别 | 4 色 + 必改/建议/疑问（颜色自动带出级别，可覆盖） |
| 操作 | 删除 · 标记已解决 · 完成（`⌘Enter`） |

### 5.6 标注索引（侧栏）

- 按**文档顺序**列出（不是创建时间），每条：编号 + 类型图标 + 颜色点 + 位置 + 摘要 + 状态；
- 筛选：**全部 / 有批注 / 图形 / 未解决**——第二轮复审默认只看"未解决"；
- 点击：正文定位 + 高亮闪烁 + 打开气泡；
- 多文件同批时按文件分组；索引上的状态徽标（待处理/已过期/已解决）让你不用重读全文。

### 5.7 发送：从标注到一条消息

- 按钮只统计**新增 + 已过期需重新提出**的标注；已发送待处理的不重复发送；
- 消息按文件分组，每条标注一行：`R 编号 · 类型 · 级别 · 位置`；文本标注带引用原文；图形标注写"第 N 页区域"并附**合成圈选图**；
- 只高亮/圈选、没写意见的标注**也会发送**，归入"以下段落/区域是我标记的重点"——而不是被丢掉；
- 消息结尾固定要求：逐条以 R 编号回应、不认同说明理由、"最小编辑、不要重写未涉及段落"。

![发送后的消息（文本意见 + 合成圈选图）](images/prototype-07-sent-message.png)

### 5.8 版本与复审（核心差异化）

- **版本绑定**：标注属于打开时的产物版本（文件 content version / 渲染版本）；产物一旦变化，上一版标注自动归档，当前版本从空白开始；
- 头部显示版本 chip（如 `ver-2-ab`）+「历史 N」按钮；历史面板按版本列出该版标注（只读，不参与发送）；
- 版本变化触发点：重新打开审阅、点头部 `⟳` 检查更新；
- 发送消息带版本号：`我审阅了 report.md（版本 ver-2-ab）…`，agent 知道改的是哪一版；
- 状态机：`草稿 → 已发送`（M1）；M2.5 补 `已处理 / 已解决 / 不采纳`；
- 旧版本的"已解决/待处理"状态随版本一起归档，不在新版本上重复发送。

### 5.9 快捷键（M1 目标）

| 键 | 作用 |
|---|---|
| `V` | 选择工具 |
| `H` `U` `S` `N` | 高亮 / 下划线 / 删除线 / 批注 |
| `R` `O` `A` `L` `P` `1` `T` | 矩形 / 椭圆 / 箭头 / 直线 / 画笔 / 序号 / 文字 |
| `⌘/Ctrl+Z` | 撤销 |
| `⌘/Ctrl+Enter` | 完成批注气泡 |
| `Esc` | 关闭气泡 / 回到选择工具 |
| `Delete` | 删除选中的标注 |
| `⌘M`（规划） | 收起 / 展开工具栏 |
| `F7` / `Tab`（规划） | 逐条过审 / 跳到下一条标注 |

### 5.10 设计原则与「惊喜点」

**原则**

1. **一支笔**：所有标注共用一个工具栏、一套颜色、一个气泡、一个索引、一条消息；
2. **标记 ≠ 意见**：标注可以只是重点或圈选，写不写意见由你决定；
3. **手势即对象**：划/拖即落笔，之后可改色、改样式、删除（不是一次性像素）；
4. **阅读不打断**：选择模式划词出浮条，点色即落；工具栏可收起；
5. **统一坐标**：文本标注=选区矩形，图形标注=几何形状，都渲染在同一 overlay 层，走同一套命中/撤销；
6. **输出即所见**：文本给引用、图形给合成圈选图，agent 看到的就是你看到的；
7. **闭环优先**：状态、重锚、未解决项跨轮保留，是"审阅系统"与"批注工具"的分界。

**惊喜点**

- 划词即高亮，点色即落，0 弹窗；
- Markdown 里也能直接画框圈表格（不是只有图片才能标注）；
- 序号自动编号并自动进入消息，箭头指的三个问题 agent 能逐条对应；
- 同一个气泡里把"高亮"改成"删除线"，不用重画；
- 发送自动合成圈选图，agent 所见即所圈；
- 复审时"已过期"标注显式标黄——竞品要么假装还在、要么直接丢弃；
- 颜色即语义：红=必改 / 蓝=建议 / 黄=重点 / 绿=已确认，消息里的级别自动对应。

### 5.11 能力清单（速查）

| 类别 | 能力 | 版本 |
|---|---|---|
| 入口 | 预览工具栏「审阅」；Tab 右键菜单 | M1 |
| 入口 | 工作台内「＋ 添加文件」多文件同批 | M2 |
| 入口 | 交付卡片「审阅」；输入框"待审阅"提示条 | M6 |
| 产物 | Markdown / 纯文本 / 代码：渲染 + 文本标注 + 页内图形标注 | M1 |
| 产物 | 图片：缩放平移 + 图形标注 | M1 |
| 产物 | PDF：pdf.js 文本层 + 文本标注 + 区域标注 | M2 |
| 产物 | Office（docx/pptx/xlsx）：Host 转 PDF 后复用；Excel 单元格地址 | M4 |
| 产物 | web/HTML：DSH 内打开 → 截图批注 | M2 |
| 产物 | web 开发（默认浏览器）：页面内嵌 SDK（agent 可改的产物）→ 页面内直接批注 | M3 |
| 产物 | web 开发：**逐页审阅 + 页面清单 + 覆盖率 + 本页通过** | M3 |
| 产物 | 默认浏览器任意页面：书签小工具注入 SDK（无源码站点） | M3 |
| 产物 | 第三方页面兜底：截图拖进 DSH 批注 / 复制文本 | M2 |
| 对齐 | **Web 与文件同一套能力**：12 工具 / 4 色 / 文本+空间标注 / 统一气泡（级别·建议改为·样式）/ 索引筛选 / 撤销 | M3 |
| 对齐 | **统一 Review Unit 模型**：文件与页面都有清单 + 覆盖率 + 本单元通过 + 状态机 + 按单元分组消息 | M3 |
| 对齐 | Web 端「标注模式」：进入后快捷键与文件端一致，退出后不抢页面快捷键 | M3 |
| 发送 | web 审阅消息按页面分组（route + selector + quote），发送到当前会话 | M3 |
| 标注 | 文本：高亮 / 下划线 / 删除线 / 批注 | M1 |
| 标注 | 图形：矩形 / 椭圆 / 箭头 / 直线 / 画笔 / 序号 / 文字 | M1 |
| 标注 | 颜色语义（4 色）+ 级别（必改/建议/疑问）+「建议改为」 | M1 |
| 标注 | 图形选中后改色 / 删除；移动 / 缩放 / 线宽（M2） | M1/M2 |
| 标注 | 统一批注气泡；文本标注样式互换 | M1 |
| 标注 | 标注索引 + 筛选（全部/有批注/图形/未解决） | M1 |
| 发送 | 文本引用 + 图形合成圈选图 + R 编号 + 逐条回应要求 | M1（合成图 M2） |
| 版本 | **标注绑定文件版本；产物变化 → 旧标注归档历史版本（最近 20 版），新版本从空白开始；历史面板按版本查看** | M1 |
| 版本 | 发送消息带版本号；历史只读、不参与发送 | M1 |
| 锚点 | 三锚 + revision 绑定 + 自动 re-anchor + stale/orphan | M2.5 |
| 闭环 | 状态机 + 发送不清空 + 已解决/重新提出/不采纳 + 上轮编号 | M2.5 |
| 闭环 | Host 工具 `context_flow.read/mark`（模型回读/声明） | M5 |
| 通用 | 会话内持久化、深浅色主题、中英文案、离线、快捷键 | M1 |
| 规划 | 可选 Vite/Next 自动注入插件、minimap 密度条、F7 逐条过审、Tab 跳转、批量已解决、径向菜单 | M6 |

### 5.12 明确不做（v1）

- 多人协作 / 邀请评论 / 审批流；
- 编辑产物本身（只标注）；
- 跨会话审阅中心；
- live web DOM 批注（平台不支持，用截图）；
- 扫描件 PDF 的无文本标注（只有区域标注）；
- Excel 单元格级批注（M3 走单元格地址，先不做画布标注）。

## 6. 回传给模型的消息格式

### 6.1 设计原则

1. 人类可读：对话里就是一条正常消息；
2. 精确定位：文件 + 位置 + 引用原文 / 页区域，agent 能 `read` 到确切位置；
3. 可逐条执行：R1…Rn 稳定编号，agent 可逐条回复"R1 已改 / R3 不认同"；
4. 省 token：不塞 JSON；图形标注不写坐标路径，直接给"合成圈选图 + 一句话";
5. 保留"无意见标注"：只高亮/圈选、没写字的标注也要告诉 agent"这些是重点/问题区域"，不能丢；
6. **要求模型逐条回应**（"R1 已改 / R3 不认同，因为…"），并明确"最小编辑、不要重写未涉及的段落"——这是锚点能持续有效的前提。

### 6.2 消息样例（文本标注 + 图形标注 + 仅高亮）

````markdown
我审阅了本轮交付物，标记了 4 处。请逐条处理；不认同的请说明理由，改完重新交付。

【report.md】
R1 · 批注 · 必改 · §2 方案概述（约第 18–20 行）
引用：
> 我们把缓存层放在网关后面，命中率预计 90% 以上。
意见：这里的 90% 和 §4 的压测结论冲突，而且没有说明失效策略。
建议改为：我们把缓存层放在网关后面，命中率按 §4 压测取 62%，失效策略见下。

R2 · 下划线 · 疑问 · 第 3 节「成本估算」
引用：
> 预计每月 3.2 万元。
意见：这个数含不含对象存储的流量费？口径写清楚。

【deck.pptx】
R3 · 椭圆 · 建议 · 第 4 页（渲染 PDF 第 4 页）图表区域
意见：同比口径和图例不一致，请统一成"同比 2025Q3"。
R4 · 箭头 · 第 4 页（序号 1）图例区域
意见：图例这里也要同步改。

附图：deck-圈选图.png（第 4 页所有图形标注的合成图，带编号 R3/R4）

【仅标记、未写意见】
report.md：第 4 节「压测结论」最后一段被高亮——请保持这版表述，别再改。

处理要求：逐条以 R 编号回应；不认同的说明理由；最小编辑，保留未涉及的段落。改完重新 present 交付。
````

### 6.3 图形标注与附图

- **合成圈选图**：同一页（或同一图片）上的所有图形标注渲染到该页截图/渲染图上（带 R 编号或序号），作为一条图片消息发送；`PromptContentPart.image`（base64）已确认支持；
- 文本标注**不附图**（引用原文已足够定位）；图片/PDF/Office 的图形标注默认附图；
- 若当前模型不支持图片输入（Host 返回 `MODEL_DOES_NOT_SUPPORT_IMAGES`），降级为：页号 + 图形类型 + 标注顺序 + 区域文字（PDF 文本层可提取）+ 归一化坐标；
- 附图命名：`<文件名>-圈选图.png`，消息里注明编号对应关系。

### 6.4 与 DSH 机制的关系

- 普通 `user/message` 进入会话日志 → 可回放、fork、被后续轮引用；
- 不新增自定义 Session 事件类型（兼容性要求）；
- v2 状态回写走 Host storage + 工具，不污染 session log。

---

## 7. 技术方案（已按平台调研校正）

### 7.1 扩展点选型（每条都有源码证据）

| 能力 | 采用方案 | 证据 / 风险 |
|---|---|---|
| 审阅入口（预览工具栏） | `sidebar.right.tab.document.actions`（list, session）；owner props 含 `absolutePath` | `dsh-client-ui-sidebar-documentpreview/src/client/document/contract.ts:66-76` |
| 审阅窗口 | 注册 Tab 类型：`ctx.sidebarRightTabs.register({id, kind:'review', patterns:['dsh-resource://review/**'], priority:'extension', title})` + body 注册到 `sidebar.right.pane.tab`（key=id）；用 `ctx.sidebarRight.openResource(reviewAddress)` 打开 | `sidebar-right` 两段式注册（见 dsh-platform §2.3）；Tab 支持放大/全屏/拆分/浮动，空间不够时用户可全屏 |
| 审阅 UI | React 组件（会话作用域 slot，天然拿到 `sessionId/useSession/inputActions` 等） | `slots.md` |
| 读文件 | `ctx.remote.workspaceFiles.read/readBytes(sessionId, path)` | `dsh-api-workspace-files` |
| Office 预览 | `remote.officeKit.render(sessionId, path, priority)` → PDF bytes → pdf.js | `dsh-office-kit` README；本机已装 `libreoffice-kit-darwin-arm64` |
| 发送消息 | `ctx.sessions.using(sessionId, {source}, ref => ref.binding.session.prompt([{type:'text',text}], 'queue'))` → Host `agent.followup()` 立即开轮 | `dsh-api-session-controller` `commands.ts:321-387` |
| 放入输入框 | `inputActions.setDraft(text)`（不覆盖已有草稿） | `dsh-client-ui-conversation` `contract/input.ts:264-293` |
| 主题/文案 | `--dsw-alias-*` token + `ctx.locale`（zh/en） | practices / host-plugin 要求 |
| 打包 | `dsh.client={platform:'web'}`；`client.js` 为 `window.__ModuleLoader__.load({id, factory(require){...}})`；React 从模块表；pdf.js/markdown 打包成自包含 lazy chunk | 官方 `client.pdf.js` 6.85MB 先例；构建方式需自建（esbuild），属**已知风险**之一 |

### 7.2 Web 产物：DSH 内置浏览器 vs 默认浏览器

#### 7.2.1 在 DSH 内置浏览器里：只能截图批注

- Web 为跨源 `<iframe>`（sandbox），Desktop 为 Electron `<webview>`；宿主 bridge 只有 `acquire/release/onOpenRequested`，**没有注入 JS / 读 DOM / 截图的公开 API**；`openTabs` 只暴露 `{sessionId,tabId,kind,contentId}`，**不含 URL**；
- HTML 文件预览同样在 sandbox iframe 里，插件无法叠层；
- 因此在 DSH 内打开 web/HTML 时，v1 方案是"**截图 → 批注截图**"：agent（或用户）先产出截图文件并 `present`，用户在截图上框选批注；
- 若未来 DSH 给 browser tab 加 overlay/capture API，可再升级为 live 批注。

#### 7.2.2 在默认浏览器打开：可以生效，前提是"注入 + 回传"两件事

插件本身只运行在 DSH 页面里，**无法隔空作用于系统浏览器的标签页**（那是用户浏览器进程，插件没有注入、读取、截图权限）。要让它生效，需要把"标注层"送进那个页面，并给它一条回传 DSH 的通道。两条都已确认可行：

**A. 回传通道：Host 插件自建 bridge（平台已具备）**

| 能力 | 平台事实 | 用途 |
|---|---|---|
| 注册自有 HTTP 路由 | `ctx.webServer.register({ kind:'prefix'|'exact', path, handler })`；webserver README 明确"**无服务器级鉴权与 Origin 策略，路由 owner 自管**" | 提供 `/artifact-review/*` 的 pairing / 标注上报 / 状态查询接口，自己实现 token + CORS |
| WebSocket / 长连接 | `ctx.webServer.registerUpgrade({ path, handler })`（`experimental-inspector` 已用作 CDP 通道） | 页面 ↔ DSH 实时同步（已连接/已发送/agent 处理状态/覆盖率） |
| Host 向会话注入 user message | `ctx.agents.get(sessionId)` → `agent.followup(createUserMessage({ content, source }))`（`dsh-command-goal` 同款） | 页面点"发送到当前对话"→ **直接在当前会话开一轮**（已确认的产品决策：回到当前对话，不是队列），DSH 窗口在后台也生效 |
| 本机 loopback 服务 | Desktop 实测监听 `127.0.0.1:50107`（`dsh-host-webserver`） | 默认浏览器页面可访问；只在本机，不暴露到网络 |

bridge 设计要点：一次性 pairing token（在 DSH 里点「在浏览器中审阅」时生成，进 URL fragment / SDK 配置）→ 校验 token + 允许的 Origin（localhost / 127.0.0.1 任意端口）+ 短期 TTL → 标注批量上报 → 合并成 §6 的消息 → `followup`；审阅结束/会话关闭即撤销 token。

**B. 注入方式（已确认不做浏览器扩展）**

| 方式 | 适用页面 | 体验 | 局限 |
|---|---|---|---|
| **① 页面内嵌 SDK**（推荐） | agent 自己生成/可修改的 web 产物（本地 dev server、静态站、Vite/Next 项目） | agent 在产物里加一行 `<script src=".../review-sdk.js?token=...">`（dev-only，或把 SDK 文件写进项目同源加载）→ 打开即出现「审阅中 · 已连接 DSH」浮层 | 只对"能改源码"的页面有效；token 进页面源码，仅限本机开发场景 |
| **② 开发插件（可选增强）** | 工程化项目 | 提供 Vite/Next 的小插件，dev 时自动注入 SDK，生产不打包 | 需要按框架适配，后置可选 |
| **③ 书签小工具（bookmarklet）** | 任意页面（含部署站点/无源码） | DSH 里复制「审阅书签」→ 拖到书签栏 → 在目标页面点一下 → 注入 SDK | 严格 CSP 页面可能拦截；换页面需点一次 |
| **④ 不注入的兜底** | 任意页面 | 用户截图 → 拖进 DSH 在截图上批注；或复制页面选区到 DSH | 无 DOM 锚点，只有截图像素/文本 |

**C. web 页面里的锚点比 PDF 还准**：SDK 在页面里能直接拿到文本选区 + DOM 结构，因此锚点 = `URL/route + quote + prefix/suffix` + `CSS selector / 元素路径` + 区域坐标，agent 改源码时可精确定位；重锚时按 selector + quote 匹配，页面结构变化则退化为 quote 匹配并标 stale。

**D. 页面 → DSH 的一次完整流程**

```
DSH 里点「在浏览器中审阅」→ 生成 pairing token + 注入片段/书签
        ↓
默认浏览器打开产物 → 浮层「审阅中 · 已连接 DSH」→ 逐页划词/画框/写意见
        ↓
页面/DSH 任一侧点「发送到当前对话」→ bridge 校验 → Host `agent.followup(...)`
        ↓
当前会话收到按页面分组的 R 编号消息并开始修改（DSH 在后台也生效）
        ↓
agent 改完 → 刷新/HMR → SDK 自动重锚，页面清单里标出"待复审/已过期"
```

**E. 已知限制**：HTTPS 部署页访问 `http://127.0.0.1` 属于本地网络访问（Chrome 可能提示/限制），需实测；严格 CSP 页面拦注入（书签可能失效）；token 泄露即本机会话被写入（用一次性 + TTL + Origin 白名单缓解）。

#### 7.2.3 Web 开发场景：逐页审阅 + 覆盖率

Web 开发往往不是"审一个页面"，而是"把这套站的每个页面都过一遍"。因此 web 审阅的一等对象不是单个产物文件，而是**页面清单（page inventory）+ 覆盖率**。

**核心对象**

| 对象 | 字段 | 说明 |
|---|---|---|
| Web Review Session | `id/token/baseUrl/sessionId/status` | 绑定当前 DSH 会话 + 一个 base URL（如 `http://localhost:3000`） |
| Page | `route/url/name/status/修订标识` | 状态：`未开始 / 审阅中 / 已通过 / 有意见 / 待复审` |
| Annotation | 统一 Mark + `route + selector + quote + rect` | 同一套 §5 标注语言，锚点扩展 DOM selector |

**页面清单怎么来（三层结合）**

1. **agent 枚举**（主）：agent 读源码/路由配置，调用 `web_review_start({ baseUrl, pages:[{path,name?}] })` 传入清单（它读源码最准）；
2. **访问自动发现**：用户在浏览器里访问到的同源页面自动加入清单（标记"新发现"）；
3. **手动补充**：DSH 面板里加一条 route。

覆盖率 = `已审（通过 or 有意见）/ 总数`，页面内浮层与 DSH 面板都实时显示（`已审 3/4 页`）。

**逐页审阅流程**

1. DSH 创建 session，生成：① 注入片段（agent 加进 dev 项目的 index.html / layout）② 审阅入口 ③ 页面清单；
2. 用户在默认浏览器逐页打开：SPA 路由切换或整页刷新都可以（SDK 监听 `pushState/replaceState/popstate/hashchange`，每页标注独立存储，切换不丢）；
3. 每页：划词高亮/批注、框选/箭头、写意见 → 点「本页通过 ✓」或直接留意见（自动标"有意见"）；
4. 任意时刻点「发送到当前对话」：**按页面分组**的一条消息（见下），未审页面只列清单；
5. agent 改源码 → HMR/刷新 → SDK 自动重连 + 重锚；页面清单里出现"待复审"，第二轮只发未解决项；
6. 全部页面通过 → 审阅完成，session 关闭、token 撤销。

**页面内 UI（SDK，Shadow DOM）**

- 右下角浮层：连接状态 + `已审 x/y 页 · 全部 n 条` +「发送到当前对话」；
- 底部统一 HUD：与 in-host 完全一致的 12 工具 + 4 色；
- 抽屉两个 tab：
  - **本页**：本页标注列表 + 「本页通过 ✓」；
  - **页面清单**：`/`、`/pricing`、`/dashboard`… 每行 route + 状态 chip + 意见数，点击跳转（`location.assign`，dev 下可接受）；
- 锚点展示：每条标注显示 `selector: .price-grid > .price.hot`，方便 agent 直接定位源码；
- 断线/过期提示条：重连 + 重新复制入口。

**DSH 侧面板（与 in-host 审阅工作台复用）**

- 覆盖率进度条 + 页面 chip 列表（通过/有意见/未审）；
- 标注聚合（按页面分组、按状态筛选）；
- 「在浏览器中打开审阅」按钮（Host 用系统默认浏览器打开 base URL）；
- 「发送本轮意见（n 条）→ 当前对话」；
- 自定义工具视图（`tool.call.toolview` key=`web_review_start`）：展示注入片段（复制）、页面清单、入口按钮。

**消息格式（按页面分组）**

````markdown
我审阅了 http://localhost:3000 的 3/4 个页面，共 2 条意见。请逐条处理，改完我会按页复审。

【/pricing】定价 · 有意见
R1 · 批注 · 必改 · page > h1（引用「按用量付费，」）
意见：标题太长，移动端会换行，改成两行短句。
R2 · 框选 · .price-grid > .price.hot
意见：主推套餐和顶部文案不一致，统一成 Growth。

【/dashboard】仪表盘 · 已通过（无意见）

未审页面：/settings

处理完请重新交付；未通过的页面我会继续审。
````

- 页面分组之间用 `【route】页面名 · 状态` 标头；未审页面单独列出，避免 agent 以为全覆盖；
- 默认**不附截图**（web 有 selector + quote，比像素更准）；需要时可手动截图附上；
- 图形标注用元素 selector 表达（`elementFromPoint` 取目标元素），agent 无需看图就能定位组件。

**与 HMR / 迭代的配合**

- 页面 reload/HMR 后 SDK 从 sessionStorage 恢复 token 与本地标注，重连 bridge；
- 选择器失效 → 用 quote 重锚 → 仍失败标 `stale`，页面清单显示"待复审"；
- agent 改动期间用户继续审别的页面：互不阻塞（bridge 异步）。

**原型**：[`prototype/external-browser-review.html`](../prototype/external-browser-review.html)（`#demo` 看逐页清单/覆盖率；`#sent` 看按页面分组的消息）——模拟 dev server 四个页面、路由切换、页面清单、覆盖率、本页通过、发送到当前对话。

![默认浏览器里逐页审阅：页面清单与覆盖率](images/prototype-08-external-browser.png)

![发送后：按页面分组的意见回到 DSH](images/prototype-09-external-browser-sent.png)

#### 7.2.4 Web 与文件：能力对齐（Host Parity）

**统一抽象：Review Unit（审阅单元）**

一次 Review Session 由若干 Review Unit 组成，文件与页面只是不同 kind：

| kind | 单元 | 清单 | 覆盖率 |
|---|---|---|---|
| `file` | 一个交付文件（md/pdf/docx/image…） | 文件清单 | 已审文件 / 总文件 |
| `webpage` | 一个页面/路由（`/pricing`…） | 页面清单 | 已审页面 / 总页面 |

- 两种 unit 有相同的状态：`未开始 / 审阅中 / 已通过 / 有意见 / 待复审`；
- 两种 unit 的标注都是同一套 Mark（§5）；
- 发送消息按 unit 分组，未审 unit 明确列出；
- 覆盖率、清单、本单元通过，两端都提供（文件从 M3 起补上"文件清单 + 覆盖率"，与 web 对齐）。

**能力对齐矩阵**

| 能力 | 文件（DSH 内） | Web（默认浏览器 SDK） |
|---|---|---|
| 12 工具 HUD（高亮/下划线/删除线/批注/矩形/椭圆/箭头/直线/画笔/序号/文字/选择） | ✅ | ✅ |
| 4 色语义（黄重点/红必改/蓝建议/绿已确认） | ✅ | ✅ |
| 文本标注 + 空间标注 | ✅ | ✅ |
| 统一批注气泡（级别 / 建议改为 / 样式切换 / 状态） | ✅ | ✅ |
| 标注索引 + 筛选（全部 / 有批注 / 图形 / 未解决） | ✅ | ✅ |
| 撤销 / 重做 | ✅ | ✅ |
| 清单 + 覆盖率 + 本单元通过 | ✅（文件清单） | ✅（页面清单） |
| 多单元同批 + 按单元分组的消息 | ✅ | ✅ |
| 状态机（草稿/已发送/已处理/已解决/已过期） | ✅ | ✅ |
| 自动重锚 | ✅ quote + 行/页 + revision | ✅ selector + quote + route |
| 发送到当前对话（DSH 后台也生效） | ✅ | ✅ |
| 键盘快捷键 | ✅ 直接生效 | ⚠️ 需进入「标注模式」避免抢页面快捷键 |
| 区域标注的视觉材料 | ✅ 合成圈选图 | ⚠️ 默认不附图，用 selector（可选手动截图） |

**刻意保留的合理差异（不是不对齐，而是载体差异）**

1. **锚点 adapter**：文件 = `quote + 行/页 + rect + revision`；Web = `route + CSS selector + quote + rect`。两者都同时保存内容锚与结构锚，重锚算法共用。
2. **图形标注的序列化**：文件把图形合成一张图给 agent 看像素；Web 给 selector 让 agent 直接看源码——**同一种能力，不同的"给 agent 看的形式"**，web 反而更精确。若用户需要，可加"附截图"选项。
3. **快捷键激活**：文件审阅里单键快捷键直接生效；Web 页面里单键会抢占站点自身快捷键，因此 SDK 提供**标注模式**（点 HUD 任意工具 / `⌥M` 进入，`Esc` 退出），进入后快捷键与文件端一致。
4. **入口与承载**：文件从右侧栏预览工具栏进入 DSH 审阅工作台；Web 从 DSH web 面板/工具卡片/书签进入页面内 Shadow DOM 浮层。窗口不同，控件相同。
5. **返回对话**：文件点"发送并返回"关闭工作台；Web 点"发送到当前对话"后页面保持原位（你可以继续审下一页），DSH 会话已收到消息——两端都是"一键回当前对话"。

**共享内核契约（实现层面对齐的关键）**

```
markup-kernel（一份代码，两端宿主）
├── MarkStore          标注数据 + 撤销栈 + 状态机
├── ToolController     12 工具状态机 + 手势（文字选区 / 区域拖拽）
├── MarkRenderer       文本标注（矩形/下划线/删除线）+ 形状标注
├── NotePopover        统一批注气泡（级别/建议/样式/状态）
├── MarkupIndex        索引 + 筛选 + 定位
└── MessageComposer    按 unit 分组成消息
        ▲                    ▲
        │                    │
   file-host            web-host（SDK）
   AnchorAdapter        AnchorAdapter
   （quote/行/页/rect）  （route/selector/quote/rect）
```

对齐不是复制两份 UI，而是**同一内核 + 两个宿主适配器**；新增能力（比如新增一种图形工具、新的状态）只改内核，两端同时获得。

**原型**：两端已对齐到同一套能力。

- Web 端：[`prototype/external-browser-review.html`](../prototype/external-browser-review.html)（`#demo` 看 12 工具 + 页面清单/覆盖率；`#round2` 看待处理/已过期状态；`#sent` 看按页面分组消息）；
- 文件端：[`prototype/review-prototype.html`](../prototype/review-prototype.html)（同步补上了**文件清单 + `已审 x/y 文件` + 本文件通过**、12 工具、统一气泡、筛选、撤销栈、状态机；`#demo`/`#round2`/`#sent` 对应同样三种状态）。

![Web 端与文件端同一套能力](images/prototype-08-external-browser.png)

![Web 端按页面分组的消息与状态](images/prototype-09-external-browser-sent.png)

### 7.3 组件架构

```
dsh-plugin-review（Bundle）
├── package.json           dsh.bundle.patch + dsh.client{platform:web} + exports["./client"]
├── cordis.patch.yml       Host 行（v1 可只保留一个空 Host 行/占位）+ Client 行
├── client.js              入口：window.__ModuleLoader__.load(...)（构建产物）
├── lib/                   review 组件 + 渲染器 + 锚点 + store（构建产物）
├── chunks/client.pdf.js   pdf.js 自包含 lazy chunk
├── locale/{zh,en}.json
└── docs/DETAIL.md + icon.svg（插件市场展示要求）
```

v1 Host 侧几乎为空（或者只提供一个同源 HTTP 路由做"截图/导出"辅助，按需）；v2 增加：
- `defineDomain` 存审阅单/意见（table: batches / comments）；
- `sessionProjections.register({key:'review', wire:{view}})` 给 Client 提供"本轮交付物 + 审阅状态"；
- 工具 `review.list / review.mark_addressed`，供 agent 读取结构化数据并回写状态。

### 7.4 数据模型（对齐 W3C selector + GitHub PR 评论模型）

```jsonc
{
  "id": "ann_01H...",                 // 稳定 ID，人机共用；消息里显示为 R1/R2
  "deliverable": {
    "path": "reports/q3.docx",        // 会话文件系统路径
    "kind": "docx",                   // md | text | code | pdf | docx | pptx | xlsx | image | html | web
    "revision": "sha256:...",         // 内容 hash / 交付版本；重锚依据
    "preview": { "renderer": "pdf", "source": "office-kit" }  // 实际预览形态
  },
  "anchor": {
    "text":  { "exact": "...", "prefix": "...", "suffix": "..." },        // 主锚（内容）
    "structure": { "line": 42, "headingPath": ["2. 方案概述"], "page": 3,
                   "paragraph": 7, "slide": 2, "cell": "Sheet1!B2:D7",
                   "css": "#main > p:nth-child(2)" },                     // 结构锚（可空）
    "geometry": { "page": 3, "rects": [{ "x": 0.12, "y": 0.34, "w": 0.3, "h": 0.08 }] } // 区域批注
  },
  "mark": {                           // 标记形状（统一标注模型）
    "tool": "highlight",              // highlight|underline|strike|note|rect|ellipse|arrow|line|pen|number|text
    "color": "yellow",                // yellow(重点) | red(必改) | blue(建议) | green(已确认)
    "style": { "strokeWidth": 2, "text": "..." }   // 图形/文字标注的可选样式与文字
  },
  "intent": "replace",                // comment | replace | delete | insert | mark-only
  "severity": "blocking",             // blocking(must) | major(suggest) | minor | question
  "body": "这里口径和上一版不一致，请改成 2025 口径",
  "proposal": "…替换文本（可选，来自「建议改为」）",
  "author": { "kind": "human", "id": "local-user" },
  "status": "queued",                 // draft | queued | sent | addressed | verified | rejected | stale | orphan
  "round": 2,
  "thread": [{ "author": "agent", "body": "已按 R3 修改，见 revision …" }]
}
```

- 存储：v1 `localStorage["dsh.artifact-review.v1.<sessionId>"]`；M2.5/M4 迁 Host `defineDomain`（见 §7.1/§7.3），并注册 `sessionProjections` 把"本轮交付物 + 未解决意见数"投影给 Client。
- 同一份数据同时驱动 **UI 渲染** 与 **发给模型的消息**，避免"消息里一份、插件里一份"。

### 7.5 版本绑定与锚点

**版本检测**：`remote.workspaceFiles.read` 的返回带文件 `version`；打开审阅 / 点 ⟳ 时读取并与存储版本比较：

```
localStorage[file] = { schema:2, version, marks, updatedAt, history:[{version, savedAt, marks}] }
打开/刷新时：
  ├─ 存储版本 == 当前版本 → 载入 marks（本版标注）
  └─ 存储版本 != 当前版本 → 当前 marks 归档进 history（最近 20 版）
                             → 新版本 marks = []，提示"上一版 N 条已归档"
```

- 跨版本**不做自动重锚**：历史标注只以"历史版本 + 标注列表"呈现，不叠到新内容上；
- 同一版本内锚点仍用 `quote + prefix/suffix`（文本）、`selector/页/rect`（图形）定位；
- 强约束：**锚点由插件在原文上产生，不依赖模型复述**；模型只负责引用与修改；
- 历史查看：版本 chip +「历史」面板，按版本列出该版的引用/意见/建议（只读）。

### 7.6 发送实现细节

- 会话作用域组件内调用 `ctx.sessions.using(sessionId, {source: 'review-plugin'}, ...)`；
  - `source` 是声明合并的字符串表，第三方 key 的**运行期校验未验证** → 实现时先用现有 source 或验证通过后再用自定义 key；
- `mode:'queue'`：空闲时立即开轮；运行中排队到当前轮后，符合"继续工作"语义；
- 图片：`{type:'image', mediaType:'image/png', data: base64, name:'R3-region.png'}`（图形标注的合成圈选图）；
- 失败路径：保留意见与批次，提示可重试；不产生半截消息。

### 7.7 渲染策略：统一 overlay 层

所有标注都渲染在产物上方**同一个 SVG 覆盖层**里（`position:absolute; inset:0`）：

| 标注 | 存储 | 渲染 |
|---|---|---|
| 文本（高亮/下划线/删除线/批注） | 选区 → 一组归一化矩形 + 引用原文 | 覆盖层里的若干 `<rect>`（高亮=半透明填充；下划线/删除线=线） |
| 图形（矩形/椭圆/箭头/直线/画笔/序号/文字） | 归一化 `{x,y,w,h}` 或点序列 | 覆盖层里的对应 SVG 形状 |
| 图形选中/命中 | 同一份数据 | SVG 形状自带命中测试（`pointer-events`） |

好处：渲染、命中、撤销、导出（合成圈选图）、重锚全部走同一套逻辑；文本标注不修改产物 DOM（不破坏选择/复制/预览刷新）。

| 格式 | 底层内容来源 | 备注 |
|---|---|---|
| md / 纯文本 / 代码 | 自渲染（markdown-it/marked）+ 选区矩形换算 | 代码可用简单高亮 |
| 图片 | `readBytes` → Blob URL → `<img>` | 缩放/平移；图形标注 |
| PDF | **pdf.js**（包内 lazy chunk）：canvas + TextLayer | 文本标注 + 图形标注 |
| Office | `remote.officeKit.render` → PDF bytes → 复用 PDF | docx/pptx/xlsx 全覆盖 |
| web / HTML | v2：截图当图片批注 | 见 §7.2 |

### 7.8 已知风险与待验证项

| 风险 | 影响 | 处理 |
|---|---|---|
| 第三方库打包进 `__ModuleLoader__` factory 的构建方式无现成配置 | M2 pdf.js 工作量大 | 先做 M1（无 pdf.js）；用 esbuild 试打包，参考 documentpreview 的 chunk 形式 |
| `conversation.view` 程序化切换无公开 API | 决定 v1 用右侧栏 Tab 承载 | v1 用 sidebar tab；v2 若平台补 API 再迁主区域 |
| 交付卡片入口拿不到文件路径 | 无法从卡片直接审阅 | v2 用 Host 投影给 Client 提供"本轮交付物列表" |
| `ctx.sessions.using` 的 `source` 第三方 key 运行期是否接受未验证 | 发送链路 | 实现时验证；必要时用现有 key 或 `inputActions.setDraft+submit` 兜底 |
| 当前模型不支持图片输入 | 区域批注附图降级 | 发送前探测，失败降级为文字 + 坐标 + 区域文本 |
| 模型对"第 N 页"的 PDF 页与 docx 源码位置对应关系不直观 | Office 批注定位 | 消息中同时给"引用原文 + 渲染页号"，让 agent 以原文为准 |
| 审阅 UI 在右侧栏窄宽度下的可用性 | 体验 | 自适应布局 + 引导全屏；M1 先在窄栏验证可用性 |

---

## 8. 版本规划

| 里程碑 | 内容 | 验收标准 |
|---|---|---|
| **M0 原型对齐（当前）** | 本文档 + 统一标注交互原型 + 平台/竞品调研 | 用户确认 §10 决策点与交互模型 |
| **M1 统一标注内核** | 插件可安装；预览工具栏「审阅」；审阅 Tab；**HUD 工具栏（12 工具 + 4 色 + 撤销）**；Markdown/文本：文本标注 + 页内图形标注；图片：图形标注；统一批注气泡；标注索引 + 筛选；发送消息并回到对话；本地持久化 | 真实 DSH：md 上划词高亮 + 批注 + 圈表格 → 发送 → agent 收到 R 编号；重开审阅标注还在 |
| **M2 PDF + 合成圈选图** | pdf.js 自包含 chunk；PDF 文本层文本标注 + 页上图形标注；图形标注合成圈选图随消息附图 | PDF 上圈选 + 意见 → agent 看到圈选图和文字定位 |
| **M2.5 锚点与状态（核心差异化）** | 三锚 + revision 绑定 + 自动 re-anchor + stale/orphan；状态机 + 发送不清空 + 已解决/重新提出/不采纳 | agent 改一轮后重开：能定位的自动更新、失效的显式标黄 |
| **M3 Web 开发审阅 + 宿主对齐（默认浏览器）** | 统一标注内核抽出 **standalone SDK**（Shadow DOM 浮层），与文件端**同一套 12 工具/4 色/气泡/筛选/撤销/状态机**；Host bridge（`ctx.webServer.register` + token/CORS）；**页面清单 + 覆盖率 + 本页通过**（文件端同步补"文件清单 + 覆盖率"）；页面内嵌 SDK（agent 注入 index.html/layout，dev-only）+ 书签小工具；按 unit 分组的消息 → `agent.followup` **到当前对话**；DSH 侧 web 审阅面板 | 默认浏览器逐页审阅（清单 `已审 3/4`）→ 发送 → **当前会话收到按页分组消息并开始改**；Web 端可用的工具/气泡/筛选与文件端一致 |
| **M4 Office / Excel** | `remote.officeKit.render` → PDF 复用；Excel 单元格地址 | docx/pptx/xlsx 可审阅 |
| **M5 结构化审阅对象（Host）** | Host `storage` + `sessionProjections` + 工具 `context_flow.read/mark`；模型回读/声明已处理 | agent 能调用工具读取全部标注并逐条标记 |
| **M6 扩展** | 可选 Vite/Next 自动注入插件、交付卡片入口（Host 投影）、修订 diff 提示、F7 逐条过审、minimap、径向菜单 | 按需 |

> 顺序原则：M1 先把"统一标注 + 发送"的体验跑通（这是用户能立刻感知的价值），M2.5 补"重锚 + 闭环"的护城河。

## 9. 交互原型说明

- 文件：[`prototype/review-prototype.html`](../prototype/review-prototype.html)，双击用浏览器打开，无需服务；
- 推荐体验路径：
  1. 右栏「审阅」（或文件卡上的「审阅」）进入工作台；
  2. 划选报告文字 → 浮条点颜色 → 秒高亮；点「批注」→ 统一气泡写意见；
  3. 底部 HUD 切「矩形 / 箭头 / 序号 / 画笔」，在报告或幻灯片上直接画；
  4. 点任意标注徽标 / 索引卡 → 同一个批注气泡，可改色、改样式、标已解决；
  5. 点「发送 N 条标注并返回对话」→ 看对话里生成的消息和**合成圈选图**；
- 隐藏演示态（URL 后加 hash）：
  - `#reader`：划词浮条；
  - `#popover`：统一批注气泡；
  - `#deck`：空间标注（矩形/椭圆/箭头）；
  - `#round2`：第二轮复审（待处理 / 已过期）；
  - `#sent`：发送后的消息与合成圈选图；
  - `#selftest`：自动化自检（12 项，输出 PASS/FAIL）。
- 外部浏览器原型：[`prototype/external-browser-review.html`](../prototype/external-browser-review.html)（默认浏览器里逐页审阅 web 开发产物，**工具/颜色/气泡/筛选/撤销/状态机与文件端一致**；`#demo` 看 12 工具 + 页面清单/覆盖率，`#round2` 看待处理/已过期状态，`#sent` 看按页面分组的消息回到 DSH）；
- v0.1 原型存档：`prototype/archive-v1-review-prototype.html`（旧版"文档审阅 + 意见栏"交互，供对比）；
- 原型只是 UX 对齐工具，不代表最终像素实现（最终实现使用 DSH 主题 token 与原生组件风格）。

## 10. 已确认决策与待确认问题

### 10.1 已确认（2026-12-01 对齐）

| # | 决策 |
|---|---|
| 1 | **Web 审阅（默认浏览器）很重要**，尤其 Web 开发场景，需要覆盖"每个页面"的逐页审阅 |
| 2 | 接受**分层方案**：agent 可改页面用内嵌 SDK；任意页面用书签；其余截图兜底 |
| 3 | **不做浏览器扩展**（太重） |
| 4 | 审阅意见**回到当前对话**（Host `agent.followup` 直接进当前会话，不进队列） |
| 5 | 交互采用**统一标注语言**（阅读器文字标注 + 截图工具空间标注合并为一套 Mark 模型） |
| 6 | **Web 与文件能力对齐**；文件端保留"文件清单 + 覆盖率 + 本文件通过"（已确认保留） |
| 7 | Web 端快捷键通过「标注模式」激活（避免抢页面快捷键）——已确认可接受 |
| 8 | Web 端区域标注默认给 CSS selector、不附截图（更准）——已确认可接受 |
| 9 | **M0 原型对齐完成**（2026-12-01），进入实现阶段 |
| 10 | **命名定稿**：包名 `dsh-context-flow`，显示名「回流 · Context Flow」，tagline「把审阅意见变成上下文，回送到对话」 |
| 11 | **M1 第一版已实现并安装到 desktop profile**（2026-12-01）：预览工具栏「✎ 回流」→ 全屏审阅工作台（Markdown/文本 + 12 工具 + 统一气泡 + 索引 + 发送到当前对话） |

### 10.2 待确认

**Web 开发逐页审阅（本轮新增）**

1. **页面清单来源**：认可"agent 枚举路由（主）+ 用户访问自动发现 + DSH 面板手动补充"三层结合吗？
2. **覆盖率/本页通过**：`已审 x/y 页`、`本页通过 ✓`、`有意见`状态作为 M3 必做项吗？
3. **注入方式**：M3 先接受"agent 往 index.html/layout 加一行 dev-only script"吗？（Vite/Next 自动注入插件放 M6 可选）
4. **发送粒度**：默认"审完多页统一发一批"（推荐）还是"每页可随发"？
5. **M1 工具集**：12 个工具全上，还是 M1 先 8 个（高亮/下划线/删除线/批注 + 矩形/椭圆/箭头/序号）？
6. **颜色语义**：黄=重点 / 红=必改 / 蓝=建议 / 绿=已确认，认可吗？
7. **"只标不写"也算意见**：纯高亮/圈选也随消息发给 agent（归入"标记重点"），还是只发有文字的意见？
8. **审阅工作台承载**：v1 先用右侧栏 Tab（可全屏/放大）承载、v2 再迁主区域 View？
9. ~~命名~~（已定稿：`dsh-context-flow`，显示名「回流 · Context Flow」）

## 11. M1 实现（第一版已落地）

### 11.0 实现状态（2026-12-01）

| 项 | 状态 |
|---|---|
| Bundle 源码 | `plugin/dsh-context-flow/`（`package.json` / `cordis.patch.yml` / `index.js` / `client.js` / 图标 / locale / DETAIL） |
| 安装 | ✅ `plugin_manager install_bundle` → `application: applied`；bundle 已加入 desktop profile，**enabled** |
| Host 行 | ✅ `include:context-flow` → `fiberPhase: active` |
| Client 图 | ✅ client graph 含 `dsh-context-flow`（`immediately: true`，rev 随 HMR 更新） |
| Bundle 服务 | ✅ `/plugins/??dsh-context-flow/client.js&rev=…` HTTP 200（约 50KB，手写免构建） |
| GUI 视觉/交互 | 🟡 **首轮人工验证（2026-12-01）**：工具栏「✎ 回流」、全屏工作台、划词批注、发送回当前会话均成功；发现 1 个 bug（`remote.workspaceFiles` 未在 client inject 声明 → 读取文件失败），已修复并 HMR 重载（v0.1.1），待复测 |
| 首轮缺陷修复 | v0.1.1：`inject` 补 `remote.workspaceFiles`；读取路径"cwd 相对优先、绝对兜底" |
| 二轮缺陷修复 | v0.1.2：绘图工具在长文档上"没生效"——最小尺寸误用**归一化比例**（长文档 0.006×11000px≈68px），改为**像素阈值**（矩形/椭圆 6px、箭头/直线 10px、画笔 3 点）；新增"R# 已添加" toast 反馈 |
| 三轮体验修复 | v0.1.3：点「发送 N 条并回到对话」后**自动关闭审阅工作台**（260ms 后退出），直接回到对话；不再需要手动点 × |
| 七轮体验修复（版本绑定） | v0.1.7：标注按**文件版本**存储；重新打开或点 `⟳` 检测到版本变化时，上一版标注归档到「历史版本」（头部 chip + 历史面板，最多 20 版），当前版本从空白开始；发送消息带版本号。旧格式本地数据自动迁移 |
| 六轮体验修复（批注工具） | v0.1.6：批注工具改为**双模式**——选文字 = 段落批注；**空白处点一下 = 插入页面批注框**（页面上的编号气泡 pin，点开写意见），并提示用法；消息里标为「页面批注框（页面位置）」 |
| 五轮体验增强（对齐截图工具） | v0.1.5：① 拖拽预览显示**起点锚点 + 终点锚点 + 实时尺寸标签**（矩形/椭圆 `W × H`，直线/箭头长度 px）；② 箭头预览带真实箭头头；③ **Shift 锁定**：矩形/椭圆→正方形/圆，直线/箭头→0°/45°/90° 吸附；④ 创建后可在选择模式下**直接拖动形状移动**，`Delete/Backspace` 删除；⑤ 工具切换时一次性提示拖拽/Shift 用法 |
| 四轮体验修复 | v0.1.4：① 拖拽预览按工具真实形状渲染（箭头带箭头、直线、椭圆、画笔笔迹），不再是统一矩形框；② **箭头方向保留**（原实现归一化成左上→右下，只能画一个方向）；③ 文字工具的气泡增加"原文上显示的文字"字段并自动聚焦/全选，输入实时显示在原文；④ 空批注（note 无正文）自动降级为"高亮"，不再当空意见发送 |

**M1 承载的偏差（需记录）**：入口在右侧栏文件预览工具栏，工作台用**全屏 overlay（portal 到 body）**承载；原计划的"右侧栏 Tab 承载"因边栏 tab 生命周期/全屏 API 成本延后到 M3 迁移。设计目标（全屏审阅工作台）不变。

**人工验证步骤**

1. 刷新 DSH 页面（Cmd/Ctrl+R）；
2. 在右侧栏预览一个 `.md` / `.txt` 文件（或让我新建一个演示文件）；
3. 预览工具栏点「✎ 回流」→ 应出现全屏审阅工作台；
4. 划词高亮 / 批注 / 画框 / 序号 → 右栏看标注列表；
5. 点「发送 N 条并回到对话」→ 当前会话应收到 R 编号消息；
6. 关闭后再打开，标注应还在（localStorage 按 session + 文件）。

**卸载**：插件页关闭开关，或告诉我 `remove_bundle dsh-context-flow`。

### 11.1 M1 目标（真实 DSH 里跑通最小闭环）

> 在真实 DSH 中：打开一个 md 交付文件 → 点「回流」→ 12 工具中至少 8 个可用（高亮/下划线/删除线/批注 + 矩形/椭圆/箭头/序号）→ 写意见/建议改为 → 发送 → **当前会话收到 R 编号消息并开始改**；重开审阅，标注仍在。

### 11.2 交付物（workspace 内源码 → 安装到 profile）

```
plugin/artifact-review/
├── package.json            name=dsh-context-flow, type=module, dsh.bundle.patch + dsh.client{platform:'web'}
│                           displayName「回流 · Context Flow」；keywords: deepseek-harness, dsh, dsh-plugin,
│                           annotation, review, context, human-in-the-loop
├── cordis.patch.yml        Host 行（M1 可为空/占位）+ Client 行
├── client.js               window.__ModuleLoader__.load({id, factory(require){...}})
├── locale/{zh,en}.json     文案（不在组件里硬编码中文）
├── docs/DETAIL.md         插件详情（市场展示要求）
├── icon.svg                原创图标
└── lib/                    （M1 可内联在 client.js，M2 起拆 chunk）
```

### 11.3 扩展点映射

| 功能 | 扩展点/API | 说明 |
|---|---|---|
| 入口按钮 | `sidebar.right.tab.document.actions` | owner props 含 `absolutePath`，点击带上文件路径 |
| 审阅工作台 | `sidebarRightTabs.register(kind:'review')` + `sidebar.right.pane.tab` body | 打开 `dsh-resource://review/...`；可放大/全屏 |
| 会话能力 | session scope 标准 props | `sessionId`、`inputActions`、`useSession`、`useInput` |
| 文件读取 | `ctx.remote.workspaceFiles.read/readBytes` | md 文本 |
| 渲染 | 自渲染 Markdown（M1 手写轻量渲染器，避免构建链） | 文本选区 → 归一化矩形 + quote |
| 发送 | `inputActions.setDraft(text)` + `submit()`（草稿非空时只放入不自动发） | 唤醒当前会话 |
| 持久化 | localStorage（按 session + 文件） | M3 迁 Host storage |
| 主题/文案 | `--dsw-alias-*` + `ctx.locale` | 与宿主一致 |

### 11.4 验收清单

- [ ] 插件可安装、可启停；`application: applied`
- [ ] 文件预览工具栏出现「审阅」，点击打开审阅 Tab（可放大/全屏）
- [ ] Markdown 渲染正确；12 工具中 M1 范围可用；划词即高亮；统一气泡可写意见/建议改为/级别/改样式
- [ ] 标注索引 + 筛选 + 撤销可用
- [ ] 发送后当前会话收到消息（含 R 编号/类型/级别/引用/建议），agent 开始处理
- [ ] 发送后标注保留、状态变为"已发送"
- [ ] 重开审阅标注仍在；深浅色/文案正常
- [ ] 卸载插件后 UI 干净移除

### 11.5 风险与缓解

| 风险 | 缓解 |
|---|---|
| `client.js` 手写 React 组件量大 | M1 不引入第三方库、不构建；先跑通再上 esbuild（M2 起） |
| 右侧栏默认宽度窄 | 提供"放大/全屏"引导；自适应布局（窄宽度隐藏右侧意见栏，用底部抽屉） |
| 安装后需在 GUI 验证 | 安装后用真实页面走一遍验收清单；无法自动化的部分请用户确认 |
| 会话草稿冲突 | 只在草稿为空时自动发送，否则放入草稿并提示 |

## 附录 A：平台调研关键事实（速查）

- Client slot 共 116 个；关键：`sidebar.right.pane.tab`（自建侧栏页）、`sidebar.right.tab.document.actions`（预览工具栏，带 `absolutePath`）、`shell.overlay`、`deliverables.file.actions`（不带文件路径）、`conversation.view`（会话 View，可注册但无程序化切换 API）。
- 消息发送：`SessionFace.prompt(content, 'queue'|'steer')`；content 只支持 `text | image{base64} | file{receiptId}`；空 content + queue 有"续跑失败轮次"的特殊语义。
- 存储：`defineDomain` + `ctx.storageDomain.open()`（本机 `storage-domain` + `storage-json` 已挂载）。
- 投影：`ctx.sessionProjections.register({key,stateSchema,stateVersion,init,apply,wire:{view,viewSchema}})` → Client `useProjection(key)`。
- 自定义 RPC：Host `ctx.connection.fetch.register()` + Client 同源 `fetch('/api/...')`（deliverables 同款）。
- Office：`convert()`/`renderImages()`/`convertTo()`/`recalculate()`；Client 侧 `remote.officeKit.render`。

## 附录 B：调研文件索引

| 文件 | 内容 |
|---|---|
| `research/dsh-platform.md` | DSH 平台扩展点逐条事实（present/预览/浏览器/slot/发送链路/Host/打包/office/批注机制）+ 证据路径 + 未验证清单 |
| `research/prior-art.md` | 同类产品与 DSH 生态调研：Plannotator/Agentation/v0/Lovable/Claude Artifacts/Copilot Plan 等；DSH 官方 24 bundle + 6 个社区同类插件（dsh-annotation 等）；A 三张对比表、B 四个空白点、C 五条结论、统一批注 JSON schema 与状态机建议 |
| `prototype/review-prototype.html` | 可点击交互原型（含自检） |
| `docs/images/prototype-*.png` | 原型关键界面截图 |
