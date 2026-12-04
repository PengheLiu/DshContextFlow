# 回流 · Context Flow

**把审阅意见变成上下文，回送到对话。**

> Review deliverables in place — annotations on Markdown, PDF, images, HTML, Word, PPT and Excel become one context message back to the current DSH conversation. The agent starts fixing immediately.

[![npm](https://img.shields.io/npm/v/dsh-context-flow)](https://www.npmjs.com/package/dsh-context-flow)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![DSH](https://img.shields.io/badge/DSH-%E2%89%A50.2.2--rc.5-6C47FF)](https://github.com/deepseek-ai)
[![Plugin index](https://img.shields.io/badge/plugin--index-format%201-2F6BFF)](market/index.json)

![审阅工作台](docs/images/review-html.png)

## 为什么做这个

交付物（方案、报告、页面、表格）发给 agent 审阅时，反馈通常散落在聊天里：一句「第 3 页那个数不对」，agent 要找半天上下文；改完后版本又变了，上一轮意见漂到新内容上。

回流把「审阅」和「对话」接成一个闭环：

1. 在交付物上**原位标注**（划词、圈选、批注、画图）；
2. 点「发送」→ 意见按页/行/区域聚合为**一条结构化消息**，回到当前会话；
3. agent 立即开始逐条修改，改完重新交付；
4. 文件版本一变，旧标注自动归档，新版本从空白开始。

## 界面预览

| 文件审阅（HTML / Office / PDF 同一套交互） | 网页审阅（Web SDK） |
|---|---|
| ![HTML 审阅](docs/images/review-html.png) | ![Web 审阅](docs/images/web-intro-review.png) |
| ![Office 审阅](docs/images/review-office.png) | ![官网首页](docs/images/web-intro-hero.png) |

## 核心能力

- **一套标注语言**：12 个工具（选择 / 高亮 / 下划线 / 删除线 / 批注 / 矩形 / 椭圆 / 箭头 / 直线 / 画笔 / 序号 / 文字）+ 4 色 + 统一批注气泡；
- **交互完全统一**：文件与网页、PDF 与 Office 使用同一套工具栏、气泡、标注索引、发送消息格式；
- **文字可精确选中**：PDF / Office 文字层按 **token 逐字符** 建立，选中几个字就只高亮几个字；
- **版本绑定**：文件版本变化 → 旧标注整版归档到「历史版本」，新版本从空白开始；历史版本只读回看；
- **发回对话**：消息带文件版本、按页/行/区域排序、引用原文与批注正文；发送后自动关闭审阅；
- **空标注自动取消**：空批注框、空图形（矩形/椭圆/箭头/直线/画笔）不写内容就关闭，直接取消痕迹；
- **即时缩放**：50%–250%，`⌘+ / ⌘- / ⌘0`，基于 transform，不重排内容、不漂移标注；
- **Web 审阅 SDK**：接入自有网页（站内/开发服务器），意见经本机 bridge 直接回到当前 DSH 对话；
- **本地优先**：PDF / Office / HTML 均在本机渲染；除安装 npm 依赖外不联网。

## 支持的 artifact

| 类型 | 扩展名 | 预览方式 | 文字选择 | 锚点 |
|---|---|---|---|---|
| Markdown / 纯文本 | `.md` `.markdown` `.mdx` `.txt` | 自研渲染：标题 / 列表 / 任务列表 / 多行引用 / 代码 / GFM 表格 / 图片 / 链接 | ✅ 原生划词 | 约第 N 行 + 引用 |
| PDF | `.pdf` | Host 侧 pdf.js 逐页栅格化 | ✅ token 文字层（逐字符） | 第 N 页 / 第 N–M 页 |
| 图片 | `.png` `.jpg` `.jpeg` `.gif` `.webp` `.bmp` | `<img>` 直接渲染 | ❌（区域标注） | 图片区域 |
| HTML | `.html` `.htm` | Chrome headless 打印为分页 PDF | ✅ token 文字层 | 第 N 页 / 区域 |
| Word | `.docx` | DSH 内置 officeKit（LibreOffice）→ PDF | ✅ token 文字层 | 第 N 页 / 区域 |
| PowerPoint | `.pptx` | 同上 | ✅ token 文字层 | 第 N 页 / 区域 |
| Excel | `.xlsx` | 同上 | ✅ token 文字层 | 第 N 页 / 区域（非单元格级） |
| 网页 | 接入 Web 审阅 SDK 的页面 | 浏览器原生 | ✅ 原生划词 | route / selector |

> 传统 `.doc` / `.ppt` / `.xls` 未支持；扫描件 PDF（无文字层）只能区域标注；HTML 为打印分页态审阅。

## 安装

### 方式一：npm 直装（推荐）

```sh
dsh plugin --profile desktop add dsh-context-flow
```

已发布到 npm：[dsh-context-flow@0.4.6](https://www.npmjs.com/package/dsh-context-flow)。

### 方式二：插件市场索引

1. 打开 DSH → **Plugins** → **Experimental plugins** → 开启 **Custom plugin indexes**；
2. 切到 **Discover** → **Add index source** → 填入：
   ```
   https://pengheliu.github.io/DshContextFlow/index.json
   ```
3. 搜索「回流 / Context Flow」→ **Install**（索引来源为 npm）；
4. 刷新页面，在文件预览工具栏点击「✎ 回流」。

### 方式三：GitHub 直接安装（无需 npm）

```sh
# 使用索引里的 commit（推荐，内容固定）
dsh plugin --profile desktop add "git+https://github.com/PengheLiu/DshContextFlow.git#29c0f12c36e67e4bb4d9ca32e18f5b434bbb9de1&path:plugin/dsh-context-flow"

# 或使用 main（跟随最新代码，不保证稳定）
dsh plugin --profile desktop add "git+https://github.com/PengheLiu/DshContextFlow.git#main&path:plugin/dsh-context-flow"
```

### 方式四：GitHub Release 压缩包

下载 [dsh-context-flow-0.4.6.tgz](https://github.com/PengheLiu/DshContextFlow/releases/download/v0.4.6/dsh-context-flow-0.4.6.tgz)：

```sh
dsh plugin --profile desktop add ./dsh-context-flow-0.4.6.tgz
```

### 方式五：本地目录 / 压缩包

```sh
dsh plugin --profile desktop add ./plugin/dsh-context-flow
# 或
npm pack plugin/dsh-context-flow   # 生成 dsh-context-flow-0.4.6.tgz
dsh plugin --profile desktop add ./dsh-context-flow-0.4.6.tgz
```

桌面端也可以在 **Plugins** → **Add plugin** 选择本地目录。

## 使用

### 文件审阅

1. 在 DSH 右侧打开支持的文件预览；
2. 工具栏点 **✎ 回流**；
3. 划词 / 圈选 / 批注（12 工具）；
4. 点 **发送 N 条并回到对话** —— 意见进入当前会话，agent 开始处理。

发送后的消息示例：

```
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

### Web 审阅

在自有网页中引入 `web-intro/assets/review-sdk.js`（参考本仓库 `web-intro/` 的接入方式），页面右上角出现「✎ 回流」；标注后经本机 bridge（`POST /dsh-context-flow/web-feedback`）回到当前 DSH 会话。

## 架构

```
┌──────────────────────────── DSH Desktop / Web ────────────────────────────┐
│                                                                           │
│  Client (client.js)                          Host (index.js)              │
│  ┌──────────────────────────────┐            ┌────────────────────────────┐│
│  │ 审阅工作台（全屏 overlay）    │            │ /dsh-context-flow/image    ││
│  │ · 12 工具 / 气泡 / 索引      │            │ /document-info|page|text   ││
│  │ · 版本绑定 / 历史 / 缩放      │ ── HTTP ──▶ │ /pdf-* /web-feedback       ││
│  │ · 文字层 / 标注层            │  loopback  │                            ││
│  └──────────────────────────────┘            │ pdf.js + @napi-rs/canvas   ││
│                                              │ officeKit（LibreOffice）   ││
│                                              │ Chrome print-to-pdf（HTML）││
│                                              └────────────────────────────┘│
│                                                                           │
│  文件预览工具栏「✎ 回流」  ← slot: sidebar.right.tab.document.actions     │
└───────────────────────────────────────────────────────────────────────────┘
```

- Host 侧把 PDF / Office / HTML 统一变成**分页 PDF**，再栅格化为页面图片并提取 token 文字层；
- Client 侧只处理「分页 + 文字层 + 标注」的统一模型，因此所有格式交互一致；
- Office 直接复用 DSH 自带 officeKit（LibreOffice），不经过 HTML 中转；
- 标注持久化在 `localStorage`（按会话 + 文件路径），文件版本变化时归档。

## 仓库结构

```
.
├── plugin/dsh-context-flow/       # DSH bundle（Host + Client）
│   ├── index.js                   # Host：PDF/Office/HTML 渲染、路由、web bridge
│   ├── client.js                  # Client：全屏审阅工作台
│   ├── cordis.patch.yml           # bundle patch
│   ├── locale/ docs/ icon.svg     # 展示元数据 / 详情页 / 图标
│   ├── vendor/                    # pdf.js（Apache-2.0）
│   └── convert/                   # Office → HTML 兜底转换脚本
├── market/                        # DSH plugin index（format 1）+ 图标
├── web-intro/                     # 产品介绍站 + Web 审阅 SDK
├── docs/
│   ├── review-plugin-design.md    # 设计与版本演进
│   ├── artifact-regression.md     # 全量回归报告
│   ├── publish-market.md          # 上架指南
│   └── samples/                   # 各格式审阅示例文件
├── scripts/                       # 索引生成 / 校验、CDP 验证脚本
└── README.md
```

## 开发与验证

```sh
# 语法检查
node --check plugin/dsh-context-flow/index.js
node --check plugin/dsh-context-flow/client.js

# 市场索引
node scripts/gen-market-index.mjs --version 0.4.5 --timestamp "$(date +%s)"
ELECTRON_RUN_AS_NODE=1 "$DSH_NODE_EXECUTABLE" scripts/validate-market-index.mjs market/index.json

# 安装到本地 profile（开发）
dsh plugin --profile desktop add ./plugin/dsh-context-flow
```

回归覆盖：Markdown / PDF / 图片 / HTML / Word / PPT / Excel 七类 artifact 的 12 工具、页数与 token、部分选中高亮几何、空标注取消、图形/批注保留、缩放、刷新、发送消息、版本归档与历史只读。详情见 [artifact-regression.md](docs/artifact-regression.md)。

## 兼容性与限制

- 运行于 **DSH Desktop / Web** profile（需要 `webServer` 能力），已在 DSH `0.2.2-rc.5` 上回归；
- Office 保真度依赖 DSH 内置 officeKit（LibreOffice），无 kit 的 SDK 环境回退转换器；
- HTML 审阅依赖本机 Chrome；HTML 为打印分页结果，不是可交互页面；
- 扫描件 PDF 无文字层 → 只能区域标注；
- PDF / Office 历史版本只保留标注记录，不保存画面快照；
- Excel 锚点为页/区域级，不是单元格级；
- Host 侧渲染依赖 `@napi-rs/canvas`（随 npm 依赖安装）。

## Roadmap

- [ ] 结构化审阅数据迁移到 Host 侧存储，agent 可回读历史审阅并声明处理结果；
- [ ] Office 单元格级锚点；
- [ ] 可视页懒加载 / 超大 PDF 性能优化；
- [ ] 更多 Web 审阅 SDK 接入方式（Vite/Next 构建注入）；
- [ ] 插件市场索引托管与多版本回退体验完善。

## 致谢

- [pdf.js](https://github.com/mozilla/pdf.js)（Apache-2.0）
- [@napi-rs/canvas](https://github.com/Brooooooklyn/canvas)（MIT）
- DSH 内置 officeKit（LibreOffice）

## License

[MIT](LICENSE) · 第三方组件声明见 [THIRD_PARTY_NOTICES.md](plugin/dsh-context-flow/THIRD_PARTY_NOTICES.md)
