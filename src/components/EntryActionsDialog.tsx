import type { FileNode } from "../domain/types";
import type { Translator } from "../i18n";

type EntryActionsDialogProps = { node: FileNode; onCreate: () => void; onRename: () => void; onDelete: () => void; onClose: () => void; t: Translator };

export function EntryActionsDialog({ node, onCreate, onRename, onDelete, onClose, t }: EntryActionsDialogProps) {
  return <div className="modal" role="presentation"><div className="dialog entry-actions-dialog" role="dialog" aria-modal="true"><h2>{node.name}</h2><div className="dialog-actions"><button onClick={onCreate}>{t("新建")}</button><button onClick={onRename}>{t("重命名")}</button><button className="danger" onClick={onDelete}>{t("删除")}</button><button onClick={onClose}>{t("取消")}</button></div></div></div>;
}
