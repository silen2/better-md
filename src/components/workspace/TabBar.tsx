import type { MouseEvent, ReactNode } from "react";
import { AlignLeft, Braces, Columns2, FileText, Table, X } from "lucide-react";
import type { ComparePair, FileKind, OpenTab } from "../../types/workspace";
import type { Translator } from "../../lib/i18n";

export interface TabBarProps {
  tabs: OpenTab[];
  activePath?: string;
  comparePair?: ComparePair | null;
  onSelectTab: (path: string) => void;
  onCloseTab: (path: string) => void;
  onOpenTabMenu?: (path: string, x: number, y: number) => void;
  t: Translator;
}

function TabKindIcon({ kind }: { kind?: FileKind }) {
  if (kind === "md") return <FileText size={13} strokeWidth={1.9} />;
  if (kind === "json") return <Braces size={13} strokeWidth={1.9} />;
  if (kind === "csv") return <Table size={13} strokeWidth={1.9} />;
  return <AlignLeft size={13} strokeWidth={1.9} />;
}

export function TabBar({
  tabs,
  activePath,
  comparePair = null,
  onSelectTab,
  onCloseTab,
  onOpenTabMenu,
  t,
}: TabBarProps) {
  if (tabs.length === 0) return null;

  const handleMouseDown = (event: MouseEvent<HTMLDivElement>) => {
    if (event.button === 1) {
      // Prevent Windows/Chromium middle-click auto-scroll circle
      event.preventDefault();
    }
  };

  const handleAuxClick = (event: MouseEvent<HTMLDivElement>, path: string) => {
    if (event.button === 1) {
      event.preventDefault();
      event.stopPropagation();
      onCloseTab(path);
    }
  };

  const handleContextMenu = (event: MouseEvent<HTMLDivElement>, path: string) => {
    if (!onOpenTabMenu) return;
    event.preventDefault();
    event.stopPropagation();
    onOpenTabMenu(path, event.clientX, event.clientY);
  };

  const renderTabInner = (tab: OpenTab, isActive: boolean, inSplitGroup = false) => {
    const isDirty = tab.content !== tab.savedContent;

    return (
      <div
        key={tab.node.path}
        className={`${inSplitGroup ? "tab-split-half" : "tab-item"} ${isActive ? "is-active" : ""} ${isDirty ? "is-dirty" : ""}`}
        onMouseDown={handleMouseDown}
        onAuxClick={(event) => handleAuxClick(event, tab.node.path)}
        onContextMenu={(event) => handleContextMenu(event, tab.node.path)}
      >
        <button
          type="button"
          role="tab"
          aria-selected={isActive}
          className="tab-trigger"
          title={tab.node.path}
          onClick={() => onSelectTab(tab.node.path)}
        >
          <span className={`tree-icon kind-${tab.node.extension ?? "text"}`}>
            <TabKindIcon kind={tab.node.extension} />
          </span>
          <span className="tab-label">{tab.node.name}</span>
        </button>

        <button
          type="button"
          className="tab-close"
          title={t("关闭标签页")}
          aria-label={`${t("关闭标签页")} ${tab.node.name}`}
          onClick={(event) => {
            event.stopPropagation();
            onCloseTab(tab.node.path);
          }}
        >
          {isDirty ? (
            <>
              <span className="tab-dirty-dot" aria-hidden="true" />
              <X size={12} strokeWidth={2.1} className="tab-close-icon" />
            </>
          ) : (
            <X size={12} strokeWidth={2.1} />
          )}
        </button>
      </div>
    );
  };

  const items: ReactNode[] = [];
  for (let i = 0; i < tabs.length; i += 1) {
    const tab = tabs[i];
    const next = tabs[i + 1];
    const isMergedPairStart = Boolean(
      comparePair &&
        next &&
        tab.node.path === comparePair[0] &&
        next.node.path === comparePair[1],
    );

    if (isMergedPairStart && next) {
      const leftActive = tab.node.path === activePath;
      const rightActive = next.node.path === activePath;
      const groupActive = leftActive || rightActive;
      items.push(
        <div
          key={`split:${tab.node.path}|${next.node.path}`}
          className={`tab-split-group ${groupActive ? "is-active" : ""}`}
          data-testid="tab-split-group"
        >
          <span className="tab-split-badge" aria-hidden="true" title={t("分页对比")}>
            <Columns2 size={11.5} strokeWidth={2} />
          </span>
          {renderTabInner(tab, leftActive, true)}
          <span className="tab-split-divider" aria-hidden="true" />
          {renderTabInner(next, rightActive, true)}
        </div>,
      );
      i += 1;
      continue;
    }

    const isActive = tab.node.path === activePath;
    items.push(renderTabInner(tab, isActive, false));
  }

  return (
    <div className="tab-bar" role="tablist" aria-label={t("文件")}>
      <div className="tab-bar-scroll">{items}</div>
    </div>
  );
}
