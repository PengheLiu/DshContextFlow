# Third-party notices

本插件随包分发以下第三方组件；运行时还会使用 DSH 宿主提供的服务与可选系统工具。

## pdf.js（pdfjs-dist 4.10.38）

- 文件：`vendor/pdf.min.mjs`、`vendor/pdf.worker.mjs`
- 许可证：Apache License 2.0
- 版权：Mozilla Foundation 及 pdf.js 贡献者
- 项目：https://github.com/mozilla/pdf.js

## @napi-rs/canvas 1.2.1

- 用途：Host 侧 PDF 页面栅格化
- 许可证：MIT
- 项目：https://github.com/Brooooooklyn/canvas

## 可选运行时依赖（不随包分发）

- HTML 预览使用本机 Chrome / Chromium（headless print-to-pdf）；
- Office 预览优先使用 DSH 内置 officeKit（LibreOffice）；无 kit 环境回退转换脚本时使用 python-docx、python-pptx、openpyxl（各自的 BSD/MIT 许可证）。
