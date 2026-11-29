import { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  LocateFixed,
  Plus,
  SlidersHorizontal,
} from "lucide-react";
import type { FileKind, FileNode } from "../../types/workspace";
import type { Translator } from "../../lib/i18n";
import { ALL_FILE_KINDS } from "../../lib/paths";
import { FileTree } from "./FileTree";

export interface SidebarProps {
  workspaceName: string;
  width: number;
  nodes: FileNode[];
  expanded: Set<string>;
  activePath?: string;
  contextNodePath?: string;
  kinds: Set<FileKind>;
  canGoBack: boolean;
  canGoForward: boolean;
  onHistory: (direction: -1 | 1) => void;
  onToggleKind: (kind: FileKind) => void;
  onLocateActive: () => void;
  onNewEntry: () => void;
  onToggleDir: (path: string) => void;
  onOpenFile: (node: FileNode) => void;
  onOpenContextMenu: (node: FileNode, x: number, y: number) => void;
  t: Translator;
}

const KIND_LABELS: Record<FileKind, string> = {
  md: "Markdown (.md)",
  json: "JSON (.json)",
  text: "文本 (.txt)",
  csv: "CSV (.csv)",
};

export function Sidebar({
  workspaceName,
  width,
  nodes,
  expanded,
  activePath,
  contextNodePath,
  kinds,
  canGoBack,
  canGoForward,
  onHistory,
  onToggleKind,
  onLocateActive,
  onNewEntry,
  onToggleDir,
  onOpenFile,
  onOpenContextMenu,
  t,
}: SidebarProps) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterRef = useRef<HTMLDivElement>(null);
  const filterBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!filtersOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        filterRef.current &&
        !filterRef.current.contains(target) &&
        filterBtnRef.current &&
        !filterBtnRef.current.contains(target)
      ) {
        setFiltersOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFiltersOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [filtersOpen]);

  const isFiltered = kinds.size < ALL_FILE_KINDS.length;

  return (
    <aside className="sidebar" style={{ width }}>
      <div className="sidebar-header">
        <span className="sidebar-title" title={workspaceName}>
          {workspaceName}
        </span>
        <button
          type="button"
          className="icon-btn"
          title={t("新建")}
          aria-label={t("新建")}
          onClick={onNewEntry}
        >
          <Plus size={15} strokeWidth={2} />
        </button>
      </div>

      <div className="sidebar-subbar">
        <div className="sidebar-tools">
          <button
            type="button"
            className="icon-btn icon-btn-sm"
            title={t("后退到上一个打开的文件")}
            aria-label={t("后退到上一个打开的文件")}
            disabled={!canGoBack}
            onClick={() => onHistory(-1)}
          >
            <ChevronLeft size={14} strokeWidth={2} />
          </button>
          <button
            type="button"
            className="icon-btn icon-btn-sm"
            title={t("前进到下一个打开的文件")}
            aria-label={t("前进到下一个打开的文件")}
            disabled={!canGoForward}
            onClick={() => onHistory(1)}
          >
            <ChevronRight size={14} strokeWidth={2} />
          </button>
        </div>
        <div className="sidebar-tools">
          <button
            ref={filterBtnRef}
            type="button"
            className={`icon-btn icon-btn-sm ${filtersOpen || isFiltered ? "is-active" : ""}`}
            title={t("筛选文件类型")}
            aria-label={t("筛选文件类型")}
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen((open) => !open)}
          >
            <SlidersHorizontal size={13.5} strokeWidth={2} />
          </button>
          <button
            type="button"
            className="icon-btn icon-btn-sm"
            title={t("定位当前文件")}
            aria-label={t("定位当前文件")}
            disabled={!activePath}
            onClick={onLocateActive}
          >
            <LocateFixed size={13.5} strokeWidth={2} />
          </button>
        </div>
      </div>

      {filtersOpen && (
        <div ref={filterRef} className="filter-popover" role="region" aria-label={t("显示文件类型")}>
          <div className="filter-popover-title">{t("显示文件类型")}</div>
          {ALL_FILE_KINDS.map((kind) => (
            <label key={kind} className="filter-option">
              <input
                type="checkbox"
                checked={kinds.has(kind)}
                onChange={() => onToggleKind(kind)}
              />
              <span className={`format-dot kind-${kind}`} />
              <span>{t(KIND_LABELS[kind])}</span>
            </label>
          ))}
          <div className="filter-summary">
            {t("已选 {count}/4", { count: kinds.size })}
          </div>
        </div>
      )}

      <div className="sidebar-tree-scroll">
        {nodes.length > 0 ? (
          <FileTree
            nodes={nodes}
            expanded={expanded}
            activePath={activePath}
            contextNodePath={contextNodePath}
            onToggleDir={onToggleDir}
            onOpenFile={onOpenFile}
            onOpenContextMenu={onOpenContextMenu}
            t={t}
          />
        ) : (
          <div className="sidebar-empty">
            {t("此工作区中暂无符合筛选条件的文档。")}
          </div>
        )}
      </div>
    </aside>
  );
}
