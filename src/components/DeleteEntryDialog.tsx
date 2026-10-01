import type { Translator } from "../i18n";

type DeleteEntryDialogProps = { name: string; isDirectory: boolean; onConfirm: () => void; onCancel: () => void; t: Translator };

export function DeleteEntryDialog({ name, isDirectory, onConfirm, onCancel, t }: DeleteEntryDialogProps) {
  return <div className="modal" role="presentation"><div className="dialog" role="alertdialog" aria-modal="true"><h2>{t("删除")}</h2><p>{t(isDirectory ? "确定删除文件夹 {name} 及其所有内容吗？" : "确定删除文件 {name} 吗？", { name })}</p><div className="dialog-actions"><button className="danger" onClick={onConfirm}>{t("删除")}</button><button onClick={onCancel}>{t("取消")}</button></div></div></div>;
}
