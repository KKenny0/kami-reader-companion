# Kami Reader Companion

[English](./README.md) | 简体中文

一个桌面优先、面向 Obsidian 1.13+ 的纯净行为伴侣插件，可搭配 [Kami Reader](https://github.com/KKenny0/obsidian-kami) 或 Obsidian Default 默认主题使用。`0.5.0` 将自身样式收口为轻量的行为控制层，不再覆写主题色彩平面、字体契约或 Vault 侧栏外观，仅保留当前工作区所需的核心交互与布局能力：

- **减法后的纯行为样式**：`styles.css` 精简至仅作用域覆盖 Focus Mode、Reading Stage、AdaptiveContent、Outline 同步指示、白纸预览与 PDF 打印保护，与主题本体完全解耦。
- **精确的大纲同步**：同时支持 Reading View 与 Live Preview（基于 CodeMirror 6 当前视口行与去格式化标题文本精确匹配核心 Outline 条目），无法唯一映射时安全退回原生高亮。
- **自适应宽内容框架**：为顶层宽图表、表格、代码块与嵌入块合理利用窗格剩余宽度，同时过滤 Lucide UI `.svg-icon` 并锁定嵌套列表/Callout 内部滚动边界。
- **读写一体 Reading Stage**：通过 **Toggle reading stage** 命令同时支持阅读视图与实时预览，保持同窗格双链跳转不断开、全视口无残边覆盖，并在光标悬停屏幕左右边缘时顺滑唤出侧栏。
- **当前窗格 Focus Mode**：通过 **Toggle focus mode** 在活动 Markdown 窗格对非焦点段落施以真实渐变聚焦（`0.44` / `0.72` / `1.0`），分栏对比参考窗格始终保持 100% 完整可读性。
- **瞬时白纸预览（White Page Preview）**：只把当前活动 Markdown 文档切换为 `#ffffff` 白纸、深墨字、浅蓝标签与暖米纸文档块，保留暗色工作区外壳，不修改文档内容或持久状态。

本插件仅支持桌面端（Obsidian 1.13+），不会写入笔记或存储工作区持久化状态；禁用或卸载后会完整清理附加类并恢复当前主题。

`0.5.0` 已获维护者 macOS 实机验收，并经明确授权按单平台验收例外发布（见 `visual-evidence/release-0.5.0.json`）。**Windows 和 Linux 尚未完成当前版本实机验收。**
详见[发布说明](./docs/releases/0.5.0.md)，可选配套主题为 [Kami Reader 0.4.0](https://github.com/KKenny0/obsidian-kami/releases/tag/0.4.0)。

## Reading Stage、Focus Mode 与白纸预览

点击文档右上角的 **更多选项（⋯）** 即可切换 Reading Stage、Focus Mode 与 White page preview，勾选反映实时状态，所有操作也可从 Command Palette 触发；激活后页头提供独立退出按钮（`Stage ×`、`Focus ×`、`Paper ×`），支持键盘聚焦触发。按下 `Escape` 会先关闭前台菜单与弹窗，再依次退出 Reading Stage 与 Focus Mode。

- **Focus Mode**：编辑态跟随 CodeMirror 当前行，阅读态随鼠标悬停或键盘 `Arrow Up` / `Arrow Down` 切换当前块；切换同一窗口内的 Markdown 文件或阅读/编辑模式时保持状态，进入 Graph/Canvas/New Tab 时暂停、返回后恢复。
- **Reading Stage**：打通阅读态与实时预览态，以完整视口承接当前活动 leaf 消除边缘残边，在同窗格跳转内链时不意外退出 Stage。
- **白纸预览**：在深色工作区下同步锁定当前文档的亮色标签、Callout 正常混合模式（`--callout-blend-mode: normal`）与暖米纸代码块表面，支持与 Stage/Focus 叠加使用，切换文件、leaf、模式或卸载插件时自动复位。

## 效果展示

以下为当前版本的 macOS 桌面端实机截图（使用合成示例库 `visual-vault`，搭配 Kami Reader `0.4.0` 与 Companion `0.5.0`；最后一张使用 Obsidian Default 默认主题）。

| 阅读与布局 | 交互与细节 |
|---|---|
| **浅色双窗格**<br>![浅色双窗格](./output/playwright/showcase-0.5.0/light-split.png) | **深色双窗格**<br>![深色双窗格](./output/playwright/showcase-0.5.0/dark-split.png) |
| **模式菜单与退出按钮**<br>![模式菜单与退出按钮](./output/playwright/showcase-0.5.0/mode-menu.png) | **Reading Stage**<br>![Reading Stage](./output/playwright/showcase-0.5.0/reading-stage.png) |
| **深色环境中的白纸预览**<br>![深色环境中的白纸预览](./output/playwright/showcase-0.5.0/white-preview.png) | **Default 主题兼容**<br>![Default 主题兼容](./output/playwright/showcase-0.5.0/default-split.png) |

[截图哈希与记录](./output/playwright/showcase-0.5.0/README.md)。这些展示图不替代 Windows 验收。

## 本地开发

```sh
npm ci
npm run check
npm run dev:injector
```

使用配套的 Kami Reader `0.4.0` 主题资产运行发布门禁检查：

```sh
KAMI_VISUAL_THEME_CSS=/path/to/obsidian-kami-0.4.0/theme.css \
npm run check:release
```

在 PowerShell 中，请先把 `$env:KAMI_VISUAL_THEME_CSS` 设为同一份 `theme.css` 路径，再运行 `npm run check:release` 或 `npm run check:visual`。

发布截图仅允许使用 `tests/fixtures/visual-vault` 中的合成示例笔记；切勿抓取个人或生产知识库。
