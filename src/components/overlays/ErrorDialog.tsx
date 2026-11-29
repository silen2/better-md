import { X } from "lucide-react";
import type { Translator } from "../../lib/i18n";
import { Modal } from "./Modal";

export interface ErrorDialogProps {
  message: string;
  onClose: () => void;
  t: Translator;
}

export function ErrorDialog({ message, onClose, t }: ErrorDialogProps) {
  return (
    <Modal onClose={onClose}>
      <div className="dialog-card" role="alertdialog" aria-modal="true">
        <div className="dialog-header">
          <h2>{t("无法执行此操作")}</h2>
          <button
            type="button"
            className="icon-btn"
            aria-label={t("关闭")}
            onClick={onClose}
          >
            <X size={16} strokeWidth={1.9} />
          </button>
        </div>
        <p className="dialog-message">{message}</p>
        <div className="dialog-actions">
          <button type="button" className="btn btn-primary" onClick={onClose}>
            {t("知道了")}
          </button>
        </div>
      </div>
    </Modal>
  );
}
