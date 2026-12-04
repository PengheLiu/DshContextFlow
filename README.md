<div align="center">

<img src="plugin/dsh-context-flow/icon.svg" width="88" alt="回流 · Context Flow" />

# 回流 · Context Flow

**把审阅意见变成上下文，回送到对话。**
**为「让 agent 写报告 / 建官网 / 做方案，然后反复检查交付物」的人而设计。**

Review Markdown, PDF, images, HTML, Word, PPT and Excel in place — every annotation returns
to the current conversation as one structured message, and the agent starts fixing immediately.

[![npm version](https://img.shields.io/npm/v/dsh-context-flow?color=2f6bff&label=npm)](https://www.npmjs.com/package/dsh-context-flow)
[![npm downloads](https://img.shields.io/npm/dm/dsh-context-flow?color=2f6bff)](https://www.npmjs.com/package/dsh-context-flow)
[![GitHub stars](https://img.shields.io/github/stars/PengheLiu/DshContextFlow?style=social)](https://github.com/PengheLiu/DshContextFlow)
[![License: MIT](https://img.shields.io/badge/license-MIT-2f6bff)](LICENSE)
[![DSH](https://img.shields.io/badge/DSH-%E2%89%A50.2.2--rc.5-7c5cff)](https://github.com/deepseek-ai)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-0f9d63)](https://github.com/PengheLiu/DshContextFlow/issues)

[npm](https://www.npmjs.com/package/dsh-context-flow) ·
[插件市场索引](https://pengheliu.github.io/DshContextFlow/index.json) ·
[产品官网](https://pengheliu.github.io/DshContextFlow/) ·
[Release](https://github.com/PengheLiu/DshContextFlow/releases) ·
[Issues](https://github.com/PengheLiu/DshContextFlow/issues)

</div>

![回流审阅工作台](docs/images/site-v046-hero.png)

> **DeepSeek Harness（DSH）插件**：在交付物上原位批注，点「发送」后意见按页 / 行 / 区域聚合成一条上下文消息回到当前对话，agent 立刻开始修改。文件、PDF、Office、网页共用同一套标注语言。
>
> **面向谁**：正在用 agent 写报告 / 方案 / 白皮书，建设官网 / 落地页，或做 PPT / Word / Excel 交付物的人。你需要一轮轮检查 agent 的产出是否合格、哪里有内容或格式问题——回流把每次检查变成下一轮修改的上下文。

---

## 它到底做什么

> **一句话：把「你指着说的问题」翻译成 agent 能直接执行的上下文。**

审阅一份报告或一个网站，用户真正要做的其实只有三件事：

1. **指位置**：是这段文字、这个表格、这张图、这个按钮——用鼠标划词或圈选，而不是打字描述「第 3 页那个图下面右边第二列」；
2. **说问题**：在原位写「单位错了」「改成 62%」「间距太挤」，意见和位置天然绑在一起，不用在聊天里补上下文；
3. **一次交代清楚**：把这一轮所有意见按页 / 行 / 区域收好，一次发回，agent 逐条处理。

**纯文本对话恰恰最不擅长这三件事**：

- 「表格右边第二列下面那个数字」——你自己看完都未必能一次说清，agent 更容易理解偏；
- 间距、对齐、颜色、图表样式、页面布局这些**视觉问题，用文字描述成本极高**；
- 聊几轮之后，哪条意见对应哪一版、改没改，上下文开始丢失；
- 截图 + 手工标注倒是直观，但和对话是割裂的，agent 还要从图片里重新理解一遍。

**回流做的事**：把审阅动作（划词、圈选、画箭头、写批注）转换成一条**结构化上下文消息**——带文件版本、页 / 行号、引用原文、区域位置和你的意见，直接回到当前对话。用户不需要解释「在哪里」，agent 不需要猜「指什么」。

| 场景 | 在对话框里描述 | 用回流审阅 |
|---|---|---|
| 报告数字/单位错 | 「第 3 页那个表格，好像单位不太对，你检查下」 | 选中数字 → 批注「单位应为万元；与第 6 页合计不一致」 |
| 官网按钮/间距/颜色 | 「首页那个蓝色按钮有点怪，间距也再调调」 | 圈选按钮 + 箭头 → 批注「换成品牌绿 #0f9d63；与卡片间距 24px」 |
| 多页多意见 | 拆成很多条消息，容易漏、容易忘 | 一次发送，按页/行/区域聚合，版本绑定，历史可回看 |

## 谁需要它

| 你在用 agent 做什么 | 你反复检查什么 | 回流怎么帮你 |
|---|---|---|
| 写 Q3 报告、方案、白皮书 | 数据口径、结论、错别字、表格单位、页眉页脚、排版 | 逐页划词 / 圈选批注，意见按页回到对话，agent 按页修改 |
| 建设官网、落地页、产品介绍站 | 文案、信息架构、CTA、视觉细节、响应式、死链 | 浏览器里逐页审阅，跨页意见汇总为一条消息回到对话 |
| 做 PPT / Word / Excel / PDF 交付物 | 图表、数字、版式、页数、里程碑 | officeKit / PDF 原生逐页渲染后审阅，交互与文本一致 |

**不合适的情况**：只需要一次性生成、不需要人工验收的内容；只在对话里讨论、不看文件；只需要归档不需要批注的场景。

## 用户故事

### 故事一 · 一份 Q3 报告，反复改了 4 轮

1. 你让 agent 把数据写成一份 PDF 报告，它交付了 v1（6 页）；
2. 你打开「回流」逐页检查：第 1 页结论口径不对、第 3 页表格缺单位、第 5 页图表标题写错、第 6 页里程碑没有负责人；
3. 划词、圈选、批注，一次性发送 8 条意见——agent 收到的是「第几页、引用原文、你的意见」，不是「第 3 页那个图下面」；
4. agent 按页修改并交付 v2；v1 的 8 条意见自动归档到历史版本；
5. 你继续审 v2，直到通过。每一轮意见都能回看，不会「聊着聊着忘了上一版说过什么」。

### 故事二 · 一个 3 页官网，跨页一起审

1. 你让 agent 建一个 3 页官网（首页 / 功能 / 路线图）；
2. 在浏览器里开启 Web 审阅：首页 Hero 文案太长、功能页对比表缺一行、路线图版本号过期；
3. 发送后，三页意见按页面分组回到当前对话；agent 按页面修改并重新交付；
4. 下一轮只审改动页，历史版本记录保留。

## 为什么做这个

把方案、报告、页面交给 agent 审阅时，反馈往往散在聊天里：「第 3 页那个数不对」「表格第二行要改」——agent 需要猜位置，改完版本又变了，上一轮意见漂到新内容上。

回流把「审阅 → 对话 → 修改 → 重新交付」接成一个闭环：

- **位置由插件产生**：划词锚定原句、画框锚定区域，消息自动带引用、页 / 行号或 selector；
- **交互完全统一**：Markdown、PDF、图片、HTML、Word、PPT、Excel 与网页共用 12 工具、同一个气泡、同一条消息格式；
- **版本优先于重锚**：文件一改，旧标注整版归档为历史版本，新版本从空白开始，随时只读回看；
- **本地优先**：渲染、标注、历史都在本机完成（Host 只做本地渲染与回传），没有浏览器扩展、没有额外服务。

## 功能亮点

- ✍️ **一套标注语言**：选择 / 高亮 / 下划线 / 删除线 / 批注 / 矩形 / 椭圆 / 箭头 / 直线 / 画笔 / 序号 / 文字，12 工具 + 4 色 + 统一批注气泡。
- 📄 **七类交付物**：Markdown / 文本、PDF、图片、HTML、Word、PPT、Excel；文件与网页使用同一个审阅内核。
- 🎯 **逐字符文字层**：PDF 与 Office 按 token 建文字层，选中几个字就只高亮几个字，不会整行变黄。
- 🔁 **版本绑定 + 历史只读**：产物更新自动归档旧标注；历史版本可回看当时提了什么。
- 📨 **一条消息回到对话**：按页 / 行 / 区域排序，带引用原文与批注正文；发送后自动关闭审阅。
- 🧹 **空标注自动取消**：空批注框、空图形（矩形 / 椭圆 / 箭头 / 直线 / 画笔）不写内容即取消，不留痕迹。
- 🔍 **即时缩放**：50%–250%，`⌘+` / `⌘-` / `⌘0`，transform 缩放不重排内容、不漂移标注。
- 🌐 **Web 审阅 SDK**：站点内嵌 SDK，意见经本机 bridge 直接回到当前 DSH 对话。
- 🖥️ **原生 Office 渲染**：直接复用 DSH 内置 officeKit（LibreOffice）产出 PDF，保真度与 DSH 预览一致。
- 🔒 **隐私**：标注与历史默认存本机 `localStorage`，按会话 + 文件隔离；不上传远端。

## 快速开始

```sh
# npm 直装（推荐）
dsh plugin --profile desktop add dsh-context-flow

# 或在 DSH 中：Plugins → Experimental plugins → Custom plugin indexes
# 添加 https://pengheliu.github.io/DshContextFlow/index.json → Install
```

打开 DSH 文件预览 → 工具栏点 **「✎ 回流」** → 划词 / 圈选 / 批注 → **发送 N 条并回到对话**。

## 支持的交付物

| 类型 | 扩展名 | 预览方式 | 锚点 |
|---|---|---|---|
| Markdown / 纯文本 | `.md` `.markdown` `.mdx` `.txt` | 自研渲染：标题 / 列表 / 任务列表 / 多行引用 / 代码 / GFM 表格 / 图片 / 链接 | 引用 + 约第 N 行 |
| PDF | `.pdf` | Host pdf.js 逐页栅格化 + token 文字层 | 第 N 页 / 第 N–M 页 |
| 图片 | `.png` `.jpg` `.jpeg` `.gif` `.webp` `.bmp` | `<img>` 直接渲染 | 图片区域 |
| HTML | `.html` `.htm` | Chrome headless 打印为分页 PDF | 第 N 页 / 区域 |
| Word | `.docx` | DSH 内置 officeKit（LibreOffice）→ PDF | 第 N 页 / 区域 |
| PowerPoint | `.pptx` | 同上 | 第 N 页 / 区域 |
| Excel | `.xlsx` | 同上 | 第 N 页 / 区域（非单元格级） |
| 网页 | 接入 Web 审阅 SDK 的页面 | 浏览器原生 | route / selector |

> 传统 `.doc` / `.ppt` / `.xls` 不支持；扫描件 PDF 无文字层时只能区域标注；HTML 为打印分页态审阅。

## 一次完整闭环

| 1 · 原位标注 | 2 · 发送回对话 | 3 · 重新交付 |
|---|---|---|
| ![审阅](docs/images/review-html.png) | 消息按页 / 行 / 区域聚合 | 文件版本更新，旧标注归档 |
| 划词、圈选、批注，无需截图或描述位置 | 带引用、页号、批注正文进入当前会话 | agent 逐条修改后重新交付，从空白开始下一轮 |

发送后的消息示例：

```text
我审阅了 q3-review-test.docx（版本 17963517），共 3 条意见（回流），都需要修改。
请逐条处理；不认同的请说明理由，改完重新交付。

R1 · 高亮 · 第 1 页
引用：
> 命中率 62%

R2 · 矩形 · 第 1 页区域
意见：这张图需要补充数据来源

R3 · 批注 · 第 2 页区域（批注框）
意见：里程碑负责人还没有确定
```

## 界面

| HTML / Office / PDF 同一套交互 | Markdown 审阅 |
|---|---|
| ![HTML 审阅](docs/images/review-html.png) | ![Markdown 审阅](docs/images/review-file.png) |
| ![Office 审阅](docs/images/review-office.png) | ![Web 审阅](docs/images/web-intro-review.png) |

## 工作原理

```text
┌──────────────────────── DSH Desktop / Web ────────────────────────┐
│                                                                   │
│  Client（client.js）                     Host（index.js）          │
│  ┌────────────────────────┐             ┌────────────────────────┐│
│  │ 全屏审阅工作台          │             │ /dsh-context-flow/...  ││
│  │ · 12 工具 / 气泡 / 索引 │  loopback   │ · pdf.js + canvas      ││
│  │ · 版本 / 历史 / 缩放    │ ──────────▶ │ · officeKit(LibreOffice)││
│  │ · 文字层 / 标注层       │             │ · Chrome print(HTML)   ││
│  └────────────────────────┘             └────────────────────────┘│
│                                                                   │
│  文件预览工具栏「✎ 回流」 ← slot: sidebar.right.tab.document.actions│
└───────────────────────────────────────────────────────────────────┘
```

Host 将 PDF / Office / HTML 统一变成 **分页 PDF + token 文字层**；Client 只处理「分页 + 文字层 + 标注」的统一模型，因此所有格式交互一致。Office 直接使用 DSH 内置 officeKit（LibreOffice），不经过 HTML 中转。

## Web 审阅

在自有页面引入 `web-intro/assets/review-sdk.js`，页面右上角出现「✎ 回流」：

- 12 工具 + 划词快捷条 + 页面批注 + 跨页记录 + 版本历史；
- 意见经 `POST /dsh-context-flow/web-feedback` 本机 bridge 回到**当前 DSH 会话**；
- 不需要浏览器扩展，也不依赖第三方服务。

参考接入：[web-intro/](web-intro/)（官网本身就是 Web 审阅的演示页面）。

## 安装方式

### npm（推荐）

```sh
dsh plugin --profile desktop add dsh-context-flow
```

### 插件市场索引

DSH → **Plugins** → **Experimental plugins** → 开启 **Custom plugin indexes** → **Discover → Add index source**：

```text
https://pengheliu.github.io/DshContextFlow/index.json
```

### GitHub / Release / 本地

```sh
# 固定 commit（无需 npm）
dsh plugin --profile desktop add "git+https://github.com/PengheLiu/DshContextFlow.git#29c0f12c36e67e4bb4d9ca32e18f5b434bbb9de1&path:plugin/dsh-context-flow"

# Release tarball
dsh plugin --profile desktop add ./dsh-context-flow-0.4.6.tgz

# 本地目录
dsh plugin --profile desktop add ./plugin/dsh-context-flow
```

桌面端也可以在 **Plugins** → **Add plugin** 选择本地目录。

## 文档

| 文档 | 内容 |
|---|---|
| [artifact-regression.md](docs/artifact-regression.md) | 七类 artifact 的全量回归报告（工具、渲染、标注、版本、消息） |
| [review-plugin-design.md](docs/review-plugin-design.md) | 设计演进、版本模型、交互决策 |
| [publish-market.md](docs/publish-market.md) | npm / 插件市场发布与更新流程 |
| [plugin README](plugin/dsh-context-flow/README.md) | npm 包说明 |
| [market/index.json](market/index.json) | DSH format 1 插件索引 |

## 开发与验证

```sh
node --check plugin/dsh-context-flow/index.js
node --check plugin/dsh-context-flow/client.js

# 市场索引
node scripts/gen-market-index.mjs --version 0.4.6 --timestamp "$(date +%s)"
ELECTRON_RUN_AS_NODE=1 "$DSH_NODE_EXECUTABLE" scripts/validate-market-index.mjs market/index.json

# 本地安装开发
dsh plugin --profile desktop add ./plugin/dsh-context-flow
```

回归覆盖 Markdown / PDF / 图片 / HTML / Word / PPT / Excel：12 工具、页数与 token、部分选中高亮几何、空标注取消、图形/批注保留、缩放、刷新、发送消息、版本归档与历史只读。详见 [artifact-regression.md](docs/artifact-regression.md)。

## 兼容性与限制

- 运行于 **DSH Desktop / Web** profile（需要 `webServer` 能力），已在 DSH `0.2.2-rc.5` 上回归；
- Office 保真度依赖 DSH 内置 officeKit（LibreOffice）；无 kit 的 SDK 环境回退转换器；
- HTML 审阅依赖本机 Chrome，且为打印分页结果，不是可交互页面；
- 扫描件 PDF 无文字层 → 只能区域标注；
- PDF / Office 历史版本只保留标注记录，不保存画面快照；
- Excel 锚点为页 / 区域级，不是单元格级；
- 渲染依赖 `@napi-rs/canvas`（随 npm 依赖安装）。

## Roadmap

- [ ] 结构化审阅数据迁移到 Host 侧存储，agent 可回读历史审阅并声明处理结果；
- [ ] Office 单元格级锚点；
- [ ] 可视页懒加载 / 超大 PDF 性能优化；
- [ ] 更多 Web 审阅 SDK 接入方式（Vite / Next 构建注入）；
- [ ] 插件市场多版本回退与自动更新体验完善。

## 贡献与社区

- 🐛 发现 bug / 有功能需求：[开 Issue](https://github.com/PengheLiu/DshContextFlow/issues)
- 🛠 参与开发：阅读 [CONTRIBUTING.md](CONTRIBUTING.md)，提交 PR 前跑语法检查与回归；
- 🔐 安全问题：按 [SECURITY.md](SECURITY.md) 私下报告，不要公开 Issue；
- ⭐ 如果这个项目对你有帮助，欢迎点一个 **Star**；它是这个项目继续迭代的最大动力。

## 致谢

- [pdf.js](https://github.com/mozilla/pdf.js)（Apache-2.0）
- [@napi-rs/canvas](https://github.com/Brooooooklyn/canvas)（MIT）
- DSH 内置 officeKit（LibreOffice）

## License

[MIT](LICENSE) · 第三方组件声明见 [THIRD_PARTY_NOTICES.md](plugin/dsh-context-flow/THIRD_PARTY_NOTICES.md)
