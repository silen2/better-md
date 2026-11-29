import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { App } from "./App";

describe("App end-to-end workspace flows", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.pushState({}, "", "/?demo=1&open=1");
  });

  afterEach(() => {
    window.history.pushState({}, "", "/");
  });

  it("handles titlebar controls, markdown view modes, statusbar toggles, and dirty guard", async () => {
    render(<App />);

    // Demo README.md opens automatically in split mode
    await waitFor(() => {
      expect(screen.getByLabelText("文件编辑器")).toBeInTheDocument();
    });

    // Switch Markdown mode: split -> preview -> text -> split
    fireEvent.click(screen.getByRole("button", { name: "阅读" }));
    expect(screen.queryByLabelText("文件编辑器")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "源码模式" }));
    expect(screen.getByLabelText("文件编辑器")).toBeInTheDocument();
    expect(document.querySelector(".markdown-article")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "分栏" }));
    expect(screen.getByLabelText("文件编辑器")).toBeInTheDocument();
    expect(document.querySelector(".markdown-article")).toBeInTheDocument();

    // TitleBar theme cycle updates data-theme cleanly
    const shell = document.querySelector(".app-shell") as HTMLElement;
    fireEvent.click(screen.getByLabelText("切换主题")); // system -> light
    expect(shell.dataset.theme).toBe("light");
    fireEvent.click(screen.getByLabelText("切换主题")); // light -> paper
    expect(shell.dataset.theme).toBe("paper");
    fireEvent.click(screen.getByLabelText("切换主题")); // paper -> dark
    expect(shell.dataset.theme).toBe("dark");

    // TitleBar Settings button opens Settings dialog (not Search)
    fireEvent.click(screen.getByLabelText("设置"));
    expect(screen.getByRole("dialog", { name: "偏好设置" })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "偏好设置" })).not.toBeInTheDocument();

    // TitleBar Search button opens Search dialog
    fireEvent.click(screen.getByLabelText("搜索"));
    expect(screen.getByRole("dialog", { name: "搜索" })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });

    // StatusBar language toggle switches zh-CN <-> en-US immediately
    fireEvent.click(screen.getByRole("button", { name: "中文" }));
    expect(screen.getByRole("button", { name: "EN" })).toBeInTheDocument();
    expect(screen.getByLabelText("Settings")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "EN" }));
    expect(screen.getByLabelText("设置")).toBeInTheDocument();

    // Editing triggers dirty state and guards returning to welcome
    fireEvent.change(screen.getByLabelText("文件编辑器"), {
      target: { value: "# Modified draft" },
    });
    fireEvent.click(screen.getByLabelText("主菜单"));
    fireEvent.click(screen.getByRole("menuitem", { name: "返回欢迎页" }));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "不保存" }));

    // Smooth single-window transition back to Welcome screen
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "安静阅读与编辑你的本地文档" })).toBeInTheDocument();
    });
  });
});
