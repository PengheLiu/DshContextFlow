# 回流 · Context Flow — 全格式 UI 回归（V3）

- 日期：2026-12-12
- Client / Host：`0.6.8`
- Web SDK：同步 `0.6.4` 交互，并修复子路径路由（GitHub Pages `/DshContextFlow/`）
- 回归方式：真实 Client `mountWorkspace` + 浏览器 harness；Host 页图与 token 使用 mock，逐类型执行同一套断言；Web SDK 直接加载站点实测

## 矩阵

| Artifact | 挂载 | 12 工具 | 选区工具条 | 高亮 | 矩形仅边框 | 紧凑批注钉 | 粘贴按钮 | 截图进入右栏 | 消息含截图路径 |
|---|---|---|---|---|---|---|---|---|---|
| Markdown / 文本 | ✅ | ✅ | ✅ | ✅ | ✅ fill=none | ✅ 数字可见 | ✅ | ✅ | ✅ |
| PDF | ✅ | ✅ | ✅ | ✅ | ✅ fill=none | ✅ 数字可见 | ✅ | ✅ | ✅ |
| 图片 | ✅ | ✅ | — | — | ✅ fill=none | ✅ 数字可见 | ✅ | ✅ | ✅ |
| HTML | ✅ | ✅ | ✅ | ✅ | ✅ fill=none | ✅ 数字可见 | ✅ | ✅ | ✅ |
| Word `.docx` | ✅ | ✅ | ✅ | ✅ | ✅ fill=none | ✅ 数字可见 | ✅ | ✅ | ✅ |
| PowerPoint `.pptx` | ✅ | ✅ | ✅ | ✅ | ✅ fill=none | ✅ 数字可见 | ✅ | ✅ | ✅ |
| Excel `.xlsx` | ✅ | ✅ | ✅ | ✅ | ✅ fill=none | ✅ 数字可见 | ✅ | ✅ | ✅ |
| Web SDK | ✅ active | — | ✅ | — | — | — | ✅ | ✅ | — |

## 本轮修掉的问题

1. 矩形/椭圆及拖拽预览不再填充底色，只保留描边；
2. 批注钉从大号实色气泡改为 小号批注气泡（与工具栏批注图标同形）+ 彩色细描边 + 墨色数字，尾尖锚定点击点，减少遮挡；
3. 批注数字字号 9.5px、墨色，先画气泡再画数字，避免数字被盖住；
4. 选中工具条上移固定改为智能定位，增加「高亮」标签，点击工具条不清空选区；
5. 右栏新增「＋ 粘贴截图」，同时保留 `⌘/Ctrl+V`；截图压缩、落盘、消息带路径；
6. Web SDK 修复子路径 `BASE_PATH` 路由：`/DshContextFlow/`、`/site/` 等子目录下右栏与消息不再丢页。


## 描边统一（0.6.8）

| 图形 | stroke-width | 备注 |
|---|---|---|
| 矩形 / 椭圆 | 1.4 | 只保留描边 |
| 直线 / 箭头 | 1.5 | — |
| 画笔 | 1.5 | — |
| 序号圆 | 1.2 | — |
| 批注气泡 | 1.2 | `vector-effect: non-scaling-stroke`，放大 1.8x 后仍保持 1.2px |
| 拖拽预览 | 1.3 虚线 | — |

文件端与 Web SDK 使用同一套数值。

## 说明

- 本回归验证的是「真实 Client + 真实交互代码」；Host 的 PDF/Office/HTML 转换流程未改动，页图/token 由 harness mock 提供；
- 选中、批注钉、矩形填充、截图卡片、消息路径在 7 类文件上使用同一套代码路径；
- Web SDK 直连站点验证：`active=true`、粘贴按钮存在、截图卡片 1 张、store 中有 `image:R1`。

## 未覆盖

- 真实 Host 的 PDF/Office 转换在这种 harness 中未重跑（本轮无 Host 渲染改动）；
- 扫描件 PDF / Excel 单元格级 / HTML 交互态仍遵循既有边界。
