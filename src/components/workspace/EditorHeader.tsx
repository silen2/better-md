import type { MouseEvent } from "react";
import {
  BookOpen,
  ChevronRight,
  Code2,
  Columns2,
  FolderTree,
  ListTree,
  Menu,
  PanelLeftOpen,
  Save,
  Search,
  Settings,
  Table,
  Unlink2,
} from "lucide-react";
import type {
  CsvViewMode,
  FileKind,
  JsonViewMode,
  SaveState,
  ViewMode,
} from "../../types/workspace";
import type { Translator } from "../../lib/i18n";
import { breadcrumbSegments } from "../../lib/paths";
import { currentDesktopWindow, isDesktopRuntime } from "../../lib/desktop";
import { WindowControls } from "../chrome/WindowControls";

export interface EditorHeaderProps {
  workspaceRoot: string;
  currentPath?: string;
  fileKind?: FileKind;
  sidebarVisible: boolean;
  menuOpen: boolean;
  maximized: boolean;
  viewMode: ViewMode;
  compareMode?: boolean;
  outlineOpen: boolean;
  jsonViewMode: JsonViewMode;
  csvViewMode: CsvViewMode;
  toolFeedback?: string;
  isDirty: boolean;
  saveState: SaveState;
  onExpandSidebar: () => void;
  onToggleMenu: () => void;
  onOpenSearch: () => void;
  onOpenSettings: () => void;
  onSave: () => void;
  onMarkdownMode: (mode: ViewMode) => void;
  onExitCompare?: () => void;
  onToggleOutline: () => void;
  onJsonViewMode: (mode: JsonViewMode) => void;
  onCsvViewMode: (mode: CsvViewMode) => void;
  onCloseWindow: () => void;
  t: Translator;
}

export function EditorHeader({
  workspaceRoot,
  currentPath,
  fileKind,
  sidebarVisible,
  menuOpen,
  maximized,
  viewMode,
  compareMode = false,
  outlineOpen,
  jsonViewMode,
  csvViewMode,
  toolFeedback,
  isDirty,
  saveState,
  onExpandSidebar,
  onToggleMenu,
  onOpenSearch,
  onOpenSettings,
  onSave,
  onMarkdownMode,
  onExitCompare,
  onToggleOutline,
  onJsonViewMode,
  onCsvViewMode,
  onCloseWindow,
  t,
}: EditorHeaderProps) {
  const segments = currentPath ? breadcrumbSegments(workspaceRoot, currentPath) : [];

  const handleDragMouseDown = (event: MouseEvent<HTMLDivElement>) => {
    if (event.button === 0 && event.detail === 1 && isDesktopRuntime()) {
      void currentDesktopWindow().startDragging();
    }
  };

  const handleDragDoubleClick = () => {
    if (isDesktopRuntime()) {
      void currentDesktopWindow().toggleMaximize();
    }
  };

  return (
    <header className="canvas-topbar">
      <div className="canvas-topbar-left">
        {!sidebarVisible && (
          <>
            <button
              type="button"
              className={`icon-btn ${menuOpen ? "is-active" : ""}`}
              title={t("主菜单")}
              aria-label={t("主菜单")}
              onClick={onToggleMenu}
            >
              <Menu size={15} strokeWidth={1.9} />
            </button>
            <button
              type="button"
              className="icon-btn"
              title={t("展开侧边栏")}
              aria-label={t("展开侧边栏")}
              onClick={onExpandSidebar}
            >
              <PanelLeftOpen size={15} strokeWidth={1.9} />
            </button>
            <span className="topbar-divider" aria-hidden="true" />
          </>
        )}

        <div className="editor-breadcrumb" title={currentPath ?? ""}>
          {segments.length > 0 ? (
            segments.map((segment, index) => {
              const isLast = index === segments.length - 1;
              return (
                <span key={`${segment}-${index}`} className="breadcrumb-item">
                  {index > 0 && <ChevronRight size={13} className="breadcrumb-sep" />}
                  <span className={`breadcrumb-segment ${isLast ? "is-current" : ""}`}>
                    {segment}
                  </span>
                </span>
              );
            })
          ) : (
            <span className="breadcrumb-segment">{t("未打开文件")}</span>
          )}
          {isDirty && (
            <span
              className="dirty-indicator"
              title={t("有未保存的更改")}
              aria-label={t("有未保存的更改")}
            />
          )}
        </div>
      </div>

      <div
        className="canvas-drag-spacer"
        data-tauri-drag-region
        onMouseDown={handleDragMouseDown}
        onDoubleClick={handleDragDoubleClick}
      />

      <div className="canvas-topbar-right">
        {toolFeedback && <span className="tool-feedback">{toolFeedback}</span>}

        {fileKind === "md" && (
          <>
            <div className="segmented" role="group" aria-label={t("Markdown 视图模式")}>
              <button
                type="button"
                className={`segmented-item ${!compareMode && viewMode === "text" ? "is-selected" : ""}`}
                disabled={compareMode}
                title={compareMode ? t("分页对比模式下不可切换") : undefined}
                onClick={() => onMarkdownMode("text")}
              >
                <Code2 size={13} strokeWidth={1.9} />
                <span>{t("源码模式")}</span>
              </button>
              <button
                type="button"
                className={`segmented-item ${!compareMode && viewMode === "split" ? "is-selected" : ""}`}
                disabled={compareMode}
                title={compareMode ? t("分页对比模式下不可切换") : undefined}
                onClick={() => onMarkdownMode("split")}
              >
                <Columns2 size={13} strokeWidth={1.9} />
                <span>{t("分栏")}</span>
              </button>
              <button
                type="button"
                className={`segmented-item ${compareMode || viewMode === "preview" ? "is-selected" : ""}`}
                onClick={() => onMarkdownMode("preview")}
              >
                <BookOpen size={13} strokeWidth={1.9} />
                <span>{t("阅读")}</span>
              </button>
            </div>
            {!compareMode && viewMode !== "text" && (
              <button
                type="button"
                className={`icon-btn ${outlineOpen ? "is-active" : ""}`}
                title={t("显示或隐藏目录大纲")}
                aria-label={t("目录大纲")}
                aria-pressed={outlineOpen}
                onClick={onToggleOutline}
              >
                <ListTree size={15} strokeWidth={1.9} />
              </button>
            )}
          </>
        )}

        {fileKind === "json" && (
          <div className="segmented" role="group" aria-label={t("JSON 工具")}>
            <button
              type="button"
              className={`segmented-item ${!compareMode && jsonViewMode === "code" ? "is-selected" : ""}`}
              disabled={compareMode}
              title={compareMode ? t("分页对比模式下不可切换") : undefined}
              onClick={() => onJsonViewMode("code")}
            >
              <Code2 size={13} strokeWidth={1.9} />
              <span>{t("源码")}</span>
            </button>
            <button
              type="button"
              className={`segmented-item ${compareMode || jsonViewMode === "tree" ? "is-selected" : ""}`}
              onClick={() => onJsonViewMode("tree")}
            >
              <FolderTree size={13} strokeWidth={1.9} />
              <span>{t("树形")}</span>
            </button>
          </div>
        )}

        {fileKind === "csv" && (
          <div className="segmented" role="group" aria-label={t("CSV 工具")}>
            <button
              type="button"
              className={`segmented-item ${compareMode || csvViewMode === "table" ? "is-selected" : ""}`}
              onClick={() => onCsvViewMode("table")}
            >
              <Table size={13} strokeWidth={1.9} />
              <span>{t("表格")}</span>
            </button>
            <button
              type="button"
              className={`segmented-item ${!compareMode && csvViewMode === "text" ? "is-selected" : ""}`}
              disabled={compareMode}
              title={compareMode ? t("分页对比模式下不可切换") : undefined}
              onClick={() => onCsvViewMode("text")}
            >
              <Code2 size={13} strokeWidth={1.9} />
              <span>{t("源码")}</span>
            </button>
          </div>
        )}

        {compareMode && onExitCompare && (
          <button
            type="button"
            className="tool-btn"
            title={t("取消分页对比")}
            onClick={onExitCompare}
          >
            <Unlink2 size={13} strokeWidth={1.9} />
            <span>{t("退出对比")}</span>
          </button>
        )}

        {currentPath && (
          <button
            type="button"
            className={`tool-btn ${isDirty ? "is-save-dirty" : ""}`}
            title={t(isDirty ? "有未保存的更改" : "已保存")}
            aria-label={t("保存")}
            disabled={!isDirty || saveState === "saving"}
            onClick={onSave}
          >
            <Save size={13.5} strokeWidth={1.9} />
            <span>{saveState === "saving" ? t("保存中…") : t("保存")}</span>
          </button>
        )}

        {!sidebarVisible && (
          <>
            <span className="topbar-divider" aria-hidden="true" />
            <button
              type="button"
              className="icon-btn"
              title={t("搜索")}
              aria-label={t("搜索")}
              onClick={onOpenSearch}
            >
              <Search size={14.5} strokeWidth={1.9} />
            </button>
            <button
              type="button"
              className="icon-btn"
              title={t("设置")}
              aria-label={t("设置")}
              onClick={onOpenSettings}
            >
              <Settings size={14.5} strokeWidth={1.9} />
            </button>
          </>
        )}

        <span className="topbar-divider" aria-hidden="true" />
        <WindowControls
          maximized={maximized}
          onCloseWindow={onCloseWindow}
          t={t}
        />
      </div>
    </header>
  );
}
