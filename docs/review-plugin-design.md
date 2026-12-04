# 回流 · Context Flow —— DSH 交付物审阅插件设计

> 一句话：**把审阅意见变成上下文，回送到对话。**
>
> | 项 | 值 |
> |---|---|
> | 包名 | `dsh-context-flow` |
> | 显示名 | 回流 · Context Flow |
> | 当前版本 | 插件 `0.1.7`（M1 已实现并安装）；本文档 `v1.0` |
> | 状态 | M0 原型对齐 ✅ · M1 统一标注内核 ✅ · 下一步 M1.5/M2 |
> | 安装 | 已安装到 `desktop` profile（`plugin_manager` → `application: applied`） |
> | 源码 | [`plugin/dsh-context-flow/`](../plugin/dsh-context-flow/) |
> | 原型 | 文件端 [`prototype/review-prototype.html`](../prototype/review-prototype.html) · Web 端 [`prototype/external-browser-review.html`](../prototype/external-browser-review.html) |
> | 调研 | [`research/dsh-platform.md`](../research/dsh-platform.md) · [`research/prior-art.md`](../research/prior-art.md) |

**文档结构**：1 背景 → 2 定位 → 3 核心模型 → 4 已确认决策 → 5 交互 → 6 回传协议 → 7 Web 设计 → 8 技术架构 → 9 里程碑 → 10 开放问题 → 11 变更记录 → 附录。

---

## 1. 背景与目标

### 1.1 痛点

DSH 交付可给人审阅的产物（md/pdf/docx/pptx/web）后，用户给修改意见只能：对话描述位置（指代模糊）、截图标记上传（上下文割裂）、或自己动手改（用户要的是让 agent 改）。结果是"审阅 → 表达 → 等 agent 猜对"反复消耗轮次。

### 1.2 目标

```
agent 交付产物 → 用户在产物上原位批注（划词 / 框选 / 写意见）
→ 一键作为上下文回送到当前对话（agent 立即处理）
→ agent 重新交付 → 新版本重新审阅，旧记录归档为历史版本
```

### 1.3 非目标

- 多人协作 / 邀请评论 / 审批流；
- 编辑产物本身（只做标注）；
- 跨会话审阅中心；
- 对运行中的第三方 web 页面做 DOM 级注入（无浏览器扩展；见 §7 分层方案）。

### 1.4 典型场景

| 场景 | 产物 | 用户动作 | 回传 |
|---|---|---|---|
| 方案评审 | `report.md` | 划词写"这段和 §4 冲突，改成…" | 文件 + 版本 + 行号 + 引用 + 意见 + 建议改法 |
| 汇报稿 | `deck.pptx`（转 PDF 预览） | 第 4 页图表框选 → "口径和图例不一致" | 页 + 区域 + 合成圈选图 |
| 合同 | `contract.pdf` | 圈出条款 → "补免责说明" | 页码 + 坐标 + 引用 |
| 网页验收 | 本地 dev server 页面 | 页面内浮层逐页标注 | route + selector + quote + 区域（§7） |

---

## 2. 产品定位与调研结论

### 2.1 DSH 已有底座（复用，不重造）

| 现有能力 | 与我们的关系 |
|---|---|
| `present` + 交付卡片 | 交付入口；卡片按钮位**拿不到文件路径**，v1 不作为主入口 |
| 右侧栏文档预览（md/PDF/Office/图片） | 入口挂载点；我们自渲染以掌握标注层 |
| `message-quotes` 划词引用 | 轻量版"批注→文本"，无结构、无状态，我们是它的升级 |
| `changes-review` | 代码 diff 审阅已有，后续可接行级批注 |
| `action-cards` | "UI 决策 → 下一轮 notice"的参考，M5 状态回写可借 |

### 2.2 竞品与空白

- **Plannotator（15.9k★）**：已进 DSH（`@plannotator/dsh`），覆盖计划/MD/HTML/代码，但**不覆盖本地 PDF/DOCX/PPTX**，且是 out-of-host（外部浏览器）。
- **DSH 社区**：`dsh-annotation`、`dsh-quote-annotate-pro`、`dsh-visual-edit`、`dsh-plannotator` 等，共同模式是"**批注拍平成文本塞进 composer**"，无持久审阅对象、无版本管理、无状态闭环。
- **命名查重**：`dsh-context-relay`、`dsh-context`、`dsh-echo`、`dsh-marginalia` 已被占用，`dsh-context-flow` 可用。

**我们的空白点**：in-host · 多格式统一锚点 · 版本绑定与历史 · 审阅状态闭环 · Web/文件能力对齐。

### 2.3 命名与身份

- 为什么叫 Context Flow：核心不是"又一个批注工具"，而是 **context 回传**——审阅意见变成 agent 上下文回到对话；
- 显示名：**回流**；英文副名 Context Flow；
- tagline：**把审阅意见变成上下文，回送到对话。**

---

## 3. 核心模型

### 3.1 统一标注语言：一个 Mark

阅读器（高亮/划线/批注）+ 截图工具（框/圈/箭头/序号/画笔）合并为一个对象：

```
                     ┌─ 标记形状：高亮 / 下划线 / 删除线 / 批注 / 矩形 / 椭圆 / 箭头 / 直线 / 画笔 / 序号 / 文字
  一个 Mark（标注）─┼─ 锚点：文字选区（文本锚）或 页面点/区域（几何锚）
                     ├─ 批注（可选）：意见正文
                     ├─ 修改建议（可选）：「建议改为 …」
                     └─ 状态：草稿 / 已发送 / （M1.5：已处理 / 已解决 / 不采纳）
```

三层自由组合：**只标不写 = 重点/圈选；写了意见 = 批注；写了"建议改为" = 修改指令**。

### 3.2 Review Unit（审阅单元）

一次 Review Session 由若干 unit 组成：

| kind | 单元 | 清单 | 覆盖率 |
|---|---|---|---|
| `file` | 一个交付文件 | 文件清单 | 已审文件 / 总文件 |
| `webpage` | 一个页面/路由 | 页面清单 | 已审页面 / 总页面 |

unit 有相同状态（未开始/审阅中/已通过/有意见/待复审）；消息按 unit 分组，未审 unit 显式列出。

### 3.3 版本模型（核心差异化）

**标注只属于它审阅的那个产物版本。**

```
localStorage[file] = { schema:2, version, marks, updatedAt, history:[{version, savedAt, marks}] }
打开审阅 / 点 ⟳：
  ├─ 版本相同 → 载入本版标注
  └─ 版本变化 → 当前标注归档到 history（最多 20 版），新版本从空白开始
```

- 不做跨版本自动重锚（旧意见漂到新内容上只会误导）；
- 头部显示版本 chip + 「历史 N」入口；历史面板列出该版标注，**点击版本可只读查看旧内容 + 该版标注位置**（每版保存最多 200KB 文本快照；旧数据无快照时退回标注列表）；
- 只读视图有"返回当前版本"，期间禁止编辑/绘制/发送；历史不参与发送；
- 发送消息带版本号（`我审阅了 report.md（版本 ver-2-ab）…`）；
- 同一版本内仍用 `quote + prefix/suffix` / selector / rect 定位。

### 3.4 状态机

`draft → sent`（M1 已实现）；`sent → addressed（模型声明）→ verified（人确认）`，异常态 `rejected / stale / orphan`（M1.5+）。

---

## 4. 已确认决策

| # | 决策 |
|---|---|
| 1 | Web 审阅（默认浏览器）是重点场景，尤其 Web 开发需逐页覆盖 |
| 2 | 分层注入：agent 可改页面用内嵌 SDK；任意页面用书签；其余截图兜底 |
| 3 | **不做浏览器扩展**（太重） |
| 4 | 意见**直接回到当前对话**（Host/Client 直接唤起当前会话，不进队列语义） |
| 5 | 交互采用**统一标注语言**（12 工具 / 4 色 / 一个气泡 / 一个索引 / 一条消息） |
| 6 | **Web 与文件能力对齐**；文件端保留"文件清单 + 覆盖率 + 本文件通过" |
| 7 | Web 快捷键通过「标注模式」激活；区域标注默认 selector、不附截图 |
| 8 | **版本绑定 + 历史版本**（本文 §3.3）；不做跨版本自动重锚 |
| 9 | 发送后**自动关闭审阅、回到对话** |
| 10 | 命名 `dsh-context-flow` / 显示名「回流 · Context Flow」 |

---

## 5. 交互设计（M1 已实现）

![审阅工作台](../docs/images/prototype-02-review-md.png)

### 5.1 入口与承载

- 入口：右侧栏文件预览工具栏「✎ 回流」（md/markdown/mdx/txt）；
- 承载：**全屏审阅工作台**（React 组件 portal 到 body，挂在会话 `conversation.composer.dock` 上以获得 `sessionId/inputActions/useInput`）；
- 关闭：× 或 `Esc`；发送成功 260ms 后自动关闭回到对话。

> 记录：设计曾计划"右侧栏 Tab 承载"，M1 为降低 API 风险改用全屏 overlay；M3 视情况迁移。

### 5.2 统一工具栏（HUD）

| 组 | 工具 | 快捷键 | 手势 |
|---|---|---|---|
| 选择 | 选择 | `V` | 划词出阅读器浮条；点标注开气泡；**拖动图形移动** |
| 文本 | 高亮/下划线/删除线/批注 | `H` `U` `S` `N` | 划词即落；批注工具**空白处点一下 = 插入页面批注框** |
| 图形 | 矩形/椭圆/箭头/直线/画笔 `R O A L P` · 序号/文字 `1 T` | 拖拽绘制；序号/文字点击放置 |

- **颜色**：4 色仅用于视觉区分（不映射级别；**所有标注默认"都需要修改"**，不再让用户选必改/建议/疑问）；
- **截图工具对齐**：拖拽预览真实形状 + 起终点锚点 + 实时尺寸；箭头/直线保留方向；`Shift` 锁定正方形/圆与 0°/45°/90°；`Delete/Backspace` 删除选中标注；
- **文字工具**：气泡内「原文上显示的文字」自动聚焦，输入实时上屏；
- **撤销栈**：`⌘/Ctrl+Z`；标注与形状对象可移动/删除。

### 5.3 统一批注气泡

一个组件承载全部标注：编号/类型/状态、引用原文或页面位置、样式切换（文本标注）、意见、建议改为（文本标注）、颜色、删除/完成。所有标注默认按"必改"处理，气泡可拖动。

### 5.4 标注索引

右栏按文档顺序列出全部标注：编号 + 类型 + 颜色 + 位置 + 摘要 + 状态；点击定位并打开气泡；空批注自动降级为高亮。

### 5.5 版本与历史

- 头部：文件名 + 版本 chip + 「历史 N」+ `⟳`（检查文件更新）；
- 版本变化：旧标注归档、当前清空、提示"上一版 N 条已归档"；
- 历史面板：按版本分组，只读展示该版标注（引用/意见/建议）。

### 5.6 发送

- 只发送当前版本的 `draft` 标注；
- 消息按文件分组、R 编号、约第 N 行、引用原文、意见、建议改为；
- 输入框已有草稿时不覆盖，复制意见到剪贴板并提示；
- 发送后自动关窗回到对话。

### 5.7 能力清单（当前）

| 能力 | 状态 |
|---|---|
| md/txt 渲染 + 12 工具统一标注（文本 + 空间） | ✅ v0.1.7 |
| 4 色（视觉区分）/ 统一气泡（建议改为·样式切换）/ 索引 / 撤销 | ✅ |
| 版本绑定 + 历史版本（20 版，只读） | ✅ |
| **历史版本点击查看**：旧内容快照 + 该版标注位置（只读还原） | ✅ v0.1.8 |
| 发送到当前对话（版本号 + R 编号 + 行号）+ 自动关窗 | ✅ |
| PDF / 图片 | ✅ v0.3.0（PDF 逐页渲染、图片区域标注） |
| Office / Excel | 🔜 M4 |
| Web 默认浏览器逐页审阅 | 🟡 M3 演示版（SDK + bridge 已通；正式注入/书签/鉴权待补） |
| 状态闭环（已解决/已处理/不采纳）、历史快照还原 | 🔜 M1.5 |
| Host 侧持久化 + agent 工具（`context_flow.read/mark`） | 🔜 M5 |

---

## 6. 回传消息协议

### 6.1 原则

1. 人类可读；2. 精确定位（文件/版本/行/引用 或 route/selector）；3. 可逐条执行（R 编号）；4. 省 token（不塞 JSON）；5. 保留"只标不写"的重点标记；6. 要求逐条回应 + 最小编辑。

### 6.2 样例

````markdown
我审阅了 report.md（版本 ver-2-ab），共 4 条意见（回流）。请逐条处理；不认同的请说明理由，改完重新交付。

R1 · 批注 · 必改 · 约第 18 行
引用：
> 我们把缓存层放在网关后面，命中率预计 90% 以上。
意见：90% 和 §4 压测的 62% 冲突，而且没有说明失效策略。
建议改为：命中率按 §4 压测取 62%，失效策略见下。

R2 · 椭圆 · 第 4 页区域
意见：同比口径和图例不一致，统一成「同比 2025Q3」。
````

### 6.3 图形标注的表示

- 文件端：图形标注合成"圈选图"随消息附图（`PromptContentPart.image`，M2）；
- Web 端：`route + CSS selector + quote + 区域`，agent 直接定位源码；
- 模型不支持图片时降级为页号 + 形状 + 区域文字。

---

## 7. Web 开发审阅（设计，未实现）

### 7.1 DSH 内置浏览器：只能截图批注

跨源 iframe / Electron webview，宿主无注入、读 DOM、截图 API → v1 用"截图后批注"。

### 7.2 默认浏览器：注入 + 回传

| 能力 | 平台事实 |
|---|---|
| 自有 HTTP 路由 | `ctx.webServer.register`（无服务器级鉴权，路由自管 → 自建 token + CORS） |
| WebSocket | `ctx.webServer.registerUpgrade` |
| Host 向会话注入消息 | `ctx.agents.get(sessionId).followup(createUserMessage(...))` |
| 本机服务 | Desktop 实测 loopback `127.0.0.1:50107` |

注入分层（无扩展）：

| 方式 | 适用 | 限制 |
|---|---|---|
| ① 页面内嵌 SDK | agent 可改页面（dev server/静态站） | 需改源码，token 在页面内 |
| ② 书签小工具 | 任意页面 | 严格 CSP 页面可能被拦 |
| ③ 截图兜底 | 第三方站点 | 无 DOM 锚点 |

> M1 不走 web；M3 实现。

### 7.3 Web 开发：逐页审阅 + 覆盖率

- **入口**：**固定在视口最右上角的「✎ 回流」按钮**（与文件端同名，悬浮在内容列之外）；进入审阅后隐藏，右栏「×」退出；不再用底部悬浮按钮，避免覆盖页面元素；
- **批注工具双模式**（与文件端对齐）：划词 = 段落批注；空白处点一下 = 插入页面批注框（评论气泡 pin，可拖动、点开写意见）；
- **版本绑定与历史**（与文件端同思路）：站点版本（`<meta name="cfx-version">`）变化 → 当前页标注整体归档到「历史版本」，当前从空白开始；右栏「历史 N」可按版本查看只读还原（左：该版页面快照，右：该版标注）；旧数据自动迁移为「旧版」；
- **面板只保留标注记录**（2026-12-01 用户反馈后简化）：不做「本页通过」按钮、不做页面清单/覆盖率——用户不标注即默认没问题；用户自己跳到某页就会标注，面板维持全部记录；
- **发送**：只按页面聚合**有标注**的页面（未标注页不出现）；回到当前会话；
- **锚点**：route + CSS selector + quote + 区域；
- **复审**：HMR/刷新自动重连，版本/页面变化后旧标注归档（与文件端同模型）。

### 7.4 Web/文件能力对齐矩阵

| 能力 | 文件（DSH 内） | Web（默认浏览器） |
|---|---|---|
| 12 工具 / 4 色 / 统一气泡 / 筛选 / 撤销 | ✅ | ✅（同一内核） |
| 清单 + 覆盖率 + 本单元通过 | ✅ 文件清单 | ✅ 页面清单 |
| 状态机 / 版本绑定 / 按 unit 分组消息 | ✅ | ✅ |
| 锚点 | quote + 行/页 + rect | selector + quote + route + rect |
| 区域视觉材料 | 合成圈选图 | selector（更准，默认不附图） |
| 快捷键 | 直接生效 | 「标注模式」激活（不抢页面快捷键） |

实现上：**同一内核 + 两个宿主适配器**（AnchorAdapter / EntryAdapter / PersistenceAdapter）。

> **演示版已就绪（2026-12-01，含 bridge）**：`web-intro/` 是一个三页的介绍官网，内置 standalone Web 审阅 SDK——12 工具、4 色、统一气泡、标注清单、版本绑定/历史只读、按页分组消息、撤销/移动。
>
> **M3 bridge 演示已通**：网页「发送到对话」→ Host 路由 `POST /dsh-context-flow/web-feedback`（`ctx.webServer.register`，CORS 仅放行本机 origin）→ Client 侧 1.5s 轮询取出 → 通过 `inputActions.setDraft/submit` 注入**当前可见会话**。前置条件：DSH 桌面端打开着当前会话（pump 由 `conversation.composer.dock` 的插件组件注册）。正式版 M3 还需：token 鉴权、向任意页面注入 SDK/书签、页面级覆盖率策略。

原型：[`prototype/external-browser-review.html`](../prototype/external-browser-review.html)（`#demo` 页面清单/覆盖率、`#round2` 状态、`#sent` 按页分组消息）。

---

## 8. 技术架构

### 8.1 现状（M1 已落地）

```
dsh-context-flow/（已安装到 desktop profile）
├── package.json          bundle + dsh.client{platform:'web'} + exports
├── cordis.patch.yml      Host 行（index.js apply 为空）
├── index.js              Host 半部（M1 为空）
├── client.js             ~800 行手写 Client（无构建）
├── locale/{en,zh}.json   meta.title/description/detail
├── icon.svg
└── docs/DETAIL.md        插件详情
```

| 功能 | 实现 |
|---|---|
| 入口 | `sidebar.right.tab.document.actions`（owner props `absolutePath`） |
| 工作台 | `conversation.composer.dock` 注册宿主组件 → `createPortal` 式挂载全屏 overlay |
| 文件读取 | `remote.workspaceFiles.read(sessionId, path, {offset})`，cwd 相对路径优先；返回 `version` |
| 渲染 | 手写轻量 Markdown 渲染器（标题/段落/列表/引用/代码/表格基础） |
| 标注 | 单一 SVG/DOM overlay：文本 = 归一化矩形集合，图形 = 形状/路径；12 工具状态机 |
| 发送 | `inputActions.setDraft(text)` + `submit()`（草稿非空则复制并提示） |
| 持久化 | `localStorage` key `dsh-context-flow.v1:<sessionId>:<path>`，schema 2（version/marks/history） |
| 版本检测 | `read` 返回的文件 version vs 存储 version；打开 / `⟳` 时比对 |
| Web 回传 bridge | Host `ctx.webServer.register` exact route（CORS 本机白名单）→ Client 轮询 → `inputActions` 注入当前会话；网页 SDK `POST` 分组消息 |

**关键平台 API 证据**：`sidebar.right.tab.document.actions` owner `absolutePath`（documentpreview contract）；`remote.workspaceFiles.read(sessionId, path, range, signal)`（workspace-files README）；`conversation.composer.dock` 固定 overlay 需 portal（slot catalog）；`ctx.webServer` / `agent.followup`（见附录 A）。

### 8.2 规划（后续）

- **M1.5**：历史快照（只读还原旧版本内容+位置）、状态机（已解决/已处理/不采纳）、空批注清理；
- **M2**：PDF（pdf.js 自包含 chunk）+ 图片；图形标注合成圈选图；
- **M3**：Web 端——把标注内核抽为 standalone SDK（Shadow DOM），Host bridge（`ctx.webServer` + token/CORS），页面清单/覆盖率，书签；
- **M5**：Host `storage` + `sessionProjections` + 工具 `context_flow.read/mark`，让 agent 可回读审阅、声明已处理。

### 8.3 已知风险

| 风险 | 处理 |
|---|---|
| 手写 client 无构建、无类型 | 文件 ~69KB；M2 起引入 esbuild |
| overlay 承载与 DSH 布局贴合 | M3 视情况迁侧栏 Tab/主区域 View |
| localStorage 上限/不跨设备 | M5 迁 Host storage |
| 输入框草稿冲突 | 不覆盖，复制到剪贴板并提示 |
| 模型不支持图片 | 区域标注降级文字（M2） |

---

## 9. 里程碑与现状

| 里程碑 | 内容 | 状态 |
|---|---|---|
| M0 | 原型对齐（统一标注语言 + Web 逐页审阅 + 对齐矩阵） | ✅ 2026-12-01 |
| M1 | 统一标注内核 + md/txt + 12 工具 + 气泡/索引 + 版本绑定 + 发送/自动关窗 | ✅ v0.1.7 |
| M1.5 | 历史快照只读还原、状态闭环、空批注清理 | 🔜 下一步 |
| M2 | PDF + 图片（逐页渲染、区域标注、第 N 页/图片区域消息） | ✅ v0.3.0（合成圈选图留待后续） |
| M3 | Web 默认浏览器逐页审阅（SDK + bridge + 覆盖率） | 🔜 |
| M4 | Office / Excel | 🔜 |
| M5 | Host 结构化审阅对象 + `context_flow` 工具 | 🔜 |
| M6 | 可选 Vite/Next 注入插件、交付卡片入口、diff/过审、minimap | 📋 |

---

## 10. 开放问题与风险

**版本**
1. ~~历史只存标注、不存旧内容快照~~ → **已实现**（v0.1.8：保存每版快照 + 点击只读还原；旧数据无快照时退回标注列表）
2. ~~归档粒度~~ → **已确认**：文件一改即整版归档（当前实现不变）
3. 历史保留 20 版是否合适？是否需要手动删除/清空？

**交互**
4. M1.5 优先级：状态闭环 vs 历史快照还原？
5. 图形标注是否继续补"缩放手柄 / 端点拖动 / 线宽颜色快捷切换"？

**Web**
6. 页面清单来源（agent 枚举 + 自动发现 + 手动）是否认可？
7. 发送粒度：多页统一发批 vs 每页随发？
8. 注入方式：M3 先"agent 往 index.html/layout 加一行 dev-only script"？

**其他**
9. 审阅工作台承载：继续全屏 overlay，还是 M3 迁侧栏 Tab / 主区域 View？
10. 历史/审阅数据是否需要在 M5 前就跨设备（Host storage）？

---

## 11. 变更记录

### 11.1 文档

| 版本 | 变化 |
|---|---|
| v1.0（本文） | 重构为"现状 + 设计 + 路线图"结构；版本模型（D4/D10）替代跨版本重锚；补 M1 实现细节 |
| v0.9 | M1 第一版落地记录 |
| v0.8 | 命名定稿 `dsh-context-flow` |
| v0.7 | 能力对齐决策确认 |
| v0.6 | Web/文件能力对齐矩阵 |
| v0.5 | Web 逐页审阅设计 |
| v0.4 | 统一标注语言（替代"文档审阅 + 意见栏"两套交互） |
| v0.3 | 竞品与平台调研结论 |

> 旧版全文存档：[`docs/archive/review-plugin-design-v0.9-2026-12-01.md`](archive/review-plugin-design-v0.9-2026-12-01.md)

### 11.2 插件

| 版本 | 变化 |
|---|---|
| 示例 PDF 重构 | 2026-12-02：`docs/samples/q3-report.pdf` 重写为 6 页正式报告（封面 / 目录与摘要 / 背景与数据 / 方案与缓存 / 成本与压测 / 里程碑风险与附录），编号与目录一致，嵌入图表，文字层可选中引用 |
| 插件 0.4.5 | 2026-12-04：Markdown 渲染补全 **图片 / 链接 / 多行引用 / 任务列表**——图片按 Markdown 文件目录解析相对路径并经 Host 图片路由加载（含外部链接、相对链接、自动链接），引用保留多行与行内样式，`- [x]` 任务列表渲染为复选框；同时修复列表结束后项目数组未清空导致的列表项重复 |
| 插件 0.4.4 | 2026-12-04：Markdown 渲染补全 **GFM 表格**（表头/分隔行/对齐/斑马纹/边框），审阅 `.md` 里的表格不再显示为原始竖线文本；回归报告自身 3 个表格全部正确渲染 |
| 发布准备 | 2026-12-04：补齐 npm/bundle 发布元数据（license/engines.dsh/keywords/publishConfig，移除 private）、README / LICENSE / 第三方声明；生成并通过 DSH 校验器验证 `market/index.json`（format 1）；提供索引生成器、校验脚本与发布指南 `docs/publish-market.md` |
| 全量回归 | 2026-12-04：覆盖 Markdown / PDF / 图片 / HTML / Word / PPT / Excel 七类 artifact 的 12 工具、页数/token、部分选中高亮几何、空标注取消、图形/批注保留、缩放、刷新、发送消息、版本归档与历史只读；结果见 `docs/artifact-regression.md` |
| 插件 0.4.3 | 2026-12-04：修复 **PDF/Office 部分选中却高亮整行**——Host 文字层 token 改为**逐字符**（Excel/Word 导出的 PDF 文本常按整行/整格输出），选区命中单个字符框，高亮/批注矩形只覆盖真正选中的字符；实测 Excel 选中「命中」2 字，高亮宽度 18px（整行 511px，占比 4%） |
| 插件 0.4.2 | 2026-12-04：**空图形自动取消**——矩形/椭圆/箭头/直线/画笔（以及空文字框、批注框）关闭气泡时若未写任何文字，直接移除痕迹并提示「已取消空标注」，与空批注一致；打开旧版本存档时也会自动清理历史空图形；发送前会先回收空图形，不再进入消息 |
| 插件 0.4.1 | 2026-12-04：Office 改为**直接复用 DSH 自带 officeKit（内置 LibreOffice）**原生渲染为 PDF，不再经过 Python→HTML 中转，保真度与 DSH 原生 Office 预览一致（docx 示例从 1 页变为 2 页、xlsx 2 页，即真实排版结果）；`document-info` 返回 `engine: officeKit` 可验证；无 kit 环境才回退旧转换器 |
| 插件 0.4.0 | 2026-12-03：支持 **HTML / Office（.docx/.pptx/.xlsx）** 审阅——Host 侧统一转换为分页 PDF（Chrome headless；Office 先用 Python 库转 HTML），Client 复用 PDF 的逐页渲染 / token 文字层 / 12 工具 / 第 N 页锚点 / 版本历史 / 缩放，交互与 PDF 完全一致；新增统一路由 `/document-info|page|text` |
| 插件 0.3.14 | 2026-12-02：修复**右侧标注栏消失**——0.3.13 缩放改造时模板多/少闭合一层 div，导致 rail 被嵌进滚动容器；已修正 DOM 结构（rail 回到 `.cfx-body` 下，实测 321×866 可见） |
| 插件 0.3.13 | 2026-12-02：PDF 审阅性能优化——① 缩放改为 **CSS transform 视觉缩放**，不重排内容、不重算标注（实测点击到完成 <1ms，缩放后标注偏差 0）；② PDF 文字层字号静态化，移除加载/缩放时对 2000+ 个 span 的逐条样式写入；③ 批注输入改为 140ms 防抖保存/刷新，关闭气泡立即落盘；④ 去掉图片 lazy 导致的布局抖动；⑤ 缩放容器（zoomwrap）在内容就绪后 rAF 二次校正尺寸 |
| 插件 0.3.12 | 2026-12-02：审阅工作台新增**统一缩放**（PDF / 图片 / Markdown）：HUD「− 100% ＋」与 `⌘+ / ⌘- / ⌘0`，范围 50%–250%；缩放后 PDF 文字层与标注自动重锚、布局测量更新，标注位置不漂移。评估结论：DSH 原生预览是 `documentPreviews` 注册 + keyed slot 的私有实现，组件未导出、`renderSlot` 仅 slot owner 可用，无法被外部插件嵌入复用；故在自有工作台内实现缩放 |
| 插件 0.3.11 | 2026-12-02：修复**删除线不可见**——旧 CSS `.cfx-mark-strike{background:transparent!important}` 覆盖了内联渐变；移除后删除线正常落在行盒中线；示例 PDF 升级到 v1.2（旧标注归档，便于干净复测） |
| 插件 0.3.10 | 2026-12-02：修复 PDF 旧标注错位——打开 PDF 时按 quote 对全部 PDF 文字标注**自动重锚**（token 级矩形，NFKC + CJK 部首兼容字形归一化），并限制矩形在页面范围内；此前旧版本保存的坐标偏移/超宽高亮条会自动纠正，无需重新标注 |
| 插件 0.3.8 | 2026-12-02：PDF 文字标注几何改为 **token 级**——Host 返回每个文字片段的精确框，页面按 token 渲染透明文字层；选区高亮/批注矩形直接由 token 框合并（不再依赖浏览器字宽近似），横向与纵向均贴合原文；下划线改为行盒内嵌、删除线落在行盒中线（与 md 相同的渲染实现） |
| 插件 0.3.7 | 2026-12-02：主动全量对齐审计（md/PDF/图片 vs web）——空批注（文字/页面）未写内容关闭即移除（不再降级为高亮，与 web 一致）；划词快捷条"复制"补 Toast；历史按钮无历史时隐藏；PDF 跨页选择显示「第 1–2 页」；md/PDF/图片三条链路的工具栏、快捷条、刷新、空批注、历史、发送消息均通过浏览器 harness 实测 |
| 插件 0.3.6 | 2026-12-02：页面批注图钉交互与 web 对齐——**固定不可拖动、点击展开批注面板**（文件端之前误支持拖动）；空批注关闭自动取消保持不变；已用浏览器 harness 验证 moved=false / 点击可重新打开 |
| 插件 0.3.5 | 2026-12-02：按"新产出物与 md/web 全量对齐"审计修复——① PDF/图片的 `⟳` 刷新不再走文本读取（之前会报 "not UTF-8 text"），改为版本比对 + 重新栅格化/加载；② 历史版本对 PDF/图片给出"仅展示标注记录"的正确说明，且不再按坐标错误叠加标注；③ 文本层行盒与选区吸高（0.3.4）复核：高亮框与文字行盒上下偏差为 0；④ 空批注图钉"点击空白关闭即取消"复核通过 |
| 插件 0.3.4 | 2026-12-02：PDF 文字标注视觉修正——文字层行盒改为按 baseline/descender 计算（顶部不再留白、底部包住下伸部），选区内矩形按行盒吸高（横向保留选区宽度），高亮更贴合文字 |
| 插件 0.3.3 | 2026-12-02：PDF **支持文字选择**（Host 提取文字位置 → 页面叠加透明可选文本层，复用 md/web 的划词快捷条与批注）；页面批注框未写内容即关闭时**自动取消图标**（点击空白处也会收起气泡并清理空批注）；示例 PDF 换成文字版 |
| 插件 0.3.2 | 2026-12-02：PDF 改为 **Host 侧渲染**（pdf.js + @napi-rs/canvas 栅格化为 PNG，页面侧只加载图片），彻底避开 `dsh-app://` 协议下无法动态 import 模块的问题；新增 `/pdf-info`、`/pdf-page` 路由与 `/status` 诊断；客户端错误提示带重试 |
| 插件 0.3.1 | 2026-12-02：修复 PDF 加载失败（Host vendor 路由改为精确路径并新增 `/dsh-context-flow/status` 诊断端点）；PDF/图片恢复与 md/web **完全相同的 12 工具工具栏**与交互（文本工具保留并给出提示）；PDF 失败时展示可操作错误 + 重新加载按钮 |
| 插件 0.3.0 / Web v1.11 | 2026-12-01：**实现 PDF 与图片审阅**——内置 pdf.js（Host vendor 路由 + 本地 worker，离线可用），PDF 逐页渲染为画布、图片直接标注；消息带「第 N 页区域 / 图片区域」；入口扩展到 PDF 与图片；路线图同步（PDF/图片改为已发布，移除"网页审阅正式版"非 DSH 页面条目） |
| Web 演示站 v1.10 | 2026-12-01：① **切换页面保持审阅状态**（sessionStorage 记录，开着的页面切过去仍开着，关着则保持关）；② 空批注自动取消（页面批注框没写内容就关闭 → 图标一并移除，含历史遗留空图钉清理）；③ 页面批注图钉**固定在插入位置、不可拖动**，点击展开批注面板；④ 划词快捷条与文件端对齐（4 色 + U / S / ✎批注 / 复制，修复图标渲染成黑块）；⑤ 路线图移除"审阅状态闭环"条目 |
| Web 演示站 v1.9 | 2026-12-01：① 官网去掉全部里程碑代号（M0–M6），路线图改为「已发布 / 体验中 / 接下来 / 规划中」的产品语言；② 划词新增**阅读器式快捷条**（4 色 + 高亮/下划线/删除线/批注），与文件端对齐——选择工具下选中文字即出现；③ 版本号、包名字符串等"调试感"元素继续清理 |
| Web 演示站 v1.8 | 2026-12-01：① 标注面板改为**跨页面汇总**（按页分组，跨页记录可点击跳转并自动打开该标注），面板计数为全站总数；② 清理官网上的"调试感"信息——移除导航版本号、footer 包名 tag、面板里的 raw route、无历史时的「历史 0」按钮，历史文案改为「页面 · 上一版 · 时间」 |
| Web 演示站 v1.7 | 2026-12-01：网页「发送到对话」改为**直接发送**（去掉二次确认弹窗）；发送中/已发送状态在按钮上反馈，DSH 未连接时自动复制到剪贴板兜底；无标注时提示先标注 |
| Web 演示站 v1.6 | 2026-12-01：官网**正式版重设计**——浅色产品化视觉、真实产品截图、产品/能力/路线图三页结构（为什么/工作流/两种交付物/安装/对比/FAQ）；替换掉 demo 风格的深色大色块与占位内容 |
| Web 演示站 v1.5 / 插件 0.2.0 | 2026-12-01：**M3 bridge 演示接通**——网页「发送到 DSH 对话」经 Host 路由 + Client 轮询直达当前会话；网页窗口显示 bridge 连接状态；插件 0.2.0（Host 半部从空实现变为 web 反馈路由） |
| Web 演示站 v1.4 | 2026-12-01：Web 端补上**版本绑定 + 历史版本**（与文件端对齐）：每页记录绑定站点版本，版本变化旧标注归档、当前清空；右栏「历史 N」只读还原（旧页面快照 + 该版标注）；旧数据自动迁移为「旧版」；回传消息带版本号（migrate 自测 6 项 + selftest 18 项通过） |
| Web 演示站 v1.3 | 2026-12-01：入口固定到视口**最右上角**（悬浮，不进内容列），审阅中隐藏、右栏加 × 退出；页面上不再有第二个入口 |
| Web 演示站 v1.2 | 2026-12-01：批注交互与文件端对齐（划词=段落批注 / 空白点击=可拖动页面批注框，气泡样式同文件端）；入口改为右上角「✎ 回流」并移除底部悬浮按钮，避免覆盖页面元素；"不标注=默认没问题"规则复用（面板只留记录）；selftest 15 项通过 |
| Web 演示站 v1.1 | 2026-12-01：按首轮 Web 审阅反馈修复——工具栏改 SVG 图标与文件端一致；矩形/椭圆/箭头/直线/画笔真实形状预览 + 起终点锚点 + 实时尺寸 + Shift 锁定；图形标注只有边框可点、不再拦截页面元素；移除「本页通过」与页面清单，面板只保留标注记录，消息只聚合有标注的页面（selftest 12 项通过） |
| Web 演示站 v1 | 2026-12-01：`web-intro/` 三页官网 + `review-sdk.js` Web 审阅演示（selftest 9 项通过）；用于验证 M3 的 Web 交互、页面清单/覆盖率与消息格式 |
| 0.1.15 | 按 UX 评审修复 6 处：① 右栏卡片点击会滚动到标注位置并显示选中态；② 气泡改颜色/样式在原地更新（不再重置拖动位置与光标）；③ 历史模式右栏加「← 返回标注列表」，只读时点历史直接退出；④ 线/箭头/画笔增加 16px 透明命中区，移动可撤销并限制在页面内；⑤ 去掉 HUD 死按钮「☰」，HUD 颜色点会作用于当前打开的标注；⑥ 头部去掉构建 badge，版本号加「版本」前缀，快捷键角标加大 |
| 0.1.14 | 修复桌面端**顶部按钮"点了没反应"**：Electron 窗口拖拽区按几何生效、不按 z-index，全屏 overlay 顶部与窗口拖拽区重叠会吞掉点击；overlay 根节点声明 `-webkit-app-region:no-drag` + `data-window-drag-exclude`，并让头部避开 macOS 红绿灯安全区 |
| 0.1.13 | 所有标注默认"都需要修改"——移除气泡里的必改/建议/疑问三选项；消息改为"共 N 条意见，都需要修改"；气泡定位不再遮挡被标注对象（pin 可拖动），拖动 pin 自动收起气泡，气泡头部也可拖动 |
| 0.1.11 | 历史改为**右栏内切换**：点「历史 N」右栏直接切换为版本列表（不再弹浮动面板，排除 z-index/弹层不可见问题），点版本进入只读视图；按钮进入激活态；返回后右栏切回标注列表 |
| 0.1.10 | 历史入口收敛：只保留头部右上角「历史 N」一个点击入口；移除右栏「历史 →」重复按钮，版本号 chip 恢复为纯展示 |
| 0.1.9 | 历史入口加固：头部按钮防溢出、版本 chip 可点、右栏新增「历史 N →」入口、历史行显式「查看 →」、历史操作错误可见；只读视图增加固定「返回当前版本（Esc）」按钮 |
| 0.1.8 | 历史版本可点击：保存每版文本快照（≤200KB），点击历史版本进入**只读还原视图**（旧内容 + 该版标注位置），带"返回当前版本"；页面批注框可从数字气泡拖动（组级命中区域） |
| 0.1.7 | 版本绑定：标注随文件版本归档历史（20 版），头部版本 chip + 历史面板；发送带版本号；旧数据迁移 |
| 0.1.6 | 批注工具双模式：划词=段落批注；空白点击=插入页面批注框（编号气泡） |
| 0.1.5 | 对齐截图工具：真实形状预览 + 起终点锚点 + 实时尺寸 + Shift 锁定 + 图形移动/删除 |
| 0.1.4 | 修拖拽预览一律矩形、箭头方向丢失；文字工具实时上屏；空批注降级高亮 |
| 0.1.3 | 发送后自动关闭审阅回到对话 |
| 0.1.2 | 修长文档上绘图工具"没生效"（归一化阈值 → 像素阈值）；创建 toast |
| 0.1.1 | 修 `remote.workspaceFiles` 未注入；读取路径 cwd 相对优先 |
| 0.1.0 | M1 第一版：入口 + 全屏工作台 + 12 工具 + 气泡/索引 + 发送 |

---

## 附录 A：平台事实速查

- Client slot 116 个；关键：`sidebar.right.tab.document.actions`（带 `absolutePath`）、`conversation.composer.dock`（固定 overlay 需 portal）、`sidebar.right.pane.tab`、`shell.overlay`。
- 消息：`SessionFace.prompt(content,'queue'|'steer')`；content 仅 `text | image{base64} | file{receiptId}`；Client 侧 `inputActions.setDraft/submit`。
- 文件：`remote.workspaceFiles.read(sessionId,path,{offset?},{signal})` → `{stat(version), text, offset, lines, eof}`；`readBytes` 同理。
- Host 路由：`ctx.webServer.register/registerUpgrade`（路由自管鉴权/CORS）。
- Host 注入消息：`ctx.agents.get(sessionId).followup(createUserMessage(...))`。
- 存储：`defineDomain` + `ctx.storageDomain.open()`；投影：`ctx.sessionProjections.register({...,wire:{view}})`。
- 打包：`dsh.client{platform:'web'}`；`client.js` 为 `window.__ModuleLoader__.load({id, factory(require){...}})`；React 来自冻结模块表。
- **桌面窗口拖拽区**：DSH 用 `data-window-drag` / `-webkit-app-region:drag` 定义窗口拖动区，Electron 的 app-region 按**几何**生效、不按 z-index；全屏 overlay 若覆盖顶部拖拽区，顶部按钮点击会被当成"拖窗口"吞掉。DSH 自带全屏 overlay 用 `-webkit-app-region:initial` 规避；第三方 overlay 应给根节点 `-webkit-app-region:no-drag`（或 `data-window-drag-exclude`）并从 `body` 挂载。

## 附录 B：文件与素材

| 路径 | 内容 |
|---|---|
| `plugin/dsh-context-flow/` | 已安装插件源码（client.js / package / locale / icon / DETAIL） |
| `prototype/review-prototype.html` | 文件端交互原型（12 工具 / 版本状态 / `#selftest`） |
| `prototype/external-browser-review.html` | Web 逐页审阅原型（`#demo`/`#round2`/`#sent`） |
| `prototype/archive-v1-review-prototype.html` | v1 交互存档 |
| `research/dsh-platform.md` | 平台扩展点事实 + 源码证据 |
| `research/prior-art.md` | 竞品/社区插件调研 + schema 建议 |
| `docs/images/prototype-*.png` | 原型截图 |
| `web-intro/` | **Web 审阅演示站 / 产品官网**（三页：产品 / 能力 / 路线图；含 standalone Web 审阅 SDK 与 DSH bridge） |
| `docs/images/web-intro-*.png` | 演示站与 Web 审阅截图 |
| `docs/samples/q3-report.pdf` | PDF 审阅示例（6 页：封面 / 目录摘要 / 背景数据 / 方案 / 成本压测 / 里程碑风险附录，含文字层） |
| `docs/samples/q3-chart.png` | 图片审阅示例（区域标注） |
| `docs/samples/q3-report.html` | HTML 审阅示例（3 页，含表格与 KPI） |
| `docs/samples/q3-brief.docx` | Word 审阅示例（标题 / 列表 / 表格） |
| `docs/samples/q3-deck.pptx` | PPT 审阅示例（4 页幻灯片） |
| `docs/samples/q3-data.xlsx` | Excel 审阅示例（2 个工作表） |
