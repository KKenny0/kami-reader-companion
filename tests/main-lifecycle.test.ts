import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  app: null as unknown,
  layoutReady: null as (() => void) | null,
  observerCount: 0,
  mutationCallbacks: [] as MutationCallback[],
  observerOptions: null as MutationObserverInit | null,
  workspaceEvents: 0,
  commandIds: [] as string[],
  animationCallback: null as FrameRequestCallback | null,
  resizeCallback: null as ResizeObserverCallback | null,
  observedElements: [] as Element[]
}));

vi.mock("obsidian", () => ({
  MarkdownView: class MarkdownView {},
  View: class View {},
  Plugin: class Plugin {
    app = mocks.app;
    register(): void {}
    registerEvent(): void {}
    registerMarkdownPostProcessor(): void {}
    addCommand(command: { id: string }): void { mocks.commandIds.push(command.id); }
  }
}));

import KamiReaderCompanion from "../src/main";
import { AdaptiveContent } from "../src/adaptive-content";
import { ReadingPresence } from "../src/reading-presence";
import { OutlineSync } from "../src/outline-sync";
import { PaperPreview } from "../src/paper-preview";
import { MarkdownView } from "obsidian";

describe("plugin lifecycle", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mocks.mutationCallbacks = [];
    mocks.layoutReady = null;
    mocks.observerCount = 0;
    mocks.observerOptions = null;
    mocks.workspaceEvents = 0;
    mocks.commandIds = [];
    mocks.animationCallback = null;
    mocks.resizeCallback = null;
    mocks.observedElements = [];
    mocks.app = {
      scope: { register: () => ({}), unregister: () => undefined },
      metadataCache: { getCache: () => null },
      workspace: {
        onLayoutReady: (callback: () => void) => { mocks.layoutReady = callback; },
        on: () => { mocks.workspaceEvents += 1; return {}; },
        iterateAllLeaves: () => undefined,
        getActiveViewOfType: () => null,
        getLeavesOfType: () => []
      }
    };
    vi.stubGlobal("MutationObserver", class {
      constructor(callback: MutationCallback) { mocks.mutationCallbacks.push(callback); }
      disconnect(): void {}
      observe(_target: Node, options: MutationObserverInit): void { mocks.observerOptions = options; }
    });
    const ResizeObserverMock = class {
      constructor(callback: ResizeObserverCallback) {
        mocks.observerCount += 1;
        mocks.resizeCallback = callback;
      }
      disconnect(): void {}
      observe(element: Element): void { mocks.observedElements.push(element); }
      unobserve(): void {}
    };
    vi.stubGlobal("ResizeObserver", ResizeObserverMock);
    const cancelAnimationFrame = (): void => undefined;
    const requestAnimationFrame = (callback: FrameRequestCallback): number => {
      mocks.animationCallback = callback;
      return 1;
    };
    vi.stubGlobal("cancelAnimationFrame", cancelAnimationFrame);
    vi.stubGlobal("requestAnimationFrame", requestAnimationFrame);
    vi.stubGlobal("window", {
      cancelAnimationFrame,
      requestAnimationFrame,
      ResizeObserver: ResizeObserverMock
    });
  });

  it("does not restart after unloading before layout ready", () => {
    const PluginUnderTest = KamiReaderCompanion as unknown as new () => KamiReaderCompanion;
    const plugin = new PluginUnderTest();
    plugin.onload();
    expect(mocks.commandIds).toEqual([
      "toggle-reading-stage",
      "toggle-focus-mode",
      "toggle-white-page-preview"
    ]);
    plugin.onunload();
    mocks.layoutReady?.();

    expect(mocks.observerCount).toBe(0);
    expect(mocks.workspaceEvents).toBe(0);
  });

  it("reschedules for media loads and intrinsic-size attributes", () => {
    const added: string[] = [];
    const removed: string[] = [];
    const preview = {
      addEventListener: (name: string) => added.push(name),
      removeEventListener: (name: string) => removed.push(name)
    } as unknown as HTMLElement;
    const adaptive = new AdaptiveContent(() => undefined);

    adaptive.configure(new Set([preview]));
    expect(added).toEqual(["load"]);
    expect(mocks.observerOptions).toMatchObject({
      attributes: true,
      attributeFilter: ["src", "srcset", "width", "height", "viewBox"]
    });

    adaptive.destroy();
    expect(removed).toEqual(["load"]);
  });

  it("scrolls Outline without scanning Markdown panes, but sizes only the changed pane", () => {
    vi.spyOn(ReadingPresence.prototype, "configure").mockImplementation(() => undefined);
    vi.spyOn(PaperPreview.prototype, "configure").mockImplementation(() => undefined);
    const refresh = vi.spyOn(AdaptiveContent.prototype, "refresh").mockImplementation(() => undefined);
    const outlineRefresh = vi.spyOn(OutlineSync.prototype, "refresh");
    const listeners = new Map<string, EventListener>();
    const ownerDocument = { defaultView: window, querySelectorAll: () => [] } as unknown as Document;
    const preview = {
      ownerDocument,
      isConnected: true,
      scrollTop: 0,
      addEventListener: (name: string, callback: EventListener) => listeners.set(name, callback),
      removeEventListener: (name: string) => listeners.delete(name),
      querySelector: () => null,
      closest: () => preview
    } as unknown as HTMLElement;
    const reference = { ...preview, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLElement;
    const makeView = (element: HTMLElement) => Object.assign(new MarkdownView(null as never), {
      file: { path: "long-note.md" },
      getMode: () => "preview",
      containerEl: { ownerDocument, querySelector: () => element }
    });
    const view = makeView(preview);
    const workspace = (mocks.app as { workspace: Record<string, unknown> }).workspace;
    workspace.getActiveViewOfType = () => view;
    const leaves = vi.fn(() => [{ view }, { view: makeView(reference) }]);
    workspace.getLeavesOfType = leaves;
    const PluginUnderTest = KamiReaderCompanion as unknown as new () => KamiReaderCompanion;
    const plugin = new PluginUnderTest();
    plugin.onload();
    mocks.layoutReady?.();
    mocks.animationCallback?.(0);
    refresh.mockClear();
    outlineRefresh.mockClear();
    leaves.mockClear();

    for (let index = 0; index < 3; index += 1) {
      listeners.get("scroll")?.({} as Event);
      mocks.animationCallback?.(index);
    }
    expect(refresh).not.toHaveBeenCalled();
    expect(outlineRefresh).toHaveBeenCalledTimes(3);
    expect(leaves).not.toHaveBeenCalled();

    mocks.resizeCallback?.([{ target: preview }] as unknown as ResizeObserverEntry[], {} as ResizeObserver);
    mocks.animationCallback?.(4);
    expect(refresh).toHaveBeenCalledExactlyOnceWith(preview);
    expect(leaves).not.toHaveBeenCalled();
    plugin.onunload();
    expect(listeners.has("scroll")).toBe(false);
  });

  it("schedules Live Preview Outline scrolling through public getScroll", () => {
    vi.spyOn(ReadingPresence.prototype, "configure").mockImplementation(() => undefined);
    vi.spyOn(PaperPreview.prototype, "configure").mockImplementation(() => undefined);
    const outlineRefresh = vi.spyOn(OutlineSync.prototype, "refresh");
    const listeners = new Map<string, EventListener>();
    const ownerDocument = { defaultView: window, querySelectorAll: () => [] } as unknown as Document;
    const scroller = {
      ownerDocument,
      scrollTop: 0,
      addEventListener: (name: string, callback: EventListener) => listeners.set(name, callback),
      removeEventListener: (name: string) => listeners.delete(name)
    } as unknown as HTMLElement;
    const getScroll = vi.fn(() => 372);
    const view = Object.assign(new MarkdownView(null as never), {
      file: { path: "live-preview.md" },
      getMode: () => "source",
      currentMode: { getScroll },
      containerEl: { ownerDocument, querySelector: () => scroller }
    });
    const workspace = (mocks.app as { workspace: Record<string, unknown> }).workspace;
    workspace.getActiveViewOfType = () => view;
    workspace.getLeavesOfType = () => [];
    const PluginUnderTest = KamiReaderCompanion as unknown as new () => KamiReaderCompanion;
    const plugin = new PluginUnderTest();
    plugin.onload();
    mocks.layoutReady?.();
    mocks.animationCallback?.(0);

    expect(getScroll).toHaveBeenCalled();
    outlineRefresh.mockClear();
    listeners.get("scroll")?.({} as Event);
    mocks.animationCallback?.(1);
    expect(outlineRefresh).toHaveBeenCalledExactlyOnceWith();

    plugin.onunload();
    expect(listeners.has("scroll")).toBe(false);
  });

  it("tracks Live Preview headings and gently scrolls the Outline when unhovered", () => {
    const schedule = vi.fn();
    const getScroll = vi.fn(() => 132);
    const scroller = {
      ownerDocument: { defaultView: window, querySelectorAll: () => [] },
      scrollTop: 0,
      addEventListener: () => undefined,
      removeEventListener: () => undefined
    } as unknown as HTMLElement;
    const makeRow = (text: string, line: number, top: number) => {
      const scrollIntoView = vi.fn();
      const classes = new Set<string>();
      const row = {
        textContent: text,
        dataset: { kamiHeadingLine: "" },
        classList: {
          add: (...names: string[]) => names.forEach((name) => classes.add(name)),
          remove: (...names: string[]) => names.forEach((name) => classes.delete(name)),
          contains: (name: string) => classes.has(name),
          toggle: (name: string, force: boolean) => {
            if (force) classes.add(name);
            else classes.delete(name);
            return force;
          }
        },
        getBoundingClientRect: () => ({ top, bottom: top + 20 }),
        scrollIntoView,
        querySelector: () => ({ textContent: text }),
        setAttribute: vi.fn(),
        removeAttribute: vi.fn()
      };
      Object.defineProperty(row.dataset, "kamiHeadingLine", {
        get: () => String(line),
        set: () => undefined
      });
      return { row: row as unknown as HTMLElement, scrollIntoView };
    };
    const first = makeRow("Start", 0, 0);
    const second = makeRow("Bold heading", 10, 120);
    const third = makeRow("Later", 20, 240);
    let hovered = false;
    const outlineClasses = new Set<string>();
    const outline = {
      classList: {
        add: (name: string) => outlineClasses.add(name),
        remove: (name: string) => outlineClasses.delete(name),
        contains: (name: string) => outlineClasses.has(name)
      },
      matches: (selector: string) => selector === ":hover" && hovered,
      getBoundingClientRect: () => ({ top: 0, bottom: 100 }),
      querySelectorAll: () => [first.row, second.row, third.row]
    } as unknown as HTMLElement;
    const ownerDocument = {
      defaultView: window,
      querySelectorAll: () => [outline]
    } as unknown as Document;
    Object.assign(scroller, { ownerDocument });
    const view = Object.assign(new MarkdownView(null as never), {
      file: { path: "live-preview.md" },
      getMode: () => "source",
      currentMode: { getScroll },
      containerEl: { ownerDocument, querySelector: () => scroller }
    });
    const app = {
      metadataCache: {
        getCache: () => ({
          headings: [
            { position: { start: { line: 0 } }, level: 1, heading: "Start" },
            { position: { start: { line: 10 } }, level: 2, heading: "**Bold** heading" },
            { position: { start: { line: 20 } }, level: 2, heading: "Later" }
          ]
        })
      }
    } as never;
    const outlineSync = new OutlineSync(app, schedule);
    outlineSync.configure(view);
    outlineSync.refresh();

    expect(third.row.classList.contains("kami-outline-current")).toBe(true);
    expect(getScroll).toHaveBeenCalled();

    getScroll.mockReturnValue(12);
    outlineSync.refresh();
    expect(second.row.classList.contains("kami-outline-current")).toBe(true);
    expect(second.scrollIntoView).toHaveBeenCalledWith({ block: "nearest" });

    hovered = true;
    getScroll.mockReturnValue(0);
    outlineSync.refresh();
    expect(first.row.classList.contains("kami-outline-current")).toBe(true);
    expect(first.scrollIntoView).not.toHaveBeenCalled();
    outlineSync.destroy();
  });

  it("batches AdaptiveContent DOM writes separately from measurements", () => {
    const operations: string[] = [];
    const makeElement = (name: string, naturalWidth: number) => {
      const classValues = new Set<string>(["kami-content-frame"]);
      const styles = new Map<string, string>();
      return {
        name,
        clientWidth: 700,
        scrollWidth: naturalWidth,
        tagName: "DIV",
        className: "",
        classList: {
          add: (value: string) => { operations.push(`write:${name}:class:${value}`); classValues.add(value); },
          remove: (value: string) => { operations.push(`clear:${name}:class:${value}`); classValues.delete(value); },
          contains: (value: string) => classValues.has(value)
        },
        dataset: {},
        style: {
          setProperty: (name: string, value: string) => { operations.push(`write:${name}:style:${value}`); styles.set(name, value); },
          removeProperty: (name: string) => { operations.push(`clear:${name}:style:${name}`); styles.delete(name); }
        },
        removeAttribute: (name: string) => { operations.push(`clear:${name}:attribute:${name}`); },
        matches: () => false,
        contains: () => false,
        closest: () => null,
        querySelector: () => null,
        querySelectorAll: () => [],
        get parentElement() {
          return section;
        }
      };
    };
    const first = makeElement("first", 900);
    const second = makeElement("second", 920);
    const section = {
      isConnected: true,
      get clientWidth() {
        operations.push("read:article");
        return 700;
      },
      matches: () => false,
      querySelectorAll: (selector: string) => selector === ".mermaid, table, pre, svg, img, canvas, iframe, .internal-embed" ? [first, second] : [],
      children: [],
      ownerDocument: {}
    } as unknown as HTMLElement;
    const preview = {
      querySelectorAll: (selector: string) => selector === ".markdown-preview-section" ? [section] : []
    } as unknown as HTMLElement;
    Object.defineProperty(first, "clientWidth", {
      get() { operations.push("read:first:clientWidth"); return 700; }
    });
    Object.defineProperty(second, "clientWidth", {
      get() { operations.push("read:second:clientWidth"); return 700; }
    });
    Object.defineProperty(first, "scrollWidth", {
      get() { operations.push("read:first:naturalWidth"); return 900; }
    });
    Object.defineProperty(second, "scrollWidth", {
      get() { operations.push("read:second:naturalWidth"); return 920; }
    });

    const adaptive = new AdaptiveContent(() => undefined);
    adaptive.refresh(preview);

    const lastClear = Math.max(...operations.flatMap((operation) => operation.startsWith("clear:") ? [operations.indexOf(operation)] : []));
    const readIndices = operations.flatMap((operation, index) => operation.startsWith("read:") ? [index] : []);
    const writeIndices = operations.flatMap((operation, index) => operation.startsWith("write:") ? [index] : []);
    expect(lastClear).toBeLessThan(Math.min(...readIndices));
    expect(Math.max(...readIndices)).toBeLessThan(Math.min(...writeIndices));
    expect(operations.filter((operation) => operation.startsWith("write:"))).toEqual([
      "write:first:class:kami-content-frame",
      "write:--kami-content-frame-width:style:700px",
      "write:second:class:kami-content-frame",
      "write:--kami-content-frame-width:style:700px"
    ]);
    adaptive.destroy();
  });

  it("ignores Lucide UI icons inside controls and collapse indicators", () => {
    const adaptive = new AdaptiveContent(() => undefined);
    for (const context of ["button", ".callout-icon", ".collapse-indicator", ".heading-collapse-indicator", ".list-collapse-indicator"]) {
      const classes = new Set<string>();
      const icon = {
        classList: {
          add: (name: string) => classes.add(name),
          remove: (name: string) => classes.delete(name),
          contains: (name: string) => classes.has(name)
        },
        matches: (selector: string) => selector === ".svg-icon",
        closest: (selector: string) => selector === context ? {} : null
      } as unknown as HTMLElement;
      const section = {
        isConnected: true,
        matches: () => false,
        querySelectorAll: (selector: string) =>
          selector === ".mermaid, table, pre, svg, img, canvas, iframe, .internal-embed" ? [icon] : [],
        children: [],
        ownerDocument: {}
      } as unknown as HTMLElement;
      const preview = {
        querySelectorAll: (selector: string) => selector === ".markdown-preview-section" ? [section] : []
      } as unknown as HTMLElement;
      adaptive.refresh(preview);
      expect(classes.has("kami-content-frame")).toBe(false);
    }
    adaptive.destroy();
  });

  it("invalidates only the preview containing new content or loaded media", () => {
    const schedule = vi.fn();
    const mediaHandlers: EventListener[] = [];
    const child = {} as Node;
    const first = {
      contains: (node: Node) => node === child,
      addEventListener: (_name: string, handler: EventListener) => mediaHandlers.push(handler),
      removeEventListener: () => undefined
    } as unknown as HTMLElement;
    const second = { ...first, contains: () => false } as unknown as HTMLElement;
    const adaptive = new AdaptiveContent(schedule);
    adaptive.configure(new Set([first, second]));
    mocks.mutationCallbacks.at(-1)?.([{ target: child }] as MutationRecord[], {} as MutationObserver);
    expect(schedule).toHaveBeenCalledExactlyOnceWith(first);
    schedule.mockClear();
    mediaHandlers[1]({ currentTarget: second } as unknown as Event);
    expect(schedule).toHaveBeenCalledExactlyOnceWith(second);
    adaptive.destroy();
  });

  it("cancels deferred postprocessing when unloaded", () => {
    const cancel = vi.spyOn(window, "cancelAnimationFrame");
    const adaptive = new AdaptiveContent(() => undefined);
    const element = { ownerDocument: { defaultView: window } } as HTMLElement;
    adaptive.process(element, { getSectionInfo: () => ({}) } as never);
    adaptive.destroy();
    expect(cancel).toHaveBeenCalledWith(1);
  });

  it("leaves native status-bar geometry untouched", () => {
    const values = new Map<string, string>();
    const root = {} as HTMLElement;
    const body = {
      style: {
        getPropertyValue: (name: string) => values.get(name) ?? "",
        setProperty: (name: string, value: string) => values.set(name, value),
        removeProperty: (name: string) => values.delete(name)
      }
    } as unknown as HTMLElement;
    const ownerDocument = {
      body,
      querySelector: () => root,
      defaultView: window
    } as unknown as Document;
    Object.defineProperty(root, "ownerDocument", { value: ownerDocument });
    vi.stubGlobal("document", ownerDocument);

    const PluginUnderTest = KamiReaderCompanion as unknown as new () => KamiReaderCompanion;
    const plugin = new PluginUnderTest();
    plugin.onload();
    mocks.layoutReady?.();
    mocks.animationCallback?.(0);

    expect(values.size).toBe(0);
    expect(mocks.observedElements).not.toContain(root);
    expect(mocks.resizeCallback).toBeNull();

    plugin.onunload();
  });
});
