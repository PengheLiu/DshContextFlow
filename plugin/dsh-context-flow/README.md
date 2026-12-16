# 回流 · Context Flow

> 把审阅意见变成上下文，回送到对话。

`dsh-context-flow` 是 DeepSeek Harness（DSH）的交付物审阅插件：在文档、PDF、图片、网页等交付物上直接批注，点「发送」后意见作为一条上下文消息回到**当前对话**，agent 立即开始处理。

## 支持的 artifact

| 类型 | 扩展名 | 预览方式 | 标注 |
|---|---|---|---|
| Markdown / 纯文本 | `.md` `.markdown` `.mdx` `.txt` | 自研 Markdown 渲染（标题 / 列表 / 任务列表 / 多行引用 / 代码 / GFM 表格 / 图片 / 链接） | 划词 + 12 工具 |
| PDF | `.pdf` | Host 侧 pdf.js 逐页栅格化 | token 文字层（逐字符）+ 12 工具 |
| 图片 | `.png` `.jpg` `.jpeg` `.gif` `.webp` `.bmp` | 直接渲染 | 区域标注 + 12 工具 |
| HTML | `.html` `.htm` | Chrome headless 打印为分页 PDF | 与 PDF 一致 |
| Word / PPT / Excel | `.docx` `.pptx` `.xlsx` | DSH 内置 officeKit（LibreOffice）渲染为 PDF | 与 PDF 一致 |

共同能力：12 工具统一标注、4 色、统一批注气泡、标注索引、撤销、版本绑定与历史只读、50%–250% 缩放、截图粘贴到右栏（快捷键或右栏按钮）、右栏条目红色 × 一键删除、图标悬停中文提示、发送回当前对话并自动关窗；空批注 / 空图形自动取消。

界面遵循 Proofroom / 纸面审阅设计系统：纸 / 墨 / 朱砂 token、宋体标题 + 系统无衬线正文 + Mono 证据、0–3px 圆角、1px 发丝线、520/17 弹簧按压与锚点弹出；交付物自身字体与颜色保持不变。

## 安装

### npm 直装（推荐）

```sh
dsh plugin --profile desktop add dsh-context-flow
```

npm 包：[dsh-context-flow](https://www.npmjs.com/package/dsh-context-flow)

### 通过插件市场索引

1. DSH → **Plugins** → **Experimental plugins** → 打开 **Custom plugin indexes**；
2. **Discover** → **Add index source**，填入 `https://pengheliu.github.io/DshContextFlow/index.json`；
3. 找到「回流 · Context Flow」→ **Install**（索引来源为 npm）；
4. 刷新页面，在文件预览工具栏点「✎ 回流」。

### 从本地目录 / 压缩包安装

```sh
dsh plugin --profile desktop add ./dsh-context-flow-0.4.5.tgz
# 或
dsh plugin --profile desktop add ./path/to/dsh-context-flow
```

（DSH 桌面端也可在 **Plugins** → **Add plugin** 选择本地目录。）

## 运行要求

- DSH 桌面端 / Web profile（需要 `webServer` 与 `webServer.client` 能力），已在 DSH `0.2.2-rc.5` 上回归；
- Office 预览依赖 DSH 内置 `officeKit`（Desktop 默认包含）；HTML 预览依赖本机 Chrome；
- 纯扫描件 PDF 无文字层，只能区域标注；PDF / Office 历史版本不保存画面快照；Excel 锚点为页 / 区域级。

## 开发

```sh
# 语法检查
node --check index.js && node --check client.js
# 生成 market/index.json（发布 npm 后更新版本与时间戳）
node scripts/gen-market-index.mjs
```

## License

MIT。第三方组件声明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
