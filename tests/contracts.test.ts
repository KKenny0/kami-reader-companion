import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  classifyOverflow,
  computeFrameWidth,
  isOverflowing,
  matchOutlineRows,
  matchSectionHeadings,
  normalizeHeading,
  selectActiveLine,
  selectEditorActiveLine,
  type HeadingRef
} from "../src/contracts";

const styles = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
const adaptiveSource = readFileSync(new URL("../src/adaptive-content.ts", import.meta.url), "utf8");
const outlineSource = readFileSync(new URL("../src/outline-sync.ts", import.meta.url), "utf8");

describe("behavioral CSS contracts", () => {
  it("removes the competing theme and chrome layer", () => {
    expect(styles).not.toContain("--kami-folio-");
    expect(styles).not.toContain("--divider-color");
    expect(styles).not.toContain("--ribbon-width");
    for (const selector of [".modal", ".menu", ".prompt", ".popover", ".notice", ".settings"]) {
      expect(styles).not.toContain(selector);
    }
    expect(styles).not.toMatch(/(^|\n)\s*(?:h1|h2)\s*[,{]/);
    expect(styles).not.toContain("nth-last-child(2)");
    expect(styles).not.toContain("kami-folio-mode-label");
    expect(styles).not.toMatch(/:has\(\.kami-mode-controls\)[^{]*\{[^}]*display:\s*none/s);
    expect(styles).not.toContain("!important");
    expect(styles.split("\n").length).toBeLessThanOrEqual(320);
  });

  it("dims only the active Focus pane and editor", () => {
    expect(styles).toMatch(
      /body\.kami-focus-open:not\(\.is-mobile\)[\s\S]*?\.workspace-leaf-content\.kami-focus-active[\s\S]*?\.kami-focus-block\s*\{[^}]*opacity:\s*0\.44/s
    );
    expect(styles).toMatch(/\.kami-focus-block\.kami-focus-near\s*\{[^}]*opacity:\s*0\.72/s);
    expect(styles).toMatch(/\.kami-focus-block:is\(:hover, :focus-within, \.kami-focus-current\)\s*\{[^}]*opacity:\s*1/s);
    expect(styles).toMatch(
      /\.markdown-source-view\.mod-cm6[\s\S]*?\.cm-line\s*\{[^}]*opacity:\s*0\.44/s
    );
    expect(styles).toMatch(/\.cm-line\.kami-focus-near\s*\{[^}]*opacity:\s*0\.72/s);
    expect(styles).toMatch(/\.cm-line:is\(\.cm-activeLine, \.cm-active, :hover, :focus-within\)\s*\{[^}]*opacity:\s*1/s);
    expect(styles).not.toMatch(/\.workspace-leaf-content\[data-type="markdown"\]:not\(\.kami-focus-active\)/);
    expect(styles).not.toMatch(/body\.kami-focus-open:not\(\.is-mobile\)\s+\.workspace-leaf-content\s*\{/);
  });

  it("hides Stage edge chrome without an 8px sliver", () => {
    expect(styles).toMatch(
      /body\.kami-reading-stage-open:not\(\.is-mobile\)\s+\.workspace-split\.mod-root\s+\.workspace-tabs\.mod-active\s+\.workspace-leaf\.mod-active\s*\{[^}]*position:\s*fixed;[^}]*width:\s*100vw;[^}]*height:\s*100vh;[^}]*overflow:\s*visible/s
    );
    expect(styles).toContain(".workspace-tabs.mod-active > .workspace-tab-container");
    expect(styles).toMatch(/\.tree-item-self\.kami-outline-current\s*\{[^}]*border-radius:\s*0 var\(--radius-m, 5px\)/s);
    expect(styles).toContain(".workspace-split.mod-left-split");
    expect(styles).toMatch(/\.workspace-split\.mod-left-split\s*\{[^}]*transform:\s*translateX\(-100%\)/s);
    expect(styles).toContain(".workspace-split.mod-right-split");
    expect(styles).toMatch(/\.workspace-split\.mod-right-split\s*\{[^}]*transform:\s*translateX\(100%\)/s);
    expect(styles).toMatch(
      /\.workspace-tab-header-container\s*\{[^}]*transform:\s*translateY\(-100%\)/s
    );
    expect(styles).not.toContain("--kami-reading-edge");
    expect(styles).toMatch(/\.workspace-ribbon,\s*\.status-bar\)\s*\{[^}]*opacity:\s*0/s);
    expect(styles).toMatch(/padding-top:\s*max\(48px,\s*6vh\)/);
    expect(styles).toMatch(/\.kami-mode-controls\s*\{[^}]*opacity:\s*0\.32/s);
    expect(styles).not.toMatch(/\.view-header-title-container\s*\{[^}]*(?:display:\s*none|visibility:\s*hidden)/s);
  });

  it("keeps AdaptiveContent, Mode Controls, White Page, print, and motion behavior", () => {
    expect(styles).toContain(".markdown-preview-view .kami-content-frame");
    expect(styles).toContain("overscroll-behavior-inline: contain");
    expect(styles).toContain('.kami-content-frame[data-kami-content-kind="visual"]');
    expect(styles).toContain('.kami-content-frame[data-kami-content-kind="table"]');
    expect(styles).toContain('.kami-content-frame[data-kami-content-kind="code"]');
    expect(styles).toContain('.kami-content-frame[data-kami-content-kind="embed"]');
    expect(styles).toMatch(/\.kami-mode-controls\s*\{[^}]*max-width:\s*180px;[^}]*scrollbar-width:\s*none/s);
    expect(styles).toMatch(/\.kami-mode-controls button\s*\{[^}]*height:\s*22px;[^}]*border-radius:\s*999px/s);
    expect(styles).toContain(".kami-white-page-preview-active");
    expect(styles).toContain("--background-primary: #ffffff");
    expect(styles).toContain("--text-normal: #282724");
    expect(styles).toContain("--text-accent: #1b365d");
    expect(styles).toContain("--background-secondary: #f6f4ec");
    expect(styles).toContain("background: #f6f4ec");
    expect(styles).toMatch(/@media print\s*\{/);
    expect(styles).not.toMatch(/@page\s*\{[^}]*(?:size|margin)\s*:/s);
    expect(styles).toMatch(/@media \(prefers-reduced-motion:\s*reduce\)/);
    expect(adaptiveSource).toContain("const pendingFrames: PendingFrame[] = []");
    expect(adaptiveSource).toContain("candidates.forEach((candidate) => this.clear(candidate))");
    expect(adaptiveSource).toContain("pendingFrames.forEach");
    expect(outlineSource).toContain("selectEditorActiveLine");
    expect(outlineSource).toContain("getScroll()");
  });
});

const headings: HeadingRef[] = [
  { line: 0, level: 1, text: "Story 1" },
  { line: 4, level: 2, text: "Why" },
  { line: 8, level: 2, text: "Goal" },
  { line: 20, level: 1, text: "Story 2" },
  { line: 24, level: 2, text: "Why" },
  { line: 28, level: 2, text: "Goal" }
];

describe("heading contracts", () => {
  it("strips inline Markdown before matching headings", () => {
    expect(normalizeHeading("`Code` heading")).toBe("Code heading");
    expect(normalizeHeading("**Bold** heading")).toBe("Bold heading");
    expect(normalizeHeading("***Bold italic*** heading")).toBe("Bold italic heading");
    expect(normalizeHeading("__Bold__ and _emphasized_")).toBe("Bold and emphasized");
    expect(normalizeHeading("~~struck~~ ==highlighted==")).toBe("struck highlighted");
    expect(normalizeHeading("[[Target|Alias]] and [[Target]]")).toBe("Alias and Target");
    expect(normalizeHeading("[text](https://example.com) and ![alt](image.png)")).toBe("text and alt");
    expect(normalizeHeading("Keep snake_case intact")).toBe("Keep snake_case intact");
    expect(normalizeHeading("\\*not emphasis\\*")).toBe("not emphasis");
    expect(normalizeHeading("  Extra   whitespace  ")).toBe("Extra whitespace");
  });

  it("maps duplicate headings by source section and fails closed on ambiguity", () => {
    expect(matchSectionHeadings(headings, [
      { lineStart: 20, lineEnd: 30, level: 2, text: "Why" },
      { lineStart: 20, lineEnd: 30, level: 2, text: "Goal" }
    ])).toEqual([24, 28]);
    expect(matchOutlineRows(headings, headings.map((heading) => ({ text: heading.text }))))
      .toEqual([0, 4, 8, 20, 24, 28]);
    expect(matchOutlineRows(headings, [{ text: "Why" }])).toBeNull();
  });

  it("selects the last heading at or above the editor anchor", () => {
    expect(selectEditorActiveLine(headings, 25)).toBe(24);
    expect(selectEditorActiveLine(headings, 3)).toBe(0);
    expect(selectEditorActiveLine(headings, -1)).toBe(0);
    expect(selectEditorActiveLine([], 25)).toBeNull();
    const positioned = [
      { line: 4, top: -40 },
      { line: 8, top: 80 },
      { line: 24, top: 300 }
    ];
    expect(selectActiveLine(positioned, 96, "down", 4)).toBe(8);
    expect(selectActiveLine(positioned, 50, "up", 8)).toBe(4);
  });
});

describe("wide-content contracts", () => {
  it("classifies supported and unknown overflow blocks", () => {
    expect(classifyOverflow("DIV", "mermaid")).toBe("visual");
    expect(classifyOverflow("TABLE")).toBe("table");
    expect(classifyOverflow("PRE")).toBe("code");
    expect(classifyOverflow("DIV", "internal-embed")).toBe("embed");
    expect(classifyOverflow("DIV", "plugin-widget")).toBe("unknown");
  });

  it("keeps narrow panes inline and caps wide panes", () => {
    expect(isOverflowing(702, 700)).toBe(false);
    expect(isOverflowing(703, 700)).toBe(true);
    expect(computeFrameWidth(552, 600, 1800)).toBe(552);
    expect(computeFrameWidth(700, 960, 1800)).toBe(912);
    expect(computeFrameWidth(700, 1440, 1800)).toBe(1100);
    expect(computeFrameWidth(700, 1440, 820)).toBe(820);
  });
});
