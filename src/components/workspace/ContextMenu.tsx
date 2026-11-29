import { useEffect, useRef } from "react";
import { FilePlus2, Pencil, Trash2 } from "lucide-react";
import type { FileNode } from "../../types/workspace";
import type { Translator } from "../../lib/i18n";

export interface ContextMenuState {
  node: FileNode;
  x: number;
  y: number;
}

export interface ContextMenuProps {
  menu: ContextMenuState;
  onCreate: (node: FileNode) => void;
  onRename: (node: FileNode) => void;
  onDelete: (node: FileNode) => void;
  onClose: () => void;
  t: Translator;
}

export function ContextMenu({
  menu,
  onCreate,
  onRename,
  onDelete,
  onClose,
  t,
}: ContextMenuProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        onClose();
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose]);

  const maxLeft = typeof window !== "undefined" ? Math.max(8, window.innerWidth - 196) : menu.x;
  const maxTop = typeof window !== "undefined" ? Math.max(8, window.innerHeight - 140) : menu.y;
  const left = Math.min(menu.x, maxLeft);
  const top = Math.min(menu.y, maxTop);

  return (
    <div
      ref={ref}
      className="context-menu"
      role="menu"
      style={{ left, top }}
    >
      <button
        type="button"
        className="menu-item"
        role="menuitem"
        onClick={() => {
          onCreate(menu.node);
          onClose();
        }}
      >
        <span className="menu-item-icon"><FilePlus2 size={14} strokeWidth={1.85} /></span>
        <span className="menu-item-label">{t(menu.node.is_dir ? "在此新建…" : "新建")}</span>
      </button>

      <button
        type="button"
        className="menu-item"
        role="menuitem"
        onClick={() => {
          onRename(menu.node);
          onClose();
        }}
      >
        <span className="menu-item-icon"><Pencil size={14} strokeWidth={1.85} /></span>
        <span className="menu-item-label">{t("重命名")}</span>
      </button>

      <div className="menu-separator" role="separator" />

      <button
        type="button"
        className="menu-item is-danger"
        role="menuitem"
        onClick={() => {
          onDelete(menu.node);
          onClose();
        }}
      >
        <span className="menu-item-icon"><Trash2 size={14} strokeWidth={1.85} /></span>
        <span className="menu-item-label">{t("删除")}</span>
      </button>
    </div>
  );
}
