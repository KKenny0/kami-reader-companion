# Kami Reader Companion

[English](./README.md) | [简体中文](./README.zh-CN.md)

A desktop-first Obsidian 1.13+ behavioral workspace companion designed to work cleanly alongside [Kami Reader](https://github.com/KKenny0/obsidian-kami) or Obsidian’s Default Theme. Companion leaves surface colors, typography tokens, and Vault chrome to the active theme, while adding focused reading and navigation behaviors for the active Markdown workspace:

- **Unified behavioral stylesheet**: `styles.css` strictly scopes Focus Mode, Reading Stage, AdaptiveContent, Outline highlight cues, White Page Preview, and print protection without overriding theme surface planes or sidebar styling.
- **Exact Outline sync**: Highlights the current heading in the core Outline view across both Reading View and Live Preview (matching CodeMirror 6 lines and Markdown-normalized headings), safely falling back when rows do not uniquely map.
- **Adaptive wide content**: Expands spare pane width for top-level wide diagrams, tables, code blocks, and embeds while ignoring small Lucide UI `.svg-icon` elements and keeping nested list/callout content contained.
- **Reading & Live Preview Stage**: Explicit **Toggle reading stage** command for full-viewport focus in either Reading View or Live Preview, preserving Stage across same-pane link navigation and revealing sidebars smoothly on edge hover.
- **Active-pane Focus Mode**: Optional **Toggle focus mode** command that softly dims non-active blocks in the active Markdown pane (`0.44` dimmed, `0.72` adjacent, `1.0` active) while leaving split reference panes 100% readable.
- **Transient White Page Preview**: **Toggle white page preview** turns only the active Markdown document into white `#ffffff` paper with dark ink, Ink Blue accents, light tag pills, and warm cream document surfaces without changing the surrounding shell.

Companion is desktop-only, targets Obsidian 1.13+, writes no note content, persists no workspace or mode state, and restores the active theme cleanly when unloaded.

Version `0.5.0` has maintainer acceptance on macOS with an explicitly approved single-platform release exception (`visual-evidence/release-0.5.0.json`). **Windows and Linux are not validated for this release.**
See the [release notes](./docs/releases/0.5.0.md). Optional paired theme: [Kami Reader 0.4.0](https://github.com/KKenny0/obsidian-kami/releases/tag/0.4.0).

## Reading Stage, Focus Mode, and White Page Preview

Open a note's **More options (⋯)** menu to toggle Reading Stage, Focus Mode, and White page preview. Checkmarks reflect live state, commands remain bound in the Command Palette, and each active mode renders an independent keyboard-reachable exit button (`Stage ×`, `Focus ×`, `Paper ×`) in the view header. `Escape` closes foreground menus or dialogs before exiting Reading Stage, then Focus Mode.

- **Focus Mode**: Follows the active CodeMirror line in Editing View and pointer/keyboard focus (`Arrow Up` / `Arrow Down`) in Reading View. Survives Markdown file, pane, and Reading/Editing transitions within the window, pauses on Graph/Canvas/New Tab, and never dims adjacent reference panes.
- **Reading Stage**: Works in both Reading View and Live Preview, suppresses viewport edge slivers by hosting the active leaf at full viewport dimensions, preserves Stage when following internal links in the same pane, and reveals left/right sidebars cleanly on edge hover.
- **White Page Preview**: Overrides only the active document's palette (`--tag-color`, `--tag-background`, `--callout-blend-mode: normal`, warm `#F6F4EC` callout/code blocks on `#ffffff` paper), composing cleanly with Stage and Focus Mode and clearing on navigation or unload. The matching `@media print` reset protects PDF export in Dark mode.

## Showcase

Current macOS captures using synthetic example notes. Kami Reader `0.4.0` and Companion `0.5.0`; `default-split.png` uses Obsidian Default and `reading-stage.png` shows a single document.

| Reading and layout | Interaction and detail |
|---|---|
| **Light split panes**<br>![Light split panes](./output/playwright/showcase-0.5.0/light-split.png) | **Dark split panes**<br>![Dark split panes](./output/playwright/showcase-0.5.0/dark-split.png) |
| **Mode menu and exit controls**<br>![Mode menu and exit controls](./output/playwright/showcase-0.5.0/mode-menu.png) | **Reading Stage**<br>![Reading Stage](./output/playwright/showcase-0.5.0/reading-stage.png) |
| **White preview in a dark workspace**<br>![White preview in a dark workspace](./output/playwright/showcase-0.5.0/white-preview.png) | **Default theme compatibility**<br>![Default theme compatibility](./output/playwright/showcase-0.5.0/default-split.png) |

[Capture record](./output/playwright/showcase-0.5.0/README.md). These examples do not establish Windows acceptance.

## Local development

```sh
npm ci
npm run check
npm run dev:injector
```

Verify release acceptance against the exact paired Kami Reader `0.4.0` stylesheet:

```sh
KAMI_VISUAL_THEME_CSS=/path/to/obsidian-kami-0.4.0/theme.css \
npm run check:release
```

On PowerShell, set `$env:KAMI_VISUAL_THEME_CSS` to the same `theme.css` path before running `npm run check:release` or `npm run check:visual`.

Release screenshots must use only files and prose from `tests/fixtures/visual-vault`; never capture a personal or production vault.

Companion inherits native `--font-text` (falling back to `--font-text-theme`) and optional `--font-heading-theme` contracts, so Obsidian Default and third-party themes keep their native typography and colors untouched.
