import { describe, expect, it } from "vitest";
import type { MarkdownView } from "obsidian";
import { ReadingPresence } from "../src/reading-presence";

class FakeClassList {
  private values = new Set<string>();
  toggleCount = 0;

  add(...names: string[]): void { names.forEach((name) => this.values.add(name)); }
  remove(...names: string[]): void { names.forEach((name) => this.values.delete(name)); }
  contains(name: string): boolean { return this.values.has(name); }
  toggle(name: string, force: boolean): boolean {
    this.toggleCount += 1;
    if (force) this.values.add(name);
    else this.values.delete(name);
    return force;
  }
}

class FakeDocument {
  body!: FakeElement;
  focused: FakeElement | null = null;
  foreground: Array<{ getClientRects(): unknown[] }> = [];
  querySelectorAll(): Array<{ getClientRects(): unknown[] }> { return this.foreground; }
  get activeElement(): FakeElement { return this.focused?.isConnected ? this.focused : this.body; }
  defaultView = {
    Element: FakeElement, HTMLElement: FakeElement,
    addEventListener: (type: string, listener: (event: Event) => void) => this.addEventListener(type, listener),
    removeEventListener: (type: string, listener: (event: Event) => void) => this.removeEventListener(type, listener)
  };
  private listeners = new Map<string, Set<(event: Event) => void>>();

  addEventListener(type: string, listener: (event: Event) => void): void {
    const listeners = this.listeners.get(type) ?? new Set();
    listeners.add(listener);
    this.listeners.set(type, listeners);
  }

  removeEventListener(type: string, listener: (event: Event) => void): void {
    this.listeners.get(type)?.delete(listener);
  }

  escape(target: FakeElement): void {
    const event = { key: "Escape", defaultPrevented: false, target } as unknown as KeyboardEvent;
    this.dispatch("keydown", event);
  }

  arrow(key: "ArrowUp" | "ArrowDown", target: FakeElement): boolean {
    let prevented = false;
    const event = {
      key,
      defaultPrevented: false,
      target,
      altKey: false,
      ctrlKey: false,
      metaKey: false,
      shiftKey: false,
      preventDefault(): void { prevented = true; }
    } as unknown as KeyboardEvent;
    this.dispatch("keydown", event);
    return prevented;
  }

  context(type: "pointerover" | "pointerout" | "focusin" | "focusout", target: FakeElement, relatedTarget: FakeElement | null = null): void {
    this.dispatch(type, { type, target, relatedTarget } as unknown as Event);
  }

  close(): void { this.dispatch("pagehide", { type: "pagehide" } as Event); }
  selectionChange(): void { this.dispatch("selectionchange", { type: "selectionchange" } as Event); }
  listenerCount(type = "keydown"): number { return this.listeners.get(type)?.size ?? 0; }
  private dispatch(type: string, event: Event): void {
    this.listeners.get(type)?.forEach((listener) => listener(event));
  }
}

class FakeElement {
  classList = new FakeClassList();
  textContent = "";
  afterElements: FakeElement[] = [];
  beforeElements: FakeElement[] = [];
  appendedElements: FakeElement[] = [];
  removed = false;
  isConnected = true;
  scrollTop = 0;
  querySelectorAllCount = 0;
  private styles = new Map<string, string>();
  private attributes = new Map<string, string>();
  private children = new Map<string, FakeElement>();
  private childLists = new Map<string, FakeElement[]>();
  private closestElements = new Map<string, FakeElement>();
  style = {
    getPropertyValue: (name: string) => this.styles.get(name) ?? "",
    setProperty: (name: string, value: string) => this.styles.set(name, value),
    removeProperty: (name: string) => this.styles.delete(name)
  };

  constructor(
    readonly ownerDocument: FakeDocument,
    private foreground = false,
    private offset: { left: number; top: number; height?: number } = { left: 0, top: 0 }
  ) {}

  instanceOf(constructor: typeof FakeElement): boolean { return this instanceof constructor; }
  closest(selector: string): FakeElement | null {
    return this.foreground ? this : this.closestElements.get(selector) ?? null;
  }
  markClosest(selector: string, element: FakeElement = this): void { this.closestElements.set(selector, element); }
  contains(element: Element): boolean { return element === this as unknown as Element; }
  attach(selector: string, child: FakeElement): void { this.children.set(selector, child); }
  attachAll(selector: string, children: FakeElement[]): void {
    children.forEach((child) => child.markClosest(selector));
    this.childLists.set(selector, children);
  }
  createDiv({ cls, text }: { cls: string; text: string }): FakeElement {
    const element = new FakeElement(this.ownerDocument);
    element.classList.add(cls);
    element.textContent = text;
    this.append(element);
    return element;
  }
  createSpan({ cls, attr }: { cls: string; attr: Record<string, string> }): FakeElement {
    const element = new FakeElement(this.ownerDocument);
    element.classList.add(cls);
    Object.entries(attr).forEach(([name, value]) => element.setAttribute(name, value));
    this.append(element);
    return element;
  }
  after(element: FakeElement): void { this.afterElements.push(element); }
  before(element: FakeElement): void { this.beforeElements.push(element); }
  append(element: FakeElement): void { this.appendedElements.push(element); }
  remove(): void { this.removed = true; this.isConnected = false; }
  querySelector(selector: string): FakeElement | null { return this.children.get(selector) ?? null; }
  querySelectorAll(selector: string): FakeElement[] {
    this.querySelectorAllCount += 1;
    return this.childLists.get(selector) ?? [];
  }
  setAttribute(name: string, value: string): void { this.attributes.set(name, value); }
  getAttribute(name: string): string | null { return this.attributes.get(name) ?? null; }
  hasAttribute(name: string): boolean { return this.attributes.has(name); }
  removeAttribute(name: string): void { this.attributes.delete(name); }
  focus(): void { this.ownerDocument.focused = this; }
  scrollIntoView(): void {}
  getBoundingClientRect(): DOMRect {
    return {
      left: this.offset.left,
      top: this.offset.top,
      bottom: this.offset.top + (this.offset.height ?? 100)
    } as DOMRect;
  }
}

function target(path = "note.md", document = new FakeDocument(), mode: "preview" | "source" = "preview") {
  const body = new FakeElement(document);
  const stage = new FakeElement(document);
  document.body = body;
  const view = {
    containerEl: stage,
    file: { path },
    getMode: () => mode
  } as unknown as MarkdownView;
  return { body, document, stage, view };
}

describe("reading presence", () => {
  it("toggles an eligible reading stage without persisted state", () => {
    const presence = new ReadingPresence();
    const current = target();

    presence.configure(current.view);
    expect(current.body.classList.contains("kami-reading-presence")).toBe(true);
    expect(current.stage.classList.contains("kami-reading-stage")).toBe(true);
    expect(presence.toggleStage()).toBe(true);
    expect(current.body.classList.contains("kami-reading-stage-open")).toBe(true);
    expect(current.stage.classList.contains("kami-reading-stage-active")).toBe(true);
    expect(presence.toggleStage()).toBe(false);
    expect(current.body.classList.contains("kami-reading-stage-open")).toBe(false);
  });

  it("keeps Stage and Focus through same-leaf file and mode navigation", () => {
    const presence = new ReadingPresence();
    const document = new FakeDocument();
    const current = target("note.md", document, "preview");
    const previewBlock = new FakeElement(document);
    const sourceLine = new FakeElement(document);
    const adjacentLine = new FakeElement(document);
    current.stage.attach(".markdown-preview-view", new FakeElement(document));
    current.stage.attachAll(
      ".markdown-preview-section > div:not(.mod-ui):not(.markdown-preview-pusher)",
      [previewBlock]
    );

    presence.configure(current.view);
    presence.toggleStage();
    presence.toggleFocus();
    const sourceView = {
      containerEl: current.stage,
      file: { path: "next.md" },
      getMode: () => "source"
    } as unknown as MarkdownView;
    current.stage.attachAll(".markdown-source-view.mod-cm6 .cm-line", [sourceLine, adjacentLine]);
    presence.configure(sourceView);

    expect(current.body.classList.contains("kami-reading-stage-open")).toBe(true);
    expect(current.stage.classList.contains("kami-reading-stage-active")).toBe(true);
    expect(current.body.classList.contains("kami-focus-open")).toBe(true);
    expect(current.stage.classList.contains("kami-focus-active")).toBe(true);
    expect(previewBlock.classList.contains("kami-focus-block")).toBe(false);
    expect(previewBlock.classList.contains("kami-focus-current")).toBe(false);
    sourceLine.classList.add("cm-activeLine");
    document.selectionChange();
    expect(adjacentLine.classList.contains("kami-focus-near")).toBe(true);

    const otherLeaf = target("other.md", document, "preview");
    presence.configure(otherLeaf.view);
    expect(current.body.classList.contains("kami-reading-stage-open")).toBe(false);
    expect(current.stage.classList.contains("kami-reading-stage-active")).toBe(false);
    presence.configure(null, document as unknown as Document);
    expect(otherLeaf.body.classList.contains("kami-reading-presence")).toBe(false);
    expect(otherLeaf.body.classList.contains("kami-reading-stage-open")).toBe(false);
  });

  it("does not inject a mode label or decorate the header", () => {
    const presence = new ReadingPresence();
    const current = target();
    const header = new FakeElement(current.document);
    const actions = new FakeElement(current.document);
    header.attach(".view-actions", actions);
    current.stage.attach(".view-header", header);
    presence.configure(current.view);
    presence.configure(current.view);
    expect(actions.beforeElements).toEqual([]);
    expect(actions.appendedElements).toEqual([]);
    expect(header.appendedElements).toEqual([]);
    expect(current.stage.querySelectorAll(".kami-folio-mode-label")).toEqual([]);
    expect(actions.classList.contains("kami-folio-mode-label")).toBe(false);
    presence.destroy();
    expect(header.appendedElements).toEqual([]);
  });

  it.each(["with H1", "without H1", "hidden inline title"])("preserves native content relationships: %s", (variant) => {
    const presence = new ReadingPresence();
    const current = target();
    const title = new FakeElement(current.document);
    const heading = new FakeElement(current.document);
    const paragraph = new FakeElement(current.document);
    const properties = new FakeElement(current.document);
    title.textContent = "Meeting notes";
    heading.textContent = "Quarterly plan";
    paragraph.textContent = "An ordinary first paragraph.";
    if (variant !== "hidden inline title") current.stage.attach(".inline-title", title);
    if (variant === "with H1") current.stage.attach(".markdown-preview-section > .el-h1 > h1", heading);
    current.stage.attach(".markdown-preview-section > .el-p > p", paragraph);
    current.stage.attach(".metadata-container", properties);
    Object.assign(current.view.file!, { stat: { mtime: Date.UTC(2026, 7, 5) } });
    presence.configure(current.view);
    presence.toggleStage();
    presence.configure(current.view);
    presence.configure(target("another.md", current.document).view);
    presence.configure(current.view);
    for (const node of [title, heading, paragraph, properties]) {
      expect(node.appendedElements).toEqual([]);
      expect(node.afterElements).toEqual([]);
      expect(node.classList.contains("kami-folio-inline-title")).toBe(false);
      expect(node.classList.contains("kami-folio-inline-title-context")).toBe(false);
      expect(node.classList.contains("kami-folio-deck")).toBe(false);
    }
    expect(title.textContent).toBe("Meeting notes");
    expect(heading.textContent).toBe("Quarterly plan");
    expect(paragraph.textContent).toBe("An ordinary first paragraph.");
    presence.destroy();
  });

  it("toggles Stage in Editing View", () => {
    const presence = new ReadingPresence();
    const document = new FakeDocument();
    const reading = target("note.md", document);
    const editing = target("note.md", document, "source");
    const header = new FakeElement(document);
    const actions = new FakeElement(document);
    header.attach(".view-actions", actions);
    editing.stage.attach(".view-header", header);

    presence.configure(reading.view);
    presence.toggleStage();
    presence.configure(editing.view);
    presence.toggleStage();

    expect(editing.body.classList.contains("kami-reading-presence")).toBe(true);
    expect(editing.body.classList.contains("kami-reading-stage-open")).toBe(true);
    expect(editing.stage.classList.contains("kami-reading-stage-active")).toBe(true);

    expect(presence.canToggleFocus()).toBe(true);
    expect(presence.toggleFocus()).toBe(true);
    expect(editing.body.classList.contains("kami-focus-open")).toBe(true);
    expect(editing.stage.classList.contains("kami-focus-active")).toBe(true);

    const readingAgain = target("note.md", document);
    presence.configure(readingAgain.view);
    expect(readingAgain.body.classList.contains("kami-focus-open")).toBe(true);
    expect(readingAgain.stage.classList.contains("kami-focus-active")).toBe(true);

    presence.configure(null);
    expect(readingAgain.body.classList.contains("kami-reading-presence")).toBe(false);
    expect(readingAgain.body.classList.contains("kami-focus-open")).toBe(false);
  });

  it("moves Reading Focus across native preview block wrappers with the keyboard", () => {
    const presence = new ReadingPresence();
    const current = target();
    const first = new FakeElement(current.document);
    const second = new FakeElement(current.document);
    const preview = new FakeElement(current.document);
    const selector = ".markdown-preview-section > div:not(.mod-ui):not(.markdown-preview-pusher)";
    current.stage.attach(".markdown-preview-view", preview);
    current.stage.attachAll(selector, [first, second]);

    presence.configure(current.view);
    presence.toggleFocus();
    expect(first.classList.contains("kami-focus-current")).toBe(true);
    expect(second.classList.contains("kami-focus-near")).toBe(true);
    expect(first.classList.contains("kami-focus-block")).toBe(true);
    expect(second.classList.contains("kami-focus-block")).toBe(true);

    expect(current.document.focused).toBe(first);
    expect(current.document.arrow("ArrowDown", first)).toBe(true);
    expect(first.classList.contains("kami-focus-near")).toBe(true);
    expect(second.classList.contains("kami-focus-current")).toBe(true);
    expect(current.document.focused).toBe(second);

    presence.exitFocus();
    expect(second.classList.contains("kami-focus-current")).toBe(false);
    expect(second.classList.contains("kami-focus-block")).toBe(false);
    expect(second.hasAttribute("tabindex")).toBe(false);
  });

  it("moves neighbor context with a pointed Reading block and restores keyboard context on leave", () => {
    const presence = new ReadingPresence();
    const current = target();
    const blocks = Array.from({ length: 4 }, () => new FakeElement(current.document));
    current.stage.attach(".markdown-preview-view", new FakeElement(current.document));
    current.stage.attachAll(
      ".markdown-preview-section > div:not(.mod-ui):not(.markdown-preview-pusher)",
      blocks
    );

    presence.configure(current.view);
    presence.toggleFocus();
    current.document.context("pointerover", blocks[3]);

    expect(blocks[0].classList.contains("kami-focus-current")).toBe(true);
    expect(blocks[1].classList.contains("kami-focus-near")).toBe(false);
    expect(blocks[2].classList.contains("kami-focus-near")).toBe(true);

    current.document.context("pointerout", blocks[3]);
    expect(blocks[1].classList.contains("kami-focus-near")).toBe(true);
    expect(blocks[2].classList.contains("kami-focus-near")).toBe(false);

    current.document.context("focusin", blocks[2]);
    expect(blocks[2].classList.contains("kami-focus-current")).toBe(true);
    expect(blocks[1].classList.contains("kami-focus-near")).toBe(true);
    expect(blocks[3].classList.contains("kami-focus-near")).toBe(true);
  });

  it("tracks the lines adjacent to the active editor line without relational CSS", () => {
    const presence = new ReadingPresence();
    const current = target("note.md", new FakeDocument(), "source");
    const lines = Array.from({ length: 4 }, () => new FakeElement(current.document));
    lines[1].classList.add("cm-activeLine");
    current.stage.attachAll(".markdown-source-view.mod-cm6 .cm-line", lines);

    presence.configure(current.view);
    presence.toggleFocus();
    expect(lines[0].classList.contains("kami-focus-near")).toBe(true);
    expect(lines[2].classList.contains("kami-focus-near")).toBe(true);

    lines[1].classList.remove("cm-activeLine");
    lines[2].classList.add("cm-activeLine");
    current.document.selectionChange();
    expect(lines[0].classList.contains("kami-focus-near")).toBe(false);
    expect(lines[1].classList.contains("kami-focus-near")).toBe(true);
    expect(lines[3].classList.contains("kami-focus-near")).toBe(true);

    presence.exitFocus();
    expect(lines[1].classList.contains("kami-focus-near")).toBe(false);
    expect(lines[3].classList.contains("kami-focus-near")).toBe(false);
  });

  it("moves from the block that actually owns keyboard focus", () => {
    const presence = new ReadingPresence();
    const current = target();
    const blocks = Array.from({ length: 3 }, () => new FakeElement(current.document));
    const preview = new FakeElement(current.document);
    current.stage.attach(".markdown-preview-view", preview);
    current.stage.attachAll(
      ".markdown-preview-section > div:not(.mod-ui):not(.markdown-preview-pusher)",
      blocks
    );

    presence.configure(current.view);
    presence.toggleFocus();
    expect(current.document.arrow("ArrowDown", blocks[1])).toBe(true);
    expect(blocks[2].classList.contains("kami-focus-current")).toBe(true);
  });

  it("leaves arrow behavior on arbitrary focusable reading descendants untouched", () => {
    const presence = new ReadingPresence();
    const current = target();
    const block = new FakeElement(current.document);
    const widget = new FakeElement(current.document);
    widget.markClosest(".markdown-preview-section > div:not(.mod-ui):not(.markdown-preview-pusher)", block);
    current.stage.attach(".markdown-preview-view", new FakeElement(current.document));
    current.stage.attachAll(
      ".markdown-preview-section > div:not(.mod-ui):not(.markdown-preview-pusher)",
      [block]
    );

    presence.configure(current.view);
    presence.toggleFocus();
    expect(current.document.arrow("ArrowDown", widget)).toBe(false);
    expect(block.classList.contains("kami-focus-current")).toBe(true);
  });

  it("leaves native arrow navigation alone outside the active article", () => {
    const presence = new ReadingPresence();
    const current = target();
    const preview = new FakeElement(current.document);
    const block = new FakeElement(current.document);
    const sidebar = new FakeElement(current.document);
    current.stage.attach(".markdown-preview-view", preview);
    current.stage.attachAll(
      ".markdown-preview-section > div:not(.mod-ui):not(.markdown-preview-pusher)",
      [block]
    );

    presence.configure(current.view);
    presence.toggleFocus();
    expect(current.document.arrow("ArrowDown", sidebar)).toBe(false);
    expect(block.classList.contains("kami-focus-current")).toBe(true);
  });

  it("treats an embedded note as one host block without entering its internals", () => {
    const presence = new ReadingPresence();
    const current = target();
    const preview = new FakeElement(current.document);
    const host = new FakeElement(current.document);
    const embedded = new FakeElement(current.document);
    embedded.markClosest(".markdown-embed");
    current.stage.attach(".markdown-preview-view", preview);
    current.stage.attachAll(
      ".markdown-preview-section > div:not(.mod-ui):not(.markdown-preview-pusher)",
      [host, embedded]
    );

    presence.configure(current.view);
    presence.toggleFocus();
    expect(current.document.arrow("ArrowDown", host)).toBe(true);
    expect(host.classList.contains("kami-focus-current")).toBe(true);
    expect(host.classList.contains("kami-focus-block")).toBe(true);
    expect(embedded.classList.contains("kami-focus-block")).toBe(false);
    expect(embedded.classList.contains("kami-focus-current")).toBe(false);
  });

  it("updates only the nearby Focus blocks on keyboard movement", () => {
    const presence = new ReadingPresence();
    const current = target();
    const preview = new FakeElement(current.document);
    const blocks = Array.from({ length: 20 }, () => new FakeElement(current.document));
    current.stage.attach(".markdown-preview-view", preview);
    current.stage.attachAll(
      ".markdown-preview-section > div:not(.mod-ui):not(.markdown-preview-pusher)",
      blocks
    );

    presence.configure(current.view);
    presence.toggleFocus();
    const before = blocks.reduce((sum, block) => sum + block.classList.toggleCount, 0);
    const queriesBefore = current.stage.querySelectorAllCount;
    current.document.arrow("ArrowDown", blocks[0]);
    const after = blocks.reduce((sum, block) => sum + block.classList.toggleCount, 0);
    expect(after - before).toBeLessThanOrEqual(6);
    expect(current.stage.querySelectorAllCount - queriesBefore).toBe(1);
  });

  it("does not add decorations after virtualization or a return to the top", () => {
    const presence = new ReadingPresence();
    const current = target();
    const preview = new FakeElement(current.document);
    const title = new FakeElement(current.document);
    const heading = new FakeElement(current.document);
    const topDeck = new FakeElement(current.document);
    title.textContent = heading.textContent = "Document title";
    current.stage.attach(".markdown-preview-view", preview);
    current.stage.attach(".inline-title", title);
    current.stage.attach(".markdown-preview-section > .el-h1 > h1", heading);
    current.stage.attach(".markdown-preview-section > .el-p > p", topDeck);
    presence.configure(current.view);

    const middleHeading = new FakeElement(current.document);
    const middleParagraph = new FakeElement(current.document);
    preview.scrollTop = 400;
    current.stage.attach(".markdown-preview-section > .el-h1 > h1", middleHeading);
    current.stage.attach(".markdown-preview-section > .el-p > p", middleParagraph);
    presence.configure(current.view);
    expect(middleParagraph.classList.contains("kami-folio-deck")).toBe(false);
    expect(middleParagraph.afterElements).toEqual([]);

    preview.scrollTop = 0;
    middleHeading.textContent = title.textContent;
    presence.configure(current.view);
    expect(middleParagraph.classList.contains("kami-folio-deck")).toBe(false);
    expect(middleParagraph.afterElements).toEqual([]);
    expect(topDeck.afterElements).toEqual([]);
  });

  it("starts Reading Focus from the first visible block", () => {
    const presence = new ReadingPresence();
    const current = target();
    const preview = new FakeElement(current.document, false, { left: 0, top: 200, height: 500 });
    const above = new FakeElement(current.document, false, { left: 0, top: 0 });
    const visible = new FakeElement(current.document, false, { left: 0, top: 250 });
    current.stage.attach(".markdown-preview-view", preview);
    current.stage.attachAll(
      ".markdown-preview-section > div:not(.mod-ui):not(.markdown-preview-pusher)",
      [above, visible]
    );

    presence.configure(current.view);
    presence.toggleFocus();
    expect(above.classList.contains("kami-focus-current")).toBe(false);
    expect(visible.classList.contains("kami-focus-current")).toBe(true);
  });

  it("keeps a keyboard-reachable current block after preview virtualization", () => {
    const presence = new ReadingPresence();
    const current = target();
    const preview = new FakeElement(current.document, false, { left: 0, top: 200, height: 500 });
    const first = new FakeElement(current.document, false, { left: 0, top: 250 });
    const replacement = new FakeElement(current.document, false, { left: 0, top: 260 });
    const selector = ".markdown-preview-section > div:not(.mod-ui):not(.markdown-preview-pusher)";
    current.stage.attach(".markdown-preview-view", preview);
    current.stage.attachAll(selector, [first]);

    presence.configure(current.view);
    presence.toggleFocus();
    first.isConnected = false;
    current.stage.attachAll(selector, [replacement]);
    presence.configure(current.view);

    expect(replacement.classList.contains("kami-focus-current")).toBe(true);
    expect(replacement.getAttribute("tabindex")).toBe("0");
    expect(current.document.focused).toBe(replacement);
  });

  it("exits Reading Stage before Focus Mode on Escape", () => {
    const presence = new ReadingPresence();
    const current = target();
    const header = new FakeElement(current.document);
    const actions = new FakeElement(current.document);
    header.attach(".view-actions", actions);
    current.stage.attach(".view-header", header);

    presence.configure(current.view);
    presence.toggleFocus();
    presence.toggleStage();

    presence.handleEscape({ target: current.body } as unknown as KeyboardEvent);
    expect(current.body.classList.contains("kami-reading-stage-open")).toBe(false);
    expect(current.body.classList.contains("kami-focus-open")).toBe(true);

    presence.handleEscape({ target: current.body } as unknown as KeyboardEvent);
    expect(current.body.classList.contains("kami-focus-open")).toBe(false);
    expect(current.stage.classList.contains("kami-focus-active")).toBe(false);
  });

  it("offsets a split-pane stage and clears the inline geometry on exit", () => {
    const presence = new ReadingPresence();
    const current = target();
    const shiftedStage = new FakeElement(current.document, false, { left: 612, top: 0 });
    const view = {
      containerEl: shiftedStage,
      file: { path: "split.md" },
      getMode: () => "preview"
    } as unknown as MarkdownView;

    presence.configure(view);
    presence.toggleStage();
    expect(shiftedStage.style.getPropertyValue("--kami-reading-stage-shift-x")).toBe("-612px");
    presence.exitStage();
    expect(shiftedStage.style.getPropertyValue("--kami-reading-stage-shift-x")).toBe("");
  });

  it("lets foreground UI own Escape and exits from the reading surface", () => {
    const presence = new ReadingPresence();
    const current = target();
    presence.configure(current.view);
    presence.toggleStage();

    presence.handleEscape({ target: new FakeElement(current.document, true) } as unknown as KeyboardEvent);
    expect(current.body.classList.contains("kami-reading-stage-open")).toBe(true);
    current.document.foreground = [{ getClientRects: () => [{}] }];
    presence.handleEscape({ target: current.body } as unknown as KeyboardEvent);
    expect(current.body.classList.contains("kami-reading-stage-open")).toBe(true);
    current.document.foreground = [];
    presence.handleEscape({ target: current.body } as unknown as KeyboardEvent);
    expect(current.body.classList.contains("kami-reading-stage-open")).toBe(false);
  });

  it("cleans the previous window and stage when identity changes or unloads", () => {
    const presence = new ReadingPresence();
    const first = target("first.md");
    const second = target("second.md");
    presence.configure(first.view);
    presence.toggleStage();
    presence.toggleFocus();

    presence.configure(second.view);
    expect(first.body.classList.contains("kami-reading-presence")).toBe(false);
    expect(first.stage.classList.contains("kami-reading-stage-active")).toBe(false);
    expect(first.document.listenerCount()).toBe(0);
    expect(second.body.classList.contains("kami-reading-presence")).toBe(true);
    expect(second.body.classList.contains("kami-focus-open")).toBe(false);

    presence.destroy();
    expect(second.body.classList.contains("kami-reading-presence")).toBe(false);
    expect(second.document.listenerCount()).toBe(0);
  });
  it("pauses Focus for non-Markdown, resumes across files, and exits while paused", () => {
    const presence = new ReadingPresence();
    const first = target("one.md");
    const second = target("two.md", first.document);
    presence.configure(first.view);
    presence.toggleFocus();
    presence.configure(null, first.document as unknown as Document);
    expect(first.stage.classList.contains("kami-focus-active")).toBe(false);
    expect(first.body.classList.contains("kami-focus-open")).toBe(false);
    expect(presence.canToggleFocus()).toBe(true);
    presence.configure(second.view);
    expect(second.stage.classList.contains("kami-focus-active")).toBe(true);
    presence.configure(null, first.document as unknown as Document);
    presence.handleEscape({ target: first.body } as unknown as KeyboardEvent);
    presence.configure(first.view);
    expect(first.stage.classList.contains("kami-focus-active")).toBe(false);
    expect(first.document.arrow("ArrowDown", first.body)).toBe(false);
    presence.destroy();
  });

  it("keeps window intent independent when moving a document and clears closed windows", () => {
    const presence = new ReadingPresence();
    const first = target("one.md");
    const moved = target("one.md");
    presence.configure(first.view);
    presence.toggleFocus();
    presence.configure(moved.view);
    expect(first.stage.classList.contains("kami-focus-active")).toBe(false);
    expect(moved.stage.classList.contains("kami-focus-active")).toBe(false);
    presence.toggleFocus();
    presence.configure(first.view);
    expect(first.stage.classList.contains("kami-focus-active")).toBe(true);
    presence.exitFocus();
    presence.configure(moved.view);
    expect(moved.stage.classList.contains("kami-focus-active")).toBe(true);
    moved.document.close();
    expect(moved.stage.classList.contains("kami-focus-active")).toBe(false);
    expect(moved.document.listenerCount("pagehide")).toBe(0);
    presence.configure(moved.view);
    expect(moved.stage.classList.contains("kami-focus-active")).toBe(false);
    presence.toggleFocus();
    presence.destroy();
    expect(moved.document.listenerCount()).toBe(0);
    expect(moved.document.listenerCount("pagehide")).toBe(0);
    presence.configure(moved.view);
    expect(moved.stage.classList.contains("kami-focus-active")).toBe(false);
    presence.destroy();
  });

  it("leaves Escape untouched when no mode is active", () => {
    const presence = new ReadingPresence();
    const current = target();
    presence.configure(current.view);
    expect(presence.handleEscape({ target: current.body } as unknown as KeyboardEvent)).toBe(false);
    presence.toggleFocus();
    const other = target("other-window.md");
    expect(presence.handleEscape({ target: other.body } as unknown as KeyboardEvent)).toBe(false);
    expect(presence.isFocusOpen()).toBe(true);
    expect(presence.handleEscape({ target: current.body } as unknown as KeyboardEvent)).toBe(true);
    expect(presence.handleEscape({ target: current.body } as unknown as KeyboardEvent)).toBe(false);
    presence.destroy();
  });
});
