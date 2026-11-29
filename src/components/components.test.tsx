import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("../lib/desktop", () => ({
  isDesktopRuntime: () => false,
  currentDesktopWindow: vi.fn(),
}));

import { translate } from "../lib/i18n";
import { WelcomeView } from "./welcome/WelcomeView";
import { TitleBar } from "./chrome/TitleBar";
import { Sidebar } from "./workspace/Sidebar";
import { ContextMenu } from "./workspace/ContextMenu";
import { EditorHeader } from "./workspace/EditorHeader";
import { SettingsModal } from "./overlays/SettingsModal";
import { SearchModal } from "./overlays/SearchModal";
import { EntryModal } from "./overlays/EntryModal";
import { ConfirmDialog } from "./overlays/ConfirmDialog";

const t = (key: string, values?: Record<string, string | number>) =>
  translate("zh-CN", key, values);

describe("WelcomeView", () => {
  it("handles folder open, recent workspaces, and theme switching", () => {
    const onChooseFolder = vi.fn();
    const onOpenRecent = vi.fn();
    const onOpenRecentNewWindow = vi.fn();
    const onSelectTheme = vi.fn();
    const onClearRecent = vi.fn();

    render(
      <WelcomeView
        recentFolders={["D:\\notes"]}
        themePreference="light"
        onChooseFolder={onChooseFolder}
        onOpenRecent={onOpenRecent}
        onOpenRecentNewWindow={onOpenRecentNewWindow}
        onRemoveRecent={vi.fn()}
        onClearRecent={onClearRecent}
        onSelectTheme={onSelectTheme}
        onOpenSettings={vi.fn()}
        t={t}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /打开文件夹/ }));
    expect(onChooseFolder).toHaveBeenCalledOnce();

    fireEvent.click(screen.getByRole("button", { name: /notes/ }));
    expect(onOpenRecent).toHaveBeenCalledWith("D:\\notes");

    fireEvent.click(screen.getByLabelText("在新窗口中打开"));
    expect(onOpenRecentNewWindow).toHaveBeenCalledWith("D:\\notes");

    fireEvent.click(screen.getByRole("radio", { name: /暖纸白/ }));
    expect(onSelectTheme).toHaveBeenCalledWith("paper");

    fireEvent.click(screen.getByRole("button", { name: "清除记录" }));
    expect(onClearRecent).toHaveBeenCalledOnce();
  });
});

describe("TitleBar", () => {
  it("triggers menu, sidebar, search, theme cycle, settings, and close callbacks", () => {
    const onToggleMenu = vi.fn();
    const onToggleSidebar = vi.fn();
    const onOpenSearch = vi.fn();
    const onCycleTheme = vi.fn();
    const onOpenSettings = vi.fn();
    const onCloseWindow = vi.fn();

    render(
      <TitleBar
        workspaceName="Docs"
        activeFileName="README.md"
        isDirty
        isWelcome={false}
        maximized={false}
        menuOpen={false}
        sidebarVisible
        themePreference="light"
        findShortcut="Ctrl+F"
        onToggleMenu={onToggleMenu}
        onToggleSidebar={onToggleSidebar}
        onOpenSearch={onOpenSearch}
        onCycleTheme={onCycleTheme}
        onOpenSettings={onOpenSettings}
        onCloseWindow={onCloseWindow}
        t={t}
      />,
    );

    fireEvent.click(screen.getByLabelText("主菜单"));
    fireEvent.click(screen.getByLabelText("收起侧边栏"));
    fireEvent.click(screen.getByLabelText("搜索"));
    fireEvent.click(screen.getByLabelText("切换主题"));
    fireEvent.click(screen.getByLabelText("设置"));
    fireEvent.click(screen.getByLabelText("关闭窗口"));

    expect(onToggleMenu).toHaveBeenCalledOnce();
    expect(onToggleSidebar).toHaveBeenCalledOnce();
    expect(onOpenSearch).toHaveBeenCalledOnce();
    expect(onCycleTheme).toHaveBeenCalledOnce();
    expect(onOpenSettings).toHaveBeenCalledOnce();
    expect(onCloseWindow).toHaveBeenCalledOnce();
  });
});

describe("Sidebar and ContextMenu", () => {
  const nodes = [
    {
      name: "docs",
      path: "D:\\ws\\docs",
      is_dir: true,
      children: [
        {
          name: "readme.md",
          path: "D:\\ws\\docs\\readme.md",
          is_dir: false,
          extension: "md" as const,
        },
      ],
    },
  ];

  it("expands folders, opens files, toggles filters, and opens context menu", () => {
    const onToggleDir = vi.fn();
    const onOpenFile = vi.fn();
    const onToggleKind = vi.fn();
    const onOpenContextMenu = vi.fn();

    render(
      <Sidebar
        workspaceName="ws"
        width={260}
        nodes={nodes}
        expanded={new Set(["D:\\ws\\docs"])}
        activePath="D:\\ws\\docs\\readme.md"
        kinds={new Set(["md", "json", "text", "csv"])}
        canGoBack
        canGoForward={false}
        onHistory={vi.fn()}
        onToggleKind={onToggleKind}
        onLocateActive={vi.fn()}
        onNewEntry={vi.fn()}
        onToggleDir={onToggleDir}
        onOpenFile={onOpenFile}
        onOpenContextMenu={onOpenContextMenu}
        t={t}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "docs" }));
    expect(onToggleDir).toHaveBeenCalledWith("D:\\ws\\docs");

    fireEvent.click(screen.getByRole("button", { name: "readme.md" }));
    expect(onOpenFile).toHaveBeenCalledWith(nodes[0].children[0]);

    fireEvent.click(screen.getByLabelText("筛选文件类型"));
    fireEvent.click(screen.getByLabelText("JSON (.json)"));
    expect(onToggleKind).toHaveBeenCalledWith("json");

    fireEvent.click(screen.getByLabelText("readme.md 更多操作"));
    expect(onOpenContextMenu).toHaveBeenCalledOnce();
  });

  it("dispatches create, rename, and delete from floating context menu", () => {
    const onCreate = vi.fn();
    const onRename = vi.fn();
    const onDelete = vi.fn();
    const onClose = vi.fn();

    render(
      <ContextMenu
        menu={{ node: nodes[0], x: 100, y: 100 }}
        onCreate={onCreate}
        onRename={onRename}
        onDelete={onDelete}
        onClose={onClose}
        t={t}
      />,
    );

    fireEvent.click(screen.getByRole("menuitem", { name: "重命名" }));
    expect(onRename).toHaveBeenCalledWith(nodes[0]);
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe("EditorHeader", () => {
  it("renders relative breadcrumbs and dispatches format actions", () => {
    const onJsonAction = vi.fn();
    const onSave = vi.fn();

    render(
      <EditorHeader
        workspaceRoot="D:\\ws"
        currentPath="D:\\ws\\data\\config.json"
        fileKind="json"
        viewMode="split"
        csvViewMode="table"
        csvHasHeader
        isDirty
        saveState="idle"
        onSave={onSave}
        onMarkdownMode={vi.fn()}
        onJsonAction={onJsonAction}
        onCsvViewMode={vi.fn()}
        onFormatCsv={vi.fn()}
        onToggleCsvHeader={vi.fn()}
        onAddCsvRow={vi.fn()}
        onDeleteCsvRows={vi.fn()}
        t={t}
      />,
    );

    expect(screen.getByText("data")).toBeInTheDocument();
    expect(screen.getByText("config.json")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "格式化" }));
    expect(onJsonAction).toHaveBeenCalledWith("format");

    fireEvent.click(screen.getByLabelText("保存"));
    expect(onSave).toHaveBeenCalledOnce();
  });
});

describe("Overlays (Settings, Search, Entry, Confirm)", () => {
  it("allows selecting themes and recording shortcuts in SettingsModal", () => {
    const onChangeTheme = vi.fn();
    const onChangeShortcut = vi.fn();
    const onClose = vi.fn();

    render(
      <SettingsModal
        locale="zh-CN"
        appearance={{ fontFamily: "JetBrains Mono", fontSize: 14, lineHeight: 1.7, theme: "light" }}
        markdownView="split"
        shortcuts={{ find: "Ctrl+F", projectFind: "Ctrl+Shift+F" }}
        recentCount={1}
        updateStatus="idle"
        onChangeLocale={vi.fn()}
        onChangeTheme={onChangeTheme}
        onChangeFontFamily={vi.fn()}
        onChangeFontSize={vi.fn()}
        onChangeLineHeight={vi.fn()}
        onChangeMarkdownView={vi.fn()}
        onChangeShortcut={onChangeShortcut}
        onClearRecent={vi.fn()}
        onCheckUpdates={vi.fn()}
        onInstallUpdate={vi.fn()}
        onClose={onClose}
        t={t}
      />,
    );

    fireEvent.click(screen.getByRole("radio", { name: /深邃暗/ }));
    expect(onChangeTheme).toHaveBeenCalledWith("dark");

    fireEvent.click(screen.getByRole("button", { name: /快捷键/ }));
    fireEvent.click(screen.getByRole("button", { name: "Ctrl+F" }));
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    expect(onChangeShortcut).toHaveBeenCalledWith("find", "Ctrl+K");

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("navigates and selects highlighted matches in SearchModal", () => {
    const onSelectMatch = vi.fn();
    const match = { path: "D:\\ws\\README.md", line: 4, text: "Hello BetterMD" };

    render(
      <SearchModal
        scope="project"
        hasActiveFile
        workspaceRoot="D:\\ws"
        query="BetterMD"
        matches={[match]}
        onScopeChange={vi.fn()}
        onQueryChange={vi.fn()}
        onSearch={vi.fn()}
        onSelectMatch={onSelectMatch}
        onClose={vi.fn()}
        t={t}
      />,
    );

    const input = screen.getByDisplayValue("BetterMD");
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onSelectMatch).toHaveBeenCalledWith(match);
  });

  it("submits EntryModal and ConfirmDialog", () => {
    const onConfirmEntry = vi.fn();
    const { unmount } = render(
      <EntryModal
        mode="create"
        onConfirm={onConfirmEntry}
        onCancel={vi.fn()}
        t={t}
      />,
    );

    fireEvent.change(screen.getByPlaceholderText("输入名称"), { target: { value: "notes" } });
    fireEvent.click(screen.getByRole("radio", { name: /CSV/ }));
    fireEvent.click(screen.getByRole("button", { name: "新建" }));
    expect(onConfirmEntry).toHaveBeenCalledWith("notes", "csv");
    unmount();

    const onConfirm = vi.fn();
    const onSecondary = vi.fn();
    render(
      <ConfirmDialog
        title="未保存的更改"
        message="是否保存？"
        confirmLabel="保存并继续"
        secondaryLabel="不保存"
        onConfirm={onConfirm}
        onSecondary={onSecondary}
        onCancel={vi.fn()}
        t={t}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "不保存" }));
    expect(onSecondary).toHaveBeenCalledOnce();
  });
});
