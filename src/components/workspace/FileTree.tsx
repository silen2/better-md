import type { MouseEvent } from "react";
import {
  AlignLeft,
  Braces,
  ChevronRight,
  FileText,
  Folder,
  FolderOpen,
  MoreHorizontal,
  Table,
} from "lucide-react";
import type { FileKind, FileNode } from "../../types/workspace";
import type { Translator } from "../../lib/i18n";

export interface FileTreeProps {
  nodes: FileNode[];
  expanded: Set<string>;
  activePath?: string;
  contextNodePath?: string;
  onToggleDir: (path: string) => void;
  onOpenFile: (node: FileNode) => void;
  onOpenContextMenu: (node: FileNode, x: number, y: number) => void;
  t: Translator;
  nested?: boolean;
}

function FileKindIcon({ kind }: { kind?: FileKind }) {
  if (kind === "md") return <FileText size={14} strokeWidth={1.85} />;
  if (kind === "json") return <Braces size={14} strokeWidth={1.85} />;
  if (kind === "csv") return <Table size={14} strokeWidth={1.85} />;
  return <AlignLeft size={14} strokeWidth={1.85} />;
}

export function FileTree({
  nodes,
  expanded,
  activePath,
  contextNodePath,
  onToggleDir,
  onOpenFile,
  onOpenContextMenu,
  t,
  nested = false,
}: FileTreeProps) {
  const triggerMenuFromContext = (event: MouseEvent, node: FileNode) => {
    event.preventDefault();
    onOpenContextMenu(node, event.clientX, event.clientY);
  };

  const triggerMenuFromButton = (event: MouseEvent<HTMLButtonElement>, node: FileNode) => {
    event.stopPropagation();
    const rect = event.currentTarget.getBoundingClientRect();
    onOpenContextMenu(node, rect.right, rect.bottom + 4);
  };

  return (
    <ul className={nested ? "tree-children" : "tree-list"}>
      {nodes.map((node) => {
        const isOpen = node.is_dir && expanded.has(node.path);
        const isActive = !node.is_dir && activePath === node.path;
        const isMenuOpen = contextNodePath === node.path;

        return (
          <li key={node.path}>
            <div
              className={`tree-item ${isActive ? "is-active" : ""} ${isMenuOpen ? "is-menu-open" : ""}`}
              onContextMenu={(event) => triggerMenuFromContext(event, node)}
            >
              {node.is_dir ? (
                <button
                  type="button"
                  className="tree-row"
                  aria-expanded={isOpen}
                  onClick={() => onToggleDir(node.path)}
                >
                  <span className={`tree-chevron ${isOpen ? "is-open" : ""}`}>
                    <ChevronRight size={13} strokeWidth={2} />
                  </span>
                  <span className="tree-icon is-folder">
                    {isOpen ? (
                      <FolderOpen size={14} strokeWidth={1.85} />
                    ) : (
                      <Folder size={14} strokeWidth={1.85} />
                    )}
                  </span>
                  <span className="tree-label">{node.name}</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="tree-row"
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => onOpenFile(node)}
                >
                  <span className={`tree-icon kind-${node.extension ?? "text"}`}>
                    <FileKindIcon kind={node.extension} />
                  </span>
                  <span className="tree-label">{node.name}</span>
                </button>
              )}

              <button
                type="button"
                className="tree-more-btn"
                title={t("更多操作")}
                aria-label={`${node.name} ${t("更多操作")}`}
                onClick={(event) => triggerMenuFromButton(event, node)}
              >
                <MoreHorizontal size={14} strokeWidth={1.9} />
              </button>
            </div>

            {isOpen && node.children && node.children.length > 0 && (
              <FileTree
                nodes={node.children}
                expanded={expanded}
                activePath={activePath}
                contextNodePath={contextNodePath}
                onToggleDir={onToggleDir}
                onOpenFile={onOpenFile}
                onOpenContextMenu={onOpenContextMenu}
                t={t}
                nested
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}
