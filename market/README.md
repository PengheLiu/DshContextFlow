# 插件市场索引（静态托管）

`index.json` 是 DSH Plugin Market 的 format 1 索引；发布后把整个 `market/` 目录放到任意 **HTTPS 静态托管** 即可（GitHub Pages、GitLab Pages、对象存储等）。

**当前发布地址**：<https://pengheliu.github.io/DshContextFlow/index.json>（产品官网根路径同域：<https://pengheliu.github.io/DshContextFlow/>）。GitHub Actions 会把 `web-intro/` 组装为站点根、把本目录的 `index.json` + `icons/` 放到站点根，见 `.github/workflows/pages.yml`。当前索引来源为 **npm**（`dsh-context-flow@0.4.5`）。

```
market/
├── index.html            # Pages 落地页
├── index.html            # Pages 落地页
├── index.json
└── icons/
    └── context-flow.svg
```

## 发布步骤

1. 在 `plugin/dsh-context-flow` 发布 npm 版本：
   ```sh
   cd plugin/dsh-context-flow
   npm publish
   ```
2. 生成索引（npm 源，使用真实发布时间）：
   ```sh
   cd ../..
   node scripts/gen-market-index.mjs --version 0.4.5 --timestamp <npm 发布时间戳>
   ELECTRON_RUN_AS_NODE=1 "$DSH_NODE_EXECUTABLE" scripts/validate-market-index.mjs market/index.json
   ```
   Git 源则加 `--source git --git-url ... --commit ... --git-path plugin/dsh-context-flow`。
3. 提交并 push `market/`；GitHub Actions 自动部署到 <https://pengheliu.github.io/DshContextFlow/index.json>。
4. 在 DSH 中：**Plugins → Experimental plugins → Custom plugin indexes** 打开 → **Discover → Add index source** → 填入该 URL → 找到「回流 · Context Flow」安装。

## 更新版本

每次发布新 npm 版本后重复第 1–2 步：生成器会保留旧版本并追加新版本（按 SemVer 倒序），旧版本仍可被用户选择安装。

## 无 npm 的替代方案（Git）

也可以不发 npm：把索引中某个版本的 `source` 改为：
```json
{ "type": "git", "url": "https://github.com/<you>/DshContextFlow", "commit": "<40-hex-sha>", "path": "plugin/dsh-context-flow" }
```
用户安装时按 commit 拉取；仓库需保证 `plugin/dsh-context-flow` 内是可直接运行的 JS（无需构建）。

## 注意

- 索引 URL 必须是 `http:`/`https:`，不能带账号、密码或 `#fragment`；网络不可控时请用 HTTPS。
- 相对 `icon` 会按索引 URL 解析：本目录部署后 `icons/context-flow.svg` 自动生效。
- DSH 不校验索引里的展示文案与来源，发布前请自行确认。
