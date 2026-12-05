import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { DEMO_WORKSPACE_ROOT } from "./lib/demoWorkspace";
import * as desktop from "./lib/desktop";
import { preferenceKeys } from "./lib/preferences";

describe("App end-to-end workspace flows", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.pushState({}, "", "/?demo=1&open=1");
  });

  afterEach(() => {
    window.history.pushState({}, "", "/");
  });

  it("handles multi-tab reading, JSON tree view, outline TOC, theme switching, and dirty guard", async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByLabelText("文件编辑器")).toBeInTheDocument();
    });

    // Multi-tab: open data/settings.json alongside README.md without losing README.md
    fireEvent.click(screen.getByRole("button", { name: "data" }));
    fireEvent.click(screen.getByRole("button", { name: "settings.json" }));

    await waitFor(() => {
      expect(screen.getByRole("tab", { name: "settings.json" })).toHaveAttribute(
        "aria-selected",
        "true",
      );
    });
    expect(screen.getByRole("tab", { name: "README.md" })).toBeInTheDocument();

    // Switch JSON to Tree Explorer view and verify parsed keys appear
    fireEvent.click(screen.getByRole("button", { name: "树形" }));
    expect(screen.getByRole("tree", { name: "树形" })).toBeInTheDocument();
    expect(screen.getByText("singleWindowFlow")).toBeInTheDocument();

    // Switch back to README.md tab and test reading mode + outline TOC
    fireEvent.click(screen.getByRole("tab", { name: "README.md" }));
    fireEvent.click(screen.getByRole("button", { name: "阅读" }));
    expect(screen.queryByLabelText("文件编辑器")).not.toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("目录大纲"));
    expect(screen.getByRole("complementary", { name: "目录大纲" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "分栏" }));
    expect(screen.getByLabelText("文件编辑器")).toBeInTheDocument();

    // Close clean settings.json tab via close button
    fireEvent.click(screen.getByLabelText("关闭标签页 settings.json"));
    expect(screen.queryByRole("tab", { name: "settings.json" })).not.toBeInTheDocument();

    // Docked sidebar theme selector updates data-theme immediately
    const shell = document.querySelector(".app-shell") as HTMLElement;
    fireEvent.click(screen.getByRole("radio", { name: "暖纸白" }));
    expect(shell.dataset.theme).toBe("paper");
    fireEvent.click(screen.getByRole("radio", { name: "深邃暗" }));
    expect(shell.dataset.theme).toBe("dark");
    fireEvent.click(screen.getByRole("radio", { name: "纯净白" }));
    expect(shell.dataset.theme).toBe("light");

    // Toggle auto-save & sync scroll in Settings -> Reading & Editing
    fireEvent.click(screen.getByLabelText("设置"));
    fireEvent.click(screen.getByRole("button", { name: /阅读与编辑/ }));
    fireEvent.click(screen.getByRole("switch", { name: "自动保存" }));
    expect(screen.getByRole("switch", { name: "自动保存" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    // Turn auto-save back off so we can test manual dirty guard deterministically
    fireEvent.click(screen.getByRole("switch", { name: "自动保存" }));
    fireEvent.keyDown(window, { key: "Escape" });

    // Edit README.md, attempt to return to Welcome, verify dirty guard dialog
    fireEvent.change(screen.getByLabelText("文件编辑器"), {
      target: { value: "# Modified draft" },
    });
    fireEvent.click(screen.getByLabelText("主菜单"));
    fireEvent.click(screen.getByRole("menuitem", { name: "返回欢迎页" }));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "不保存" }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "安静阅读与编辑你的本地文档" })).toBeInTheDocument();
    });
  });

  it("prunes deleted recent folders automatically and blocks opening vanished folders", async () => {
    const deletedFolder = "D:\\Projects\\Deleted-Project";
    window.localStorage.setItem(
      preferenceKeys.recentFolders,
      JSON.stringify([deletedFolder, DEMO_WORKSPACE_ROOT]),
    );
    window.history.pushState({}, "", "/?demo=1");

    render(<App />);

    await waitFor(() => {
      expect(screen.queryByText("Deleted-Project")).not.toBeInTheDocument();
    });
    expect(screen.getByText("Folio-Guide")).toBeInTheDocument();

    // Simulate the remaining valid folder getting deleted after the welcome view rendered
    const existsSpy = vi.spyOn(desktop, "directoryExists").mockResolvedValueOnce(false);
    fireEvent.click(screen.getByRole("button", { name: /Folio-Guide/ }));

    await waitFor(() => {
      expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    });
    expect(screen.getByText(/文件夹不存在或已被删除/)).toBeInTheDocument();
    // Stays on Welcome screen rather than jumping into an empty workspace
    expect(screen.getByRole("heading", { name: "安静阅读与编辑你的本地文档" })).toBeInTheDocument();
    existsSpy.mockRestore();
  });

  it("returns to welcome with an error dialog when launched with a deleted workspace path", async () => {
    const deletedFolder = "D:\\Projects\\Removed-Workspace";
    window.history.pushState(
      {},
      "",
      `/?demo=1&workspace=${encodeURIComponent(deletedFolder)}`,
    );

    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "安静阅读与编辑你的本地文档" })).toBeInTheDocument();
    });
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(screen.getByText(/当前工作区文件夹不存在或已被删除/)).toBeInTheDocument();
  });

  it("closes the desktop window via destroy() cleanly and guards unsaved edits on close", async () => {
    const destroy = vi.fn().mockResolvedValue(undefined);
    const close = vi.fn().mockResolvedValue(undefined);
    const mockWin = {
      isMaximized: vi.fn().mockResolvedValue(false),
      onResized: vi.fn().mockResolvedValue(() => {}),
      onCloseRequested: vi.fn().mockResolvedValue(() => {}),
      onDragDropEvent: vi.fn().mockResolvedValue(() => {}),
      setTitle: vi.fn().mockResolvedValue(undefined),
      destroy,
      close,
    };

    const runtimeSpy = vi.spyOn(desktop, "isDesktopRuntime").mockReturnValue(true);
    const winSpy = vi.spyOn(desktop, "currentDesktopWindow").mockReturnValue(mockWin as never);
    const startupSpy = vi.spyOn(desktop, "getStartupFile").mockResolvedValue(null);
    const filterSpy = vi.spyOn(desktop, "filterExistingDirectories").mockResolvedValue([]);
    const scanSpy = vi.spyOn(desktop, "scanWorkspace").mockResolvedValue([
      {
        name: "note.md",
        path: "D:\\ws\\note.md",
        is_dir: false,
        extension: "md",
      },
    ]);
    const readSpy = vi.spyOn(desktop, "readTextFile").mockResolvedValue("# Clean doc");

    try {
      window.history.pushState({}, "", "/?workspace=D%3A%5Cws&file=D%3A%5Cws%5Cnote.md");
      render(<App />);

      await waitFor(() => {
        expect(screen.getByLabelText("文件编辑器")).toBeInTheDocument();
      });

      // Clean state: clicking top-right close button immediately destroys the window
      fireEvent.click(screen.getByRole("button", { name: "关闭窗口" }));
      expect(destroy).toHaveBeenCalledTimes(1);

      // Dirty state: clicking close opens unsaved confirmation dialog first
      fireEvent.change(screen.getByLabelText("文件编辑器"), {
        target: { value: "# Unsaved edit" },
      });
      fireEvent.click(screen.getByRole("button", { name: "关闭窗口" }));
      expect(screen.getByRole("alertdialog")).toBeInTheDocument();
      expect(destroy).toHaveBeenCalledTimes(1);

      fireEvent.click(screen.getByRole("button", { name: "不保存并关闭" }));
      expect(destroy).toHaveBeenCalledTimes(2);
    } finally {
      runtimeSpy.mockRestore();
      winSpy.mockRestore();
      startupSpy.mockRestore();
      filterSpy.mockRestore();
      scanSpy.mockRestore();
      readSpy.mockRestore();
    }
  });

  it("supports tab right-click compare in reading mode, disables source/split, middle-click close, and batch close", async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByLabelText("文件编辑器")).toBeInTheDocument();
    });

    // Open two more tabs alongside README.md -> [README.md, reading-notes.txt, settings.json]
    fireEvent.click(screen.getByRole("button", { name: "notes" }));
    fireEvent.click(screen.getByRole("button", { name: "reading-notes.txt" }));
    fireEvent.click(screen.getByRole("button", { name: "data" }));
    fireEvent.click(screen.getByRole("button", { name: "settings.json" }));

    await waitFor(() => {
      expect(screen.getByRole("tab", { name: "settings.json" })).toBeInTheDocument();
    });

    // Select README.md (currently in default split mode) -> right-click: 分页对比 must be disabled
    fireEvent.click(screen.getByRole("tab", { name: "README.md" }));
    fireEvent.contextMenu(screen.getByRole("tab", { name: "README.md" }));
    expect(screen.getByRole("menuitem", { name: "分页对比" })).toBeDisabled();
    fireEvent.keyDown(window, { key: "Escape" });

    // Switch README.md to 阅读 mode -> right-click: 分页对比 is now enabled
    fireEvent.click(screen.getByRole("button", { name: "阅读" }));
    fireEvent.contextMenu(screen.getByRole("tab", { name: "README.md" }));
    const compareItem = screen.getByRole("menuitem", { name: "分页对比" });
    expect(compareItem).not.toBeDisabled();
    fireEvent.click(compareItem);

    // Chrome-style merged split tab group + two-pane compare view active
    expect(screen.getByTestId("tab-split-group")).toBeInTheDocument();
    expect(screen.getByTestId("split-compare-view")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "源码模式" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "分栏" })).toBeDisabled();

    // Right-click merged tab to exit compare mode
    fireEvent.contextMenu(screen.getByRole("tab", { name: "README.md" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "取消分页对比" }));
    expect(screen.queryByTestId("split-compare-view")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "源码模式" })).not.toBeDisabled();
    expect(screen.getByRole("button", { name: "分栏" })).not.toBeDisabled();

    // Middle-click (button 1 auxclick) closes settings.json tab
    fireEvent(
      screen.getByRole("tab", { name: "settings.json" }),
      new MouseEvent("auxclick", { bubbles: true, cancelable: true, button: 1 }),
    );
    expect(screen.queryByRole("tab", { name: "settings.json" })).not.toBeInTheDocument();

    // Re-open settings.json and test 关闭其他页 + 关闭全部页 via tab right-click menu
    fireEvent.click(screen.getByRole("button", { name: "settings.json" }));
    await waitFor(() => {
      expect(screen.getByRole("tab", { name: "settings.json" })).toBeInTheDocument();
    });

    fireEvent.contextMenu(screen.getByRole("tab", { name: "README.md" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "关闭其他页" }));
    expect(screen.getByRole("tab", { name: "README.md" })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "reading-notes.txt" })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "settings.json" })).not.toBeInTheDocument();

    fireEvent.contextMenu(screen.getByRole("tab", { name: "README.md" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "关闭全部页" }));
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
  });
});
