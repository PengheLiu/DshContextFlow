# 回流 · Context Flow — Artifact 全量回归报告（V2）

- 日期：2026-12-04（V2：Markdown 表格渲染修复后复测）
- 插件版本：`0.4.4`（Host build `0.4.4`，Client build `0.4.4`）
- 运行环境：DSH Desktop `0.2.2-rc.5`，profile `desktop`，Host HTTP `127.0.0.1:59601`
- Office 渲染：DSH 内置 `officeKit`（LibreOffice）+ PDF 逐页管线
- 回归方式：真实 Host 路由 + 浏览器 harness 挂载审阅工作台，逐类型执行同一套断言

## 一、支持的 artifact 矩阵

| 类型 | 扩展名 | 渲染方式 | 文字选择 | 页面锚点 | 消息位置 | 版本/历史 | 缩放 |
|---|---|---|---|---|---|---|---|
| Markdown / 纯文本 | `.md` `.markdown` `.mdx` `.txt` | 自研 Markdown 渲染 | 原生划词 | 行号 | 约第 N 行 + 引用 | 全文快照 | ✅ |
| PDF | `.pdf` | Host 侧 pdf.js + canvas 逐页 PNG | token 文字层（逐字符） | 页 / 页区域 | 第 N 页 / 第 N–M 页 | 标注记录（无画面快照） | ✅ |
| 图片 | `.png` `.jpg` `.jpeg` `.gif` `.webp` `.bmp` | `<img>` 直接渲染 | ❌（无文字层） | 单页区域 | 图片区域 | 标注记录 | ✅ |
| HTML | `.html` `.htm` | Host 用 Chrome headless 打印为分页 PDF | token 文字层 | 页 / 页区域 | 第 N 页 | 标注记录 | ✅ |
| Word | `.docx` | DSH officeKit（LibreOffice）→ PDF | token 文字层 | 页 / 页区域 | 第 N 页 | 标注记录 | ✅ |
| PowerPoint | `.pptx` | DSH officeKit（LibreOffice）→ PDF | token 文字层 | 页 / 页区域 | 第 N 页 | 标注记录 | ✅ |
| Excel | `.xlsx` | DSH officeKit（LibreOffice）→ PDF | token 文字层 | 页 / 页区域（非单元格级） | 第 N 页 | 标注记录 | ✅ |
| Web 审阅（独立链路） | 接入 Web 审阅 SDK 的页面 | 浏览器原生渲染 | 原生划词 | route / selector | 页面 + 引用 | 页面版本 | 浏览器原生 |

> 传统 `.doc` / `.ppt` / `.xls` 未支持；扫描件 PDF（无文字层）只能区域标注；HTML 是打印态审阅（不是可交互页面）；Excel 锚点为页/区域级。

## 二、回归结果（实测）

| Artifact | 页数 | 文字 token | 工具数 | 部分选中高亮 | 空图形取消 | 空批注取消 | 图形/批注保留 | 缩放 | 同版本刷新 | 发送消息 |
|---|---|---|---|---|---|---|---|---|---|---|
| Markdown | — | — | 12 | ✅ 51px = 选中 51px | ✅ 0 + 提示 | ✅ 0 + 提示 | ✅ 1 / 1 | ✅ 110% | 文件没有变化 | ✅ 约第 3 行 + 引用 |
| PDF（q3-report.pdf） | 6 | 2529 | 12 | ✅ 13px = 13px | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ 第 1 页 |
| 图片（q3-chart.png） | — | — | 12 | —（无文字层） | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ 图片区域 |
| HTML（q3-report.html） | 3 | 705 | 12 | ✅ 38px = 38px | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ 第 1 页 |
| Word（q3-review-test.docx） | 3 | 1146 | 12 | ✅ 36px = 36px | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ 第 1 页 |
| PPT（q3-review-deck.pptx） | 6 | 588 | 12 | ✅ 48px = 48px | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ 第 1 页 |
| Excel（q3-review-book.xlsx） | 4 | 872 | 12 | ✅ 12px = 12px | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ 第 1 页 |

补充指标：

- 挂载耗时：0.65–1.16s（已缓存转换结果）；
- 缩放处理器耗时：0–1ms（transform 视觉缩放），缩放后标注偏移 0；
- 右栏可见：全部通过；
- 发送消息均包含图形/批注正文（`回归测试图形意见` / `回归测试批注意见`）。

### 版本绑定 / 历史

| 步骤 | 结果 |
|---|---|
| v1 文档添加 1 条图形标注 | 当前标注 1，历史 0 |
| 文档升级 v2 后重新打开 | 当前标注 0，历史按钮显示「历史 1」，右栏 0 条 |
| 点击历史版本 | 只读模式（`.cfx-readonly`），历史列表 1 个版本，归档标注正常显示 |

### Web 审阅 SDK 冒烟

- 官网 `http://127.0.0.1:5173` 加载后存在「✎ 回流」入口；
- 点击后 `cfx-web-review-active=1`，审阅栏正常出现；
- 回传 bridge（POST `/dsh-context-flow/web-feedback`）此前已验证可注入当前会话。

## 三、未覆盖 / 已知边界

1. 扫描件 PDF（无文字层）：无法划词，只能区域/图形标注；
2. PDF / Office 历史版本只保留标注记录，不保存画面快照；
3. HTML 审阅是打印分页结果，不是交互页面；需要交互态审阅的网页走 Web 审阅 SDK；
4. Excel 锚点为页/区域级，不支持单元格级锚点；
5. Office 保真度依赖 DSH 内置 LibreOffice（officeKit）；无 officeKit 的 SDK 环境会回退旧转换器；
6. 超大 PDF 会一次性渲染全部页面（后续可做可视页懒加载）。

## 四、复跑方式

回归 harness 由当前 `client.js` 动态生成后通过 CDP 无头 Chrome 执行，对每个 artifact 断言：12 工具、页数/token、部分选中高亮几何、空标注取消、图形/批注保留、缩放、刷新、发送消息。命令模式：

```bash
node scripts/cdp-check.mjs "file:///tmp/_artifact-regress.html?kind=<kind>&path=<abs-path>" "window.__RES__ || 'PENDING'" 90000
```

`kind` 取值：`text` / `pdf` / `image` / `html` / `docx` / `pptx` / `xlsx`；版本绑定使用独立 harness（v1 → v2 两段挂载）。

> 回归使用当前插件 Host 路由（默认 `http://127.0.0.1:59601`）；DSH 重启后端口会变化，复跑前需同步 harness 中的 HOST 与文件路径。
