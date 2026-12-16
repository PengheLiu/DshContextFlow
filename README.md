<div align="center">

<img src="docs/images/readme-banner.png" alt="回流 · Context Flow — 指着改，不用描述着改" width="100%">

<br>

<h1>回流 · Context Flow</h1>

<strong>指着改，不用描述着改。</strong>

<p>在报告、PDF、Word、PPT、Excel 和网页上原位批注；一次发送，所有意见带着位置和版本回到当前对话。<br>
让 agent 少猜「第 3 页那个图下面」，直接按锚点逐条修改。</p>

<p>
  <a href="https://www.npmjs.com/package/dsh-context-flow"><img alt="npm" src="https://img.shields.io/npm/v/dsh-context-flow?color=C1442E&label=npm"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-C1442E"></a>
  <a href="#requirements"><img alt="DSH" src="https://img.shields.io/badge/DSH-%E2%89%A50.2.2--rc.5-C1442E"></a>
  <a href="https://github.com/PengheLiu/DshContextFlow/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/PengheLiu/DshContextFlow?color=C1442E&label=stars"></a>
</p>

<p>
  <a href="#demo">30 秒看懂</a> ·
  <a href="#quick-start">快速开始</a> ·
  <a href="https://pengheliu.github.io/DshContextFlow/index.json">插件市场</a> ·
  <a href="https://pengheliu.github.io/DshContextFlow/">产品官网</a> ·
  <a href="#docs">文档</a> ·
  <a href="https://github.com/PengheLiu/DshContextFlow/releases">Releases</a>
</p>

</div>

---

<a name="demo"></a>
## 30 秒看懂回流

**你在交付物上指出的问题，会变成 agent 的下一轮上下文。**

写报告、建官网、做 PPT —— agent 交付后，你总要逐页、逐段检查。位置、间距、颜色、图表样式这些你**一眼能看到的问题，恰恰最难用文字说清**；截图能看见，却不能定位、不能回传、不能留版本。

回流把审阅动作变成结构化上下文：

1. **指位置** —— 划词锚定原句，圈选锚定区域，箭头指向图表。引用、页码、行号、`selector` 由插件生成。
2. **说问题** —— 在原位写一句「单位应为万元」「按钮换成品牌绿」「间距 24px」。意见和位置天然绑定。
3. **一次回传** —— 一轮意见按页 / 行 / 区域排好，一条消息回到当前对话；agent 逐条改，下一版继续审。

<a name="comparison"></a>
### 同一句意见，两种命运

| 你要做的事 | 在对话框里描述 | 在回流里审阅 |
|---|---|---|
| 指位置 | 「第 3 页那个表，右边第二列」 | 选中「62%」；消息带页码与引用原文 |
| 说视觉问题 | 「按钮大一点、间距紧一点、颜色再蓝一点」 | 圈选按钮、箭头指间距、批注写具体值 |
| 一轮多条意见 | 拆成多条消息，容易漏、容易串 | 一次标完，按页聚合为一条消息 |
| 跨版本复审 | 聊几轮后，忘了哪条对应哪一版 | 版本绑定；旧意见整版归档，可回看 |
| 返工 | agent 猜错位置，再来一轮 | agent 按锚点逐条改，少一轮来回 |

> 不是让 agent 更聪明，而是让它**少猜**。

<a name="requirements"></a>
<a name="quick-start"></a>
## 快速开始

> [!NOTE]
> **运行环境**：DSH Desktop 或 Web profile（需要 `webServer` 能力）；已在 DSH `0.2.2-rc.5` 上完成七类交付物回归。
> Office 预览复用 DSH 内置 officeKit（LibreOffice）；HTML 预览需要本机 Chrome；扫描件 PDF 仅支持区域标注。

```sh
# npm 直装（推荐）
dsh plugin --profile desktop add dsh-context-flow

# 或插件市场：Plugins → Experimental plugins → Custom plugin indexes
# 添加 https://pengheliu.github.io/DshContextFlow/index.json → Install
```

**第一次审阅（约 30 秒）**：打开任意文件预览 → 点「✎ 回流」→ 划词 / 圈选 / 批注 → 「发送 N 条并回到对话」。

<details>
<summary>其它安装方式（Release / 固定 commit / 本地目录）</summary>

```sh
# Release tarball
dsh plugin --profile desktop add ./dsh-context-flow-0.6.18.tgz

# 固定 commit（无需 npm）
dsh plugin --profile desktop add "git+https://github.com/PengheLiu/DshContextFlow.git#29c0f12c36e67e4bb4d9ca32e18f5b434bbb9de1&path:plugin/dsh-context-flow"

# 本地目录（开发）
dsh plugin --profile desktop add ./plugin/dsh-context-flow
```
</details>

<a name="message"></a>
## 发送之后，agent 收到什么

不是一堆截图，而是一条人能读、agent 能逐条执行的消息：

```text
我审阅了 q3-review.docx（版本 17963517），共 3 条意见（回流），都需要修改。
请逐条处理；不认同的请说明理由，改完重新交付。

R1 · 高亮 · 第 1 页
引用：
> 命中率 62%
意见：与第 6 页合计不一致；单位应为万元。

R2 · 矩形 · 第 2 页区域
意见：这张图需要补充数据来源。

R3 · 批注 · 第 2 页区域（批注框）
意见：里程碑负责人还没有确定。
```

其中：**版本号**绑定这一轮产物，**R 编号**让 agent 可逐条回应，**引用 / 页码 / 区域**由插件生成——agent 不需要再问「哪一处」。

## 能力

**一套标注语言。** 12 个工具、4 种颜色、一个统一气泡：选择、高亮、下划线、删除线、批注、矩形、椭圆、箭头、直线、画笔、序号、文字。键盘单键切换，换格式不换肌肉记忆。

**一条消息回到对话。** 一轮所有意见按页 / 行 / 区域排序，带文件名、版本、引用原文、锚点与批注，一次进入当前对话。发送后自动关闭审阅。

**七类交付物 + 网页。** Markdown、PDF、图片、HTML、Word、PPT、Excel 原位审阅；网页通过 SDK 接入。同一套工具、同一条消息格式。

还有：截图粘贴到右栏（⌘/Ctrl+V 或右栏「＋ 粘贴截图」；自动压缩、落盘并随消息交给 agent）、右栏每个条目红色 × 一键删除、图标悬停中文提示、序号圆与批注气泡同套纸白底 / 细边 / 数字、逐字符文字层（选中几个字只高亮几个字）、版本绑定 + 历史只读、空批注 / 空图形自动取消、50%–250% 缩放、撤销与标注索引、原生 Office 渲染（officeKit）。

界面遵循 **Proofroom / 纸面审阅** 设计语言：一套 token 派生官网、文件审阅和 Web SDK——纸 `#F6F1E6`、墨 `#1B1915`、朱砂 `#C1442E`；宋体标题 + IBM Plex Sans 正文 + Plex Mono 证据；圆角 0–3px、1px 发丝线、阴影只给纸张和浮层；交互使用 520/17 弹簧物理反馈（按下陷、松开回弹、从锚点生长、可打断），不用线性动画、渐变、毛玻璃或光晕。设计图谱与 AI 约束见 [设计语言](https://pengheliu.github.io/DshContextFlow/design.html)。

> 颜色边界：朱砂 `#C1442E` 是 UI 强调色（品牌印 / 主操作 / 删除）；批注另有黄 `#C9A227`、红 `#C66A5C`、蓝 `#6F91BA`、绿 `#7E9F83` 四支墨，默认黄，由用户选择。插件界面用系统无衬线，交付物保持自身字体与颜色。

<a name="formats"></a>
## 支持的交付物

| 交付物 | 扩展名 | 预览方式 | 锚点 |
|---|---|---|---|
| Markdown / 纯文本 | `.md` `.markdown` `.mdx` `.txt` | 自研渲染（标题 / 表格 / 图片 / 引用） | 引用原文 + 约第 N 行 |
| PDF | `.pdf` | pdf.js 逐页 + token 文字层 | 第 N / N–M 页 + 逐字符引用 |
| 图片 | `.png` `.jpg` `.jpeg` `.gif` `.webp` `.bmp` | 直接渲染 | 图片区域 |
| HTML | `.html` `.htm` | Chrome headless 打印分页 | 第 N 页 / 区域 |
| Word | `.docx` | officeKit → PDF | 第 N 页 / 区域 |
| PowerPoint | `.pptx` | officeKit → PDF | 第 N 页 / 区域 |
| Excel | `.xlsx` | officeKit → PDF | 第 N 页 / 区域（非单元格） |
| 网页 | 接入 Web 审阅 SDK 的页面 | 浏览器原生 | route / selector |

<a name="scenarios"></a>
## 谁适合用

| 你 | 交付物 | 反复检查的是 | 回流给你的 |
|---|---|---|---|
| 写报告 / 方案 / 白皮书 | Markdown · PDF · Word | 数据口径、结论、表格单位、错别字、页眉页脚 | 逐页划词批注，意见按页回流，改完再交付 |
| 建设官网 / 落地页 | HTML · Web SDK | 文案、信息架构、CTA、间距、响应式、死链 | 浏览器内逐页审，跨页意见收成一条消息 |
| 做 PPT / Excel / 运营交付 | PPT · Excel · 图片 | 图表、数字、版式、页数、里程碑 | Office 原生逐页渲染，交互与 PDF 一致 |

**不适合**：一次性生成、不需要人工验收的内容；只在对话里讨论、不看文件；只需要归档、不需要批注的场景。

<a name="web-sdk"></a>
## Web 审阅 SDK

把审阅入口带进你自己的页面。引入两个静态文件，页面出现「回流」；标注经本机 bridge 回到**当前 DSH 会话**——不需要浏览器扩展，也不依赖第三方服务。文件端与网页端共用同一套交互：截图粘贴、右栏红色 × 删除、无填充框选、纸色批注气泡、中文悬停提示、弹簧动效都已同步。

```html
<link rel="stylesheet" href="https://pengheliu.github.io/DshContextFlow/assets/review-sdk.css">
<script src="https://pengheliu.github.io/DshContextFlow/assets/review-sdk.js"></script>
```

> bridge 默认指向本机 DSH；端口不同时，在加载 SDK 前设置
> `window.CFX_BRIDGE_URL = 'http://127.0.0.1:<port>/dsh-context-flow/web-feedback'`。

**产品官网右上角的「✎ 回流」就是它本身**——想先体验再安装，可以直接在官网审阅这一页。参考接入：[web-intro/](web-intro/)。

<a name="how-it-works"></a>
## 工作原理

```mermaid
flowchart LR
  A["交付物<br/>Markdown / PDF / 图片 / HTML / Office"] --> B["Host<br/>pdf.js · officeKit · Chrome print"]
  B --> C["Client 审阅工作台<br/>12 工具 · 文字层 · 标注层 · 版本历史"]
  C --> D[("localStorage<br/>按会话 + 文件隔离")]
  C -- "点发送：一条结构化消息" --> E["当前 DSH 对话"]
  W["已接入 SDK 的网页"] -- "本机 bridge" --> E
```

- **统一模型**：Host 把 PDF / Office / HTML 统一渲染为「分页 + token 文字层」，Client 只处理这一种模型，所以七类交付物交互一致。
- **本地优先**：渲染、标注、历史都在本机完成；只有你点发送时，那条消息进入对话。
- **版本优先于重锚**：文件更新 → 当前标注整版归档为历史版本 → 新版本从空白开始。

<a name="verified"></a>
## 已验证

> [!NOTE]
> **回归**：七类交付物全量回归，覆盖 12 工具、token 选中、版本归档与消息格式，见 [回归报告](docs/artifact-regression.md)。
> **自用**：产品官网本身就是 Web 审阅的演示页——右上角「✎ 回流」用的就是这套 SDK。
> **状态**：0.x 快速迭代；交互与消息格式可能随版本调整，升级前看 [Release notes](https://github.com/PengheLiu/DshContextFlow/releases)。

<a name="docs"></a>
## 文档

| 文档 | 内容 |
|---|---|
| [产品官网](https://pengheliu.github.io/DshContextFlow/) | 真实界面、安装、路线图；官网本身即 Web 审阅演示页 |
| [设计语言](https://pengheliu.github.io/DshContextFlow/design.html) | Proofroom 设计规范：纸 / 墨 / 朱砂、字体、网格、520/17 弹簧动效与可复制 prompt |
| [docs/review-plugin-design.md](docs/review-plugin-design.md) | 设计演进、版本模型、交互决策 |
| [docs/artifact-regression.md](docs/artifact-regression.md) | 七类交付物回归矩阵：渲染、标注、版本、消息 |
| [docs/artifact-regression-v3.md](docs/artifact-regression-v3.md) | V3 全格式 UI 回归：选区、边框、批注钉、截图粘贴、Web SDK 子路径 |
| [docs/publish-market.md](docs/publish-market.md) | npm / 插件市场发布与更新流程 |
| [plugin/dsh-context-flow/README.md](plugin/dsh-context-flow/README.md) | npm 包说明与运行要求 |
| [SECURITY.md](SECURITY.md) | 安全问题私下报告 |

<a name="limits"></a>
## 边界与限制

清楚边界，比夸大能力更有用。

- **运行环境**：DSH Desktop / Web（`webServer` 能力）；已在 `0.2.2-rc.5` 回归，其他版本未逐一验证。
- **Office**：保真度依赖 DSH 内置 officeKit（LibreOffice）；缺少 officeKit 的 SDK 环境会回退转换器。
- **HTML**：本机 Chrome 打印的分页结果，是静态分页态，不是可交互页面。
- **扫描件 PDF**：无文字层时只能区域标注。
- **Excel**：锚点是页 / 区域级，不是单元格级。
- **历史版本**：PDF / Office 只保留标注记录，不保存画面快照。
- **旧格式**：不支持传统 `.doc` / `.ppt` / `.xls`。
- **数据**：本地优先意味着不跨设备同步；清除浏览器存储会丢失标注历史。
- **版本**：插件处于 0.x，交互与消息格式可能随版本调整。

<a name="roadmap"></a>
## Roadmap

**已完成**

- [x] 七类交付物 + 网页的统一审阅
- [x] 12 工具 / 4 色 / 版本归档 / 历史只读
- [x] 一条结构化消息回到当前对话
- [x] Web 审阅 SDK（官网已在使用）

**接下来**

- [ ] 审阅数据迁移到 Host 侧存储：agent 可回读历史审阅并声明处理结果
- [ ] Office 单元格级锚点
- [ ] 超大 PDF 的懒加载与性能
- [ ] SDK 接入方式：Vite / Next 构建注入
- [ ] 插件市场多版本回退与自动更新体验

<a name="contributing"></a>
## 贡献

回流还在早期，最有价值的贡献是**真实场景**。

- **Bug / 需求**：开 [Issue](https://github.com/PengheLiu/DshContextFlow/issues)，附 DSH 版本、文件类型、复现步骤；有标注截图更好。
- **代码**：阅读 [CONTRIBUTING.md](CONTRIBUTING.md)；提交前跑 `node --check` 和回归清单。
- **安全**：按 [SECURITY.md](SECURITY.md) 私下报告，不要开公开 Issue。
- **场景**：如果你有典型的审阅流程，欢迎在 Issue 里描述——它会直接影响 Roadmap。

<div align="center">

如果回流帮你少描述了一轮位置，点一个 **Star** 就是最直接的支持。

[Star](https://github.com/PengheLiu/DshContextFlow/stargazers) · [Watch releases](https://github.com/PengheLiu/DshContextFlow/releases)

</div>

## 致谢

- [pdf.js](https://github.com/mozilla/pdf.js) — PDF 渲染与 token 文字层
- [@napi-rs/canvas](https://github.com/Brooooooklyn/canvas) — 原生画布
- DSH 内置 officeKit（LibreOffice）— Office 渲染

## License

[MIT](LICENSE) · 第三方组件声明见 [THIRD_PARTY_NOTICES.md](plugin/dsh-context-flow/THIRD_PARTY_NOTICES.md)
