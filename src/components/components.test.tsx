import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("../lib/desktop", () => ({
  isDesktopRuntime: () => false,
  currentDesktopWindow: vi.fn(),
}));

import { translate } from "../lib/i18n";
import { WelcomeView } from "./welcome/WelcomeView";
import { Sidebar } from "./workspace/Sidebar";
import { ContextMenu } from "./workspace/ContextMenu";
import { EditorHeader } from "./workspace/EditorHeader";
import { TabBar } from "./workspace/TabBar";
import { extractMarkdownHeadings, MarkdownEditor } from "./editors/MarkdownEditor";
import { formatJsonPath, JsonTreeView } from "./editors/JsonTreeView";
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
    const onCloseWindow = vi.fn();

    render(
      <WelcomeView
        recentFolders={["D:\\notes"]}
        themePreference="light"
        menuOpen={false}
        maximized={false}
        onToggleMenu={vi.fn()}
        onChooseFolder={onChooseFolder}
        onOpenRecent={onOpenRecent}
        onOpenRecentNewWindow={onOpenRecentNewWindow}
        onRemoveRecent={vi.fn()}
        onClearRecent={onClearRecent}
        onSelectTheme={onSelectTheme}
        onOpenSettings={vi.fn()}
        onCloseWindow={onCloseWindow}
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

    fireEvent.click(screen.getByLabelText("关闭窗口"));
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

  it("expands folders, opens files, triggers search/theme/settings, and opens context menu", () => {
    const onToggleDir = vi.fn();
    const onOpenFile = vi.fn();
    const onToggleKind = vi.fn();
    const onOpenContextMenu = vi.fn();
    const onOpenSearch = vi.fn();
    const onSelectTheme = vi.fn();
    const onOpenSettings = vi.fn();

    render(
      <Sidebar
        workspaceName="ws"
        width={264}
        nodes={nodes}
        expanded={new Set(["D:\\ws\\docs"])}
        activePath="D:\\ws\\docs\\readme.md"
        kinds={new Set(["md", "json", "text", "csv"])}
        canGoBack
        canGoForward={false}
        menuOpen={false}
        findShortcut="Ctrl+F"
        themePreference="light"
        locale="zh-CN"
        onToggleMenu={vi.fn()}
        onCollapseSidebar={vi.fn()}
        onOpenSearch={onOpenSearch}
        onHistory={vi.fn()}
        onToggleKind={onToggleKind}
        onLocateActive={vi.fn()}
        onNewEntry={vi.fn()}
        onToggleDir={onToggleDir}
        onOpenFile={onOpenFile}
        onOpenContextMenu={onOpenContextMenu}
        onSelectTheme={onSelectTheme}
        onToggleLocale={vi.fn()}
        onOpenSettings={onOpenSettings}
        t={t}
      />,
    );

    fireEvent.click(screen.getByLabelText("搜索"));
    expect(onOpenSearch).toHaveBeenCalledOnce();

    fireEvent.click(screen.getByRole("radio", { name: "深邃暗" }));
    expect(onSelectTheme).toHaveBeenCalledWith("dark");

    fireEvent.click(screen.getByLabelText("设置"));
    expect(onOpenSettings).toHaveBeenCalledOnce();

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

  it("dispatches rename from floating context menu", () => {
    const onRename = vi.fn();
    const onClose = vi.fn();

    render(
      <ContextMenu
        menu={{ node: nodes[0], x: 100, y: 100 }}
        onCreate={vi.fn()}
        onRename={onRename}
        onDelete={vi.fn()}
        onClose={onClose}
        t={t}
      />,
    );

    fireEvent.click(screen.getByRole("menuitem", { name: "重命名" }));
    expect(onRename).toHaveBeenCalledWith(nodes[0]);
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe("EditorHeader and MarkdownEditor", () => {
  it("renders relative breadcrumbs, format actions, and outline toggle", () => {
    const onJsonViewMode = vi.fn();
    const onSave = vi.fn();
    const onToggleOutline = vi.fn();

    const { rerender } = render(
      <EditorHeader
        workspaceRoot="D:\\ws"
        currentPath="D:\\ws\\data\\config.json"
        fileKind="json"
        sidebarVisible
        menuOpen={false}
        maximized={false}
        viewMode="split"
        outlineOpen={false}
        jsonViewMode="code"
        csvViewMode="table"
        isDirty
        saveState="idle"
        onExpandSidebar={vi.fn()}
        onToggleMenu={vi.fn()}
        onOpenSearch={vi.fn()}
        onOpenSettings={vi.fn()}
        onSave={onSave}
        onMarkdownMode={vi.fn()}
        onToggleOutline={onToggleOutline}
        onJsonViewMode={onJsonViewMode}
        onCsvViewMode={vi.fn()}
        onCloseWindow={vi.fn()}
        t={t}
      />,
    );

    expect(screen.getByText("data")).toBeInTheDocument();
    expect(screen.getByText("config.json")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "树形" }));
    expect(onJsonViewMode).toHaveBeenCalledWith("tree");

    fireEvent.click(screen.getByLabelText("保存"));
    expect(onSave).toHaveBeenCalledOnce();

    rerender(
      <EditorHeader
        workspaceRoot="D:\\ws"
        currentPath="D:\\ws\\README.md"
        fileKind="md"
        sidebarVisible
        menuOpen={false}
        maximized={false}
        viewMode="preview"
        outlineOpen={false}
        jsonViewMode="code"
        csvViewMode="table"
        isDirty={false}
        saveState="idle"
        onExpandSidebar={vi.fn()}
        onToggleMenu={vi.fn()}
        onOpenSearch={vi.fn()}
        onOpenSettings={vi.fn()}
        onSave={onSave}
        onMarkdownMode={vi.fn()}
        onToggleOutline={onToggleOutline}
        onJsonViewMode={onJsonViewMode}
        onCsvViewMode={vi.fn()}
        onCloseWindow={vi.fn()}
        t={t}
      />,
    );

    fireEvent.click(screen.getByLabelText("目录大纲"));
    expect(onToggleOutline).toHaveBeenCalledOnce();
  });

  it("extracts headings ignoring code fences and renders code card + outline", () => {
    const md = "# Title\n\n```md\n# Not A Heading\n```\n\n## Section One\n\n### Detail";
    expect(extractMarkdownHeadings(md)).toEqual([
      { index: 0, level: 1, text: "Title" },
      { index: 1, level: 2, text: "Section One" },
      { index: 2, level: 3, text: "Detail" },
    ]);

    render(
      <MarkdownEditor
        value={md}
        viewMode="preview"
        outlineOpen
        onCloseOutline={vi.fn()}
        onChange={vi.fn()}
        onOpenLink={vi.fn()}
        textareaRef={{ current: null }}
        t={t}
      />,
    );

    expect(screen.getByRole("complementary", { name: "目录大纲" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Section One" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /复制/ })).toBeInTheDocument();
  });

  it("renders TabBar and JsonTreeView with path formatting and filtering", () => {
    const onSelectTab = vi.fn();
    const onCloseTab = vi.fn();
    const { unmount } = render(
      <TabBar
        tabs={[
          {
            node: { name: "a.md", path: "D:\\ws\\a.md", is_dir: false, extension: "md" },
            content: "hi",
            savedContent: "hi",
            viewMode: "split",
            jsonViewMode: "code",
            csvViewMode: "table",
            csvHasHeader: true,
          },
          {
            node: { name: "b.json", path: "D:\\ws\\b.json", is_dir: false, extension: "json" },
            content: "{}",
            savedContent: "{ }",
            viewMode: "split",
            jsonViewMode: "tree",
            csvViewMode: "table",
            csvHasHeader: true,
          },
        ]}
        activePath="D:\\ws\\a.md"
        onSelectTab={onSelectTab}
        onCloseTab={onCloseTab}
        t={t}
      />,
    );

    fireEvent.click(screen.getByRole("tab", { name: "b.json" }));
    expect(onSelectTab).toHaveBeenCalledWith("D:\\ws\\b.json");
    fireEvent.click(screen.getByLabelText("关闭标签页 b.json"));
    expect(onCloseTab).toHaveBeenCalledWith("D:\\ws\\b.json");
    unmount();

    expect(formatJsonPath("$", "app-name", false)).toBe('$["app-name"]');
    expect(formatJsonPath("$.items", 2, true)).toBe("$.items[2]");

    const onNotify = vi.fn();
    render(
      <JsonTreeView
        value={JSON.stringify({ app: "BetterMD", nested: { count: 3 } })}
        onSwitchToCode={vi.fn()}
        onNotify={onNotify}
        t={t}
      />,
    );

    expect(screen.getByText("BetterMD", { exact: false })).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText("筛选键或值…"), { target: { value: "count" } });
    expect(screen.getByText("count")).toBeInTheDocument();
    fireEvent.click(screen.getAllByTitle(/复制路径/)[0]);
    expect(onNotify).toHaveBeenCalledWith("已复制路径");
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
        textTypes={{ markdownView: "split", markdownSyncScroll: true, autoSave: false, autoSaveDelayMs: 1200 }}
        shortcuts={{ find: "Ctrl+F", projectFind: "Ctrl+Shift+F" }}
        recentCount={1}
        updateStatus="idle"
        onChangeLocale={vi.fn()}
        onChangeTheme={onChangeTheme}
        onChangeFontFamily={vi.fn()}
        onChangeFontSize={vi.fn()}
        onChangeLineHeight={vi.fn()}
        onChangeMarkdownView={vi.fn()}
        onToggleMarkdownSyncScroll={vi.fn()}
        onToggleAutoSave={vi.fn()}
        onChangeAutoSaveDelay={vi.fn()}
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

    const onSecondary = vi.fn();
    render(
      <ConfirmDialog
        title="未保存的更改"
        message="是否保存？"
        confirmLabel="保存并继续"
        secondaryLabel="不保存"
        onConfirm={vi.fn()}
        onSecondary={onSecondary}
        onCancel={vi.fn()}
        t={t}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "不保存" }));
    expect(onSecondary).toHaveBeenCalledOnce();
  });
});
