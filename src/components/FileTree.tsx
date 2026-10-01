import type { FileNode } from "../domain/types";

type FileTreeProps = {
  nodes: FileNode[];
  expanded: Set<string>;
  onToggle(path: string): void;
  onOpen(node: FileNode): void;
  onActions(node: FileNode): void;
  activePath?: string;
};

export function FileTree({ nodes, expanded, onToggle, onOpen, onActions, activePath }: FileTreeProps) {
  return (
    <ul className="tree">
      {nodes.map((node) => (
        <li key={node.path}>
          {node.is_dir ? (
            <>
              <div className="tree-item"><button className="tree-row folder" onClick={() => onToggle(node.path)}><span>{expanded.has(node.path) ? "▾" : "▸"}</span> 📁 {node.name}</button><button className="tree-actions" aria-label="更多操作" title={`${node.name} 更多操作`} onClick={() => onActions(node)}>⋯</button></div>
              {expanded.has(node.path) && (
                <FileTree
                  nodes={node.children ?? []}
                  expanded={expanded}
                  onToggle={onToggle}
                  onOpen={onOpen}
                  onActions={onActions}
                  activePath={activePath}
                />
              )}
            </>
          ) : (
            <div className="tree-item"><button
              className={`tree-row file ${activePath === node.path ? "active" : ""}`}
              onClick={() => onOpen(node)}
            >
              📄 {node.name}
            </button><button className="tree-actions" aria-label="更多操作" title={`${node.name} 更多操作`} onClick={() => onActions(node)}>⋯</button></div>
          )}
        </li>
      ))}
    </ul>
  );
}
