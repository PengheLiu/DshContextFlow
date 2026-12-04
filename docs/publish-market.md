# 发布「回流 · Context Flow」到 DSH 插件市场

> 适用：DSH `0.2.2-rc.5`（Desktop / Web）。插件版本：`0.4.5`。
> 事实依据：DSH 安装包内 `docs/user/guide/plugin-market.md`、`docs/user/develop/basic/publish.md`、`packages/boot/plugin-market` 与 `dsh-plugin-market-index`。

## 当前发布状态（2026-12-04）

- GitHub 仓库已发布：<https://github.com/PengheLiu/DshContextFlow>（public）
- 插件市场索引已部署（GitHub Pages）：<https://pengheliu.github.io/DshContextFlow/index.json>
- 索引中 `0.4.5` 的 `source` 为 **Git**，固定 commit `29c0f12c36e67e4bb4d9ca32e18f5b434bbb9de1`、路径 `plugin/dsh-context-flow`；**不依赖 npm 即可安装**
- GitHub Release `v0.4.5` 已创建（附 tarball，可直接本地安装）：<https://github.com/PengheLiu/DshContextFlow/releases/tag/v0.4.5>
- npm 包元数据已准备好，但尚未 `npm publish`（可后续补充 npm 源与 `npm view` 发布时间）

## 0. 先说结论：DSH 当前没有"官方商店提交入口"

DSH 内置的插件市场机制是 **自定义插件索引（plugin index）**：

- DSH **不自带任何索引源**；
- 用户在 **Plugins → Experimental plugins → Custom plugin indexes** 打开后，在 **Discover** 里手动添加一个索引 URL；
- 索引是一个 JSON 文件 + 可选的图标静态资源，托管在任意 HTTPS 静态站点；
- 发布 = **npm 发包（或 Git 仓库） + 自己托管索引**。

`dsh-plugin-recommendations` 只推荐 DSH 内置官方插件，不接受第三方上架；截至该版本没有官方第三方上架 API。

## 1. 已准备好的发布产物

| 文件 | 作用 |
|---|---|
| `plugin/dsh-context-flow/package.json` | 已补齐 `license` / `engines.dsh` / `keywords` / `publishConfig`，移除 `private` |
| `plugin/dsh-context-flow/README.md` | npm 页面与插件详情 fallback |
| `plugin/dsh-context-flow/LICENSE` | MIT（署名占位 `DshContextFlow contributors`，发布前可改） |
| `plugin/dsh-context-flow/THIRD_PARTY_NOTICES.md` | pdf.js / @napi-rs/canvas 声明 |
| `plugin/dsh-context-flow/locale/{en,zh}.json` | 详情页标题、描述、`meta.detail` |
| `plugin/dsh-context-flow/docs/DETAIL.md` | 插件详情文档 |
| `plugin/dsh-context-flow/icon.svg` | 插件图标（`./icon` 导出） |
| `market/index.json` | 已生成并通过 DSH 校验器验证的 format 1 索引 |
| `market/icons/context-flow.svg` | 索引的相对图标 |
| `scripts/gen-market-index.mjs` | 发新版本后重新生成索引 |
| `scripts/validate-market-index.mjs` | 用 DSH 自带校验器验证索引 |

校验结果（当前）：

```
ok: format 1, 1 plugin(s), 1 version(s)
```

## 2. 发布前需要你确认的三件事

1. **npm 包名**：`dsh-context-flow` 目前未被占用（`npm view dsh-context-flow` → 404）。
   - 直接使用无 scope 包名即可；若要 scope（如 `@yourname/dsh-context-flow`），需同步修改 `cordis.patch.yml` 里的 `name`、索引 `name`，并重新验证。
2. **许可证与署名**：当前是 MIT + `DshContextFlow contributors`；如有个人/公司署名或其它许可证，发布前改 `LICENSE`、`package.json` 的 `license/author`。
3. **索引托管地址**：需要一个 HTTPS 静态地址（GitHub Pages / GitLab Pages / 对象存储均可以）；本仓库目前不是 Git 仓库，需要先初始化并推送到托管平台。

## 3.（可选）发布 npm 包

```sh
cd plugin/dsh-context-flow
npm login                     # 未登录会报 ENEEDAUTH
npm publish                   # 无 scope 默认 public；dry-run 已通过
npm view dsh-context-flow version time --json
```

发布成功后确认版本与发布时间（索引里的 `publishTimestamp` 用 Unix 秒）。

> 包内容：14 个文件、571 KB（含 pdf.js vendor）；`@napi-rs/canvas` 作为普通依赖由 pnpm 安装。
> `engines.dsh: ">=0.2.2-rc.5 <0.3.0"` 与当前运行的 `@deepseek-ai/dsh 0.2.2-rc.5` 匹配。

## 4. 生成并校验索引

Git 源（当前采用；指向已 push 的 commit）：

```sh
node scripts/gen-market-index.mjs --version 0.4.5 --timestamp "$(date +%s)" \
  --source git --git-url https://github.com/PengheLiu/DshContextFlow.git \
  --commit "$(git rev-parse HEAD)" --git-path plugin/dsh-context-flow

ELECTRON_RUN_AS_NODE=1 "$DSH_NODE_EXECUTABLE" scripts/validate-market-index.mjs market/index.json
# 期望：ok: format 1, 1 plugin(s), 1 version(s)
```

npm 源（发布 npm 之后）则换成：

```sh
node scripts/gen-market-index.mjs --version 0.4.5 --timestamp <unix-seconds>
ELECTRON_RUN_AS_NODE=1 "$DSH_NODE_EXECUTABLE" scripts/validate-market-index.mjs market/index.json
```

`market/index.json` 的关键字段：

- `format: 1`
- `plugin.name: dsh-context-flow`
- `versions[0].source: { "type": "npm" }`
- `versions[0].engines.dsh: ">=0.2.2-rc.5 <0.3.0"`
- `icon: "icons/context-flow.svg"`（相对索引 URL 解析）

## 5. 托管索引

把整个 `market/` 目录发布到 HTTPS 静态站点，例如：

- 本仓库用 GitHub Actions（`.github/workflows/pages.yml`）把 `market/` 推送到 `gh-pages` 分支，由 GitHub Pages（分支部署）发布：<https://pengheliu.github.io/DshContextFlow/index.json>（落地页 <https://pengheliu.github.io/DshContextFlow/>）；
- 任意对象存储 + CDN：上传 `index.json` 与 `icons/context-flow.svg`，保持相对路径。

要求（来自 DSH 文档）：

- 索引是 UTF-8 JSON，2xx 响应且**不能重定向**；
- URL 必须 `http:`/`https:`，不能带账号/密码/`#fragment`；
- 网络不可控时务必 HTTPS（http 索引可被中间人替换安装源）。

## 6. 用户在 DSH 里安装

1. **Plugins** → **Experimental plugins** → 打开 **Custom plugin indexes**；
2. **Discover** → **Add index source** → 填入 `https://pengheliu.github.io/DshContextFlow/index.json`；
3. 搜索「回流 / Context Flow」→ **Install** → 确认 npm 来源；
4. 刷新页面，在文件预览工具栏点「✎ 回流」。

安装走 DSH 的 `pluginManager.installBundle`：会做 `engines.dsh` 兼容性与 registry 检查，未经确认不会安装。

## 7. 不发 npm 的替代方案（Git 源）

索引中把 `source` 换成：

```json
{ "type": "git", "url": "https://github.com/<you>/DshContextFlow", "commit": "<40 位 sha>", "path": "plugin/dsh-context-flow" }
```

要求仓库里该目录是**可直接运行的 JS**（无构建步骤）；`commit` 必须 40 位小写十六进制，安装时按 commit 拉取。

## 8. 后续发版流程

1. 修改 `plugin/dsh-context-flow/package.json` 的 `version`（SemVer）；
2. 提交并 push；Git 源索引生成时用新 commit；
3. `node scripts/gen-market-index.mjs --version <new> --timestamp "$(date +%s)" --source git ... --commit "$(git rev-parse HEAD)"`（生成器保留旧版本、追加新版本、按 SemVer 倒序）；
4. DSH 校验器验证索引；
5. 重新部署 `market/`。

旧版本会保留在索引里，用户可在插件页的 **Versions** 列表选择安装或回退。

## 9. 发布前检查清单

- [ ] `npm pack --dry-run` 文件齐全（README、LICENSE、locale、docs、icon、vendor、convert）
- [ ] `npm publish --dry-run` 通过
- [ ] npm 包名未被占用 / scope 与 patch、索引一致
- [ ] `engines.dsh` 覆盖目标 DSH 版本（当前 `>=0.2.2-rc.5 <0.3.0`）
- [ ] 索引通过 `parseMarketIndex` 校验
- [ ] `market/index.json` 的 `publishTimestamp` 是真实发布时间
- [ ] 图标可访问（相对 URL 解析正确）
- [ ] 详情页 `docs/DETAIL.md` 与 README 描述一致（不承诺未实现能力）
- [ ] 在干净 profile 中安装一次，确认插件入口、菜单、审阅工作台可用

## 10. 已知边界（写进市场描述，避免误导）

- Office 保真度依赖 DSH 内置 officeKit（LibreOffice）；HTML 预览依赖本机 Chrome；
- 扫描件 PDF 无文字层 → 仅区域标注；
- PDF / Office 历史版本不存画面快照；
- Excel 锚点为页/区域级，不是单元格级；
- 插件需要 `webServer` 能力，适用于 Desktop / Web profile。
