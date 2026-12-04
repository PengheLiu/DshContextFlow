# Contributing

感谢你愿意为「回流 · Context Flow」做贡献。

## 提 Issue

- Bug：请附 DSH 版本、插件版本、artifact 类型、复现步骤、截图或 harness 输出；
- 功能建议：说明使用场景、期望的交互，以及是否影响「文件 / 网页统一交互」；
- 安全漏洞：不要公开 issue，按 [SECURITY.md](SECURITY.md) 私下报告。

## 开发

```sh
node --check plugin/dsh-context-flow/index.js
node --check plugin/dsh-context-flow/client.js

# 本地安装到测试 profile
dsh plugin --profile desktop add ./plugin/dsh-context-flow
```

改动标注 / 渲染 / 版本逻辑时，请跑一遍 [artifact-regression.md](docs/artifact-regression.md) 中的回归断言；涉及 UI 请附前后截图。

## PR

- 一个 PR 只做一件事；描述里写清「改了什么、怎么验证、已知边界」；
- 不要提交 `node_modules/`、`.tgz`、临时截图或本机路径；
- 提交前更新相关文档（README、docs、市场索引如果涉及版本/安装）。

## 提交信息

使用简洁的祈使句，例如：

```text
fix(pdf): align highlight with character token boxes
feat(markdown): render GFM tables, images and links
docs: add market index publishing guide
```
