# Security

## 报告漏洞

请不要在公开 Issue 中披露安全漏洞。通过 GitHub 的
[private vulnerability reporting](https://github.com/PengheLiu/DshContextFlow/security/advisories/new)
私下报告，并附：

- 影响版本（DSH / 插件版本）；
- 复现步骤与影响范围；
- 如可能，提供修复建议。

## 安全边界

- 插件 Host 侧只在**本机 loopback** 注册路由（`/dsh-context-flow/*`），用于页面渲染、图片读取与 Web 审阅回传；
- 标注与历史默认保存在本机 `localStorage`，不上传远端；
- 安装 npm / 插件市场包时请核对来源；插件 Host 代码与被审阅文件都在你本机运行。
