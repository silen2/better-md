import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn() }));
vi.mock("@tauri-apps/plugin-updater", () => ({ check: vi.fn() }));
vi.mock("@tauri-apps/api/webviewWindow", () => ({ WebviewWindow: vi.fn() }));
vi.mock("@tauri-apps/api/window", () => ({ getCurrentWindow: vi.fn() }));

import {
  createWorkspaceEntry,
  deleteWorkspaceEntry,
  isDesktopRuntime,
  renameWorkspaceEntry,
  writeWorkspaceTextFile,
} from "./tauri";
import { invoke } from "@tauri-apps/api/core";

afterEach(() => {
  delete (window as Window & { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;
  vi.clearAllMocks();
});

describe("workspace entry commands", () => {
  it("uses typed create, rename, and delete payloads", () => {
    createWorkspaceEntry("D:/notes", "D:/notes/new.md", false);
    renameWorkspaceEntry("D:/notes", "D:/notes/new.md", "renamed.md");
    deleteWorkspaceEntry("D:/notes", "D:/notes/renamed.md");
    expect(invoke).toHaveBeenNthCalledWith(1, "create_workspace_entry", {
      root: "D:/notes", path: "D:/notes/new.md", isDir: false,
    });
    expect(invoke).toHaveBeenNthCalledWith(2, "rename_workspace_entry", {
      root: "D:/notes", path: "D:/notes/new.md", newName: "renamed.md",
    });
    expect(invoke).toHaveBeenNthCalledWith(3, "delete_workspace_entry", {
      root: "D:/notes", path: "D:/notes/renamed.md",
    });
  });
});

describe("isDesktopRuntime", () => {
  it("is false in a browser and true when Tauri internals are exposed", () => {
    expect(isDesktopRuntime()).toBe(false);
    (window as Window & { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ = {};
    expect(isDesktopRuntime()).toBe(true);
  });
});

describe("writeWorkspaceTextFile", () => {
  it("uses the restricted backend save command", () => {
    writeWorkspaceTextFile("D:/notes", "D:/notes/todo.md", "# Todo");
    expect(invoke).toHaveBeenCalledWith("write_text_file", {
      root: "D:/notes",
      path: "D:/notes/todo.md",
      content: "# Todo",
    });
  });
});
