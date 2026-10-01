import type { Translator } from "../i18n";

type UnsavedChangesDialogProps = {
  closing: boolean;
  saving: boolean;
  onSave: () => void;
  onDiscard: () => void;
  onCancel: () => void;
  t: Translator;
};

export function UnsavedChangesDialog({
  closing,
  saving,
  onSave,
  onDiscard,
  onCancel,
  t,
}: UnsavedChangesDialogProps) {
  return (
    <div className="modal" role="presentation">
      <div className="dialog unsaved-dialog" role="alertdialog" aria-modal="true">
        <h2>{t("未保存的更改")}</h2>
        <p>{t("当前文件有未保存的更改。")}</p>
        <div className="dialog-actions">
          <button className="primary" disabled={saving} onClick={onSave}>
            {saving ? t("保存中…") : closing ? t("保存并关闭") : t("保存并继续")}
          </button>
          <button disabled={saving} onClick={onDiscard}>{closing ? t("不保存并关闭") : t("不保存")}</button>
          <button disabled={saving} onClick={onCancel}>{t("取消")}</button>
        </div>
      </div>
    </div>
  );
}
