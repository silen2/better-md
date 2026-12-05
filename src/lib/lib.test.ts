import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn() }));
vi.mock("@tauri-apps/plugin-updater", () => ({ check: vi.fn() }));
vi.mock("@tauri-apps/api/webviewWindow", () => ({ WebviewWindow: vi.fn() }));
vi.mock("@tauri-apps/api/window", () => ({ getCurrentWindow: vi.fn() }));

import { invoke } from "@tauri-apps/api/core";
import {
  baseName,
  breadcrumbSegments,
  expandedPathsForFile,
  findNodeByPath,
  isPathInsideWorkspace,
  joinEntryPath,
  parentDir,
  relativePath,
  resolveWorkspaceLink,
  supportedFileKind,
} from "./paths";
import { parseCsvTable, serializeCsv } from "./csv";
import { isValidJson, prettyJsonOrRaw, transformJson } from "./json";
import { findInText, lineRange, splitHighlightSegments } from "./search";
import { canStartCompare, getValidCompareTabs, resolveComparePair } from "./tabs";
import { canRecordShortcut, normaliseShortcut } from "./shortcuts";
import {
  clampAppearance,
  clampSidebarWidth,
  defaultAppearance,
  normalizeLocale,
  normalizeTheme,
  resolveTheme,
} from "./preferences";
import { translate } from "./i18n";
import {
  createWorkspaceEntry,
  deleteWorkspaceEntry,
  isDesktopRuntime,
  renameWorkspaceEntry,
  writeWorkspaceTextFile,
} from "./desktop";

afterEach(() => {
  delete (window as Window & { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;
  vi.clearAllMocks();
});

describe("paths", () => {
  it("recognizes supported file extensions and resolves workspace paths", () => {
    expect(supportedFileKind("README.MD")).toBe("md");
    expect(supportedFileKind("config.json")).toBe("json");
    expect(supportedFileKind("data.csv")).toBe("csv");
    expect(supportedFileKind("notes.txt")).toBe("text");
    expect(supportedFileKind("photo.png")).toBeUndefined();

    expect(baseName("D:\\docs\\guide.md")).toBe("guide.md");
    expect(parentDir("D:\\docs\\sub\\guide.md")).toBe("D:\\docs\\sub");
    expect(joinEntryPath("D:\\docs", "notes", "md")).toBe("D:\\docs\\notes.md");
    expect(joinEntryPath("D:\\docs", "sub", "folder")).toBe("D:\\docs\\sub");
    expect(relativePath("D:\\docs", "D:\\docs\\sub\\a.md")).toBe("sub/a.md");
    expect(isPathInsideWorkspace("D:\\docs", "D:\\docs\\sub\\a.md")).toBe(true);
    expect(isPathInsideWorkspace("D:\\docs", "D:\\other\\a.md")).toBe(false);
    expect(breadcrumbSegments("D:\\docs", "D:\\docs\\sub\\a.md")).toEqual(["sub", "a.md"]);
  });

  it("resolves relative markdown links and expands ancestor directories", () => {
    expect(resolveWorkspaceLink("D:\\docs\\guide\\intro.md", "../data/config.json#top")).toBe(
      "D:\\docs\\data\\config.json",
    );
    expect([...expandedPathsForFile("D:\\docs\\sub\\note.md")]).toEqual([
      "D:",
      "D:\\docs",
      "D:\\docs\\sub",
    ]);
    const tree = [
      {
        name: "sub",
        path: "D:\\docs\\sub",
        is_dir: true,
        children: [{ name: "note.md", path: "D:\\docs\\sub\\note.md", is_dir: false, extension: "md" as const }],
      },
    ];
    expect(findNodeByPath(tree, "D:\\docs\\sub\\note.md")?.name).toBe("note.md");
  });
});

describe("csv", () => {
  it("parses and serializes delimited CSV tables with or without header", () => {
    const table = parseCsvTable("name,role\nAda,Engineer\nLin,Designer\n", true, "en-US");
    expect(table.headers).toEqual(["name", "role"]);
    expect(table.rows).toHaveLength(2);
    expect(table.rows[0].column_0).toBe("Ada");
    expect(serializeCsv(table)).toContain("Ada,Engineer");

    const noHeader = parseCsvTable("a\tb\n1\t2", false, "zh-CN");
    expect(noHeader.headers).toEqual(["列 1", "列 2"]);
    expect(noHeader.delimiter).toBe("\t");
    expect(noHeader.rows).toHaveLength(2);
  });
});

describe("json", () => {
  it("formats, minifies, escapes, unescapes, and validates JSON", () => {
    expect(transformJson('{"a":1}', "format")).toBe('{\n  "a": 1\n}');
    expect(transformJson('{\n  "a": 1\n}', "minify")).toBe('{"a":1}');
    const escaped = transformJson('{"a":"b"}', "escape");
    expect(transformJson(escaped, "unescape")).toBe('{"a":"b"}');
    expect(transformJson('{"ok":true}', "validate")).toBe('{"ok":true}');
    expect(prettyJsonOrRaw("{bad")).toBe("{bad");
    expect(isValidJson('{"ok":true}')).toBe(true);
    expect(isValidJson("{bad")).toBe(false);
  });
});

describe("search", () => {
  it("finds case-insensitive line matches, line ranges, and highlight segments", () => {
    const text = "First line\nSecond Folio line\nThird line";
    expect(findInText(text, "folio", "a.md")).toEqual([
      { path: "a.md", line: 2, text: "Second Folio line" },
    ]);
    expect(lineRange(text, 2)).toEqual({ start: 11, end: 28 });
    expect(splitHighlightSegments("Hello Folio!", "folio")).toEqual([
      { text: "Hello ", match: false },
      { text: "Folio", match: true },
      { text: "!", match: false },
    ]);
  });
});

describe("shortcuts & preferences & i18n", () => {
  it("normalizes and validates shortcuts", () => {
    const input = { key: "f", ctrlKey: true, shiftKey: true, altKey: false, metaKey: false };
    expect(normaliseShortcut(input)).toBe("Ctrl+Shift+F");
    expect(canRecordShortcut(input)).toBe(true);
    expect(canRecordShortcut({ key: "a", ctrlKey: false, shiftKey: false, altKey: false, metaKey: false })).toBe(false);
  });

  it("migrates legacy dark theme names and resolves all theme preferences", () => {
    expect(normalizeTheme("ide-dark")).toBe("dark");
    expect(normalizeTheme("dim-dark")).toBe("dark");
    expect(normalizeTheme("light")).toBe("light");
    expect(normalizeTheme("paper")).toBe("paper");
    expect(normalizeTheme("unknown")).toBe("system");

    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("paper", true)).toBe("paper");
    expect(resolveTheme("dark", false)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
    expect(resolveTheme("system", true)).toBe("dark");

    expect(clampAppearance(defaultAppearance, "fontSize", 40).fontSize).toBe(24);
    expect(clampAppearance(defaultAppearance, "lineHeight", 0.5).lineHeight).toBe(1.2);
    expect(clampSidebarWidth(900)).toBe(440);
    expect(normalizeLocale("en-US")).toBe("en-US");
    expect(normalizeLocale("other")).toBe("zh-CN");
  });

  it("translates strings with interpolation across locales", () => {
    expect(translate("zh-CN", "已选 {count}/4", { count: 3 })).toBe("已选 3/4");
    expect(translate("en-US", "已选 {count}/4", { count: 3 })).toBe("3/4 selected");
    expect(translate("en-US", "纯净白")).toBe("Pure White");
    expect(translate("en-US", "暖纸白")).toBe("Warm Paper");
  });
});

describe("desktop bridge", () => {
  it("sends typed workspace commands through Tauri invoke", async () => {
    expect(isDesktopRuntime()).toBe(false);
    (window as Window & { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ = {};
    expect(isDesktopRuntime()).toBe(true);

    await writeWorkspaceTextFile("D:/docs", "D:/docs/a.md", "# Hi");
    await createWorkspaceEntry("D:/docs", "D:/docs/b.md", false);
    await renameWorkspaceEntry("D:/docs", "D:/docs/b.md", "c.md");
    await deleteWorkspaceEntry("D:/docs", "D:/docs/c.md");

    expect(invoke).toHaveBeenNthCalledWith(1, "write_text_file", {
      root: "D:/docs",
      path: "D:/docs/a.md",
      content: "# Hi",
    });
    expect(invoke).toHaveBeenNthCalledWith(2, "create_workspace_entry", {
      root: "D:/docs",
      path: "D:/docs/b.md",
      isDir: false,
    });
    expect(invoke).toHaveBeenNthCalledWith(3, "rename_workspace_entry", {
      root: "D:/docs",
      path: "D:/docs/b.md",
      newName: "c.md",
    });
    expect(invoke).toHaveBeenNthCalledWith(4, "delete_workspace_entry", {
      root: "D:/docs",
      path: "D:/docs/c.md",
    });
  });
});

describe("tab split compare helpers", () => {
  const makeTab = (path: string, ext: "md" | "text" | "json", viewMode: "text" | "split" | "preview" = "split") => ({
    node: { name: path.split("/").pop()!, path, is_dir: false, extension: ext },
    content: "",
    savedContent: "",
    viewMode,
    jsonViewMode: "code" as const,
    csvViewMode: "table" as const,
    csvHasHeader: true,
  });

  it("enables compare only for reading-mode markdown tabs when at least 2 tabs are open", () => {
    const a = makeTab("D:/ws/a.md", "md", "preview");
    const b = makeTab("D:/ws/b.md", "md", "split");
    const c = makeTab("D:/ws/c.txt", "text", "preview");

    expect(canStartCompare([a], a.node.path)).toBe(false);
    expect(canStartCompare([a, b], a.node.path)).toBe(true);
    expect(canStartCompare([a, b], b.node.path)).toBe(false);
    expect(canStartCompare([a, c], c.node.path)).toBe(false);
  });

  it("pairs with the right adjacent tab, or left adjacent tab when already last", () => {
    const a = makeTab("D:/ws/a.md", "md", "preview");
    const b = makeTab("D:/ws/b.md", "md", "preview");
    const c = makeTab("D:/ws/c.md", "md", "preview");
    const list = [a, b, c];

    expect(resolveComparePair(list, a.node.path)).toEqual([a.node.path, b.node.path]);
    expect(resolveComparePair(list, b.node.path)).toEqual([b.node.path, c.node.path]);
    expect(resolveComparePair(list, c.node.path)).toEqual([b.node.path, c.node.path]);
    expect(resolveComparePair([a], a.node.path)).toBeNull();
    expect(getValidCompareTabs(list, [a.node.path, b.node.path])?.map((t) => t.node.path)).toEqual([
      a.node.path,
      b.node.path,
    ]);
  });
});
