import type { MouseEvent } from "react";
import { AlignLeft, Braces, FileText, Table, X } from "lucide-react";
import type { FileKind, OpenTab } from "../../types/workspace";
import type { Translator } from "../../lib/i18n";

export interface TabBarProps {
  tabs: OpenTab[];
  activePath?: string;
  onSelectTab: (path: string) => void;
  onCloseTab: (path: string) => void;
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
  onSelectTab,
  onCloseTab,
  t,
}: TabBarProps) {
  if (tabs.length === 0) return null;

  const handleAuxClick = (event: MouseEvent<HTMLDivElement>, path: string) => {
    if (event.button === 1) {
      event.preventDefault();
      onCloseTab(path);
    }
  };

  return (
    <div className="tab-bar" role="tablist" aria-label={t("文件")}>
      <div className="tab-bar-scroll">
        {tabs.map((tab) => {
          const isActive = tab.node.path === activePath;
          const isDirty = tab.content !== tab.savedContent;

          return (
            <div
              key={tab.node.path}
              className={`tab-item ${isActive ? "is-active" : ""} ${isDirty ? "is-dirty" : ""}`}
              onAuxClick={(event) => handleAuxClick(event, tab.node.path)}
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
        })}
      </div>
    </div>
  );
}
