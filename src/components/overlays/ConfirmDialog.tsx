import { X } from "lucide-react";
import type { Translator } from "../../lib/i18n";
import { Modal } from "./Modal";

export interface ConfirmDialogProps {
  title: string;
  message: string;
  confirmLabel: string;
  secondaryLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onSecondary?: () => void;
  onCancel: () => void;
  t: Translator;
}

export function ConfirmDialog({
  title,
  message,
  confirmLabel,
  secondaryLabel,
  cancelLabel,
  danger = false,
  busy = false,
  onConfirm,
  onSecondary,
  onCancel,
  t,
}: ConfirmDialogProps) {
  return (
    <Modal onClose={onCancel} disableEscape={busy}>
      <div className="dialog-card" role="alertdialog" aria-modal="true">
        <div className="dialog-header">
          <h2>{title}</h2>
          <button
            type="button"
            className="icon-btn"
            aria-label={t("关闭")}
            disabled={busy}
            onClick={onCancel}
          >
            <X size={16} strokeWidth={1.9} />
          </button>
        </div>
        <p className="dialog-message">{message}</p>
        <div className="dialog-actions">
          <button type="button" className="btn" disabled={busy} onClick={onCancel}>
            {cancelLabel ?? t("取消")}
          </button>
          {secondaryLabel && onSecondary && (
            <button type="button" className="btn" disabled={busy} onClick={onSecondary}>
              {secondaryLabel}
            </button>
          )}
          <button
            type="button"
            className={`btn ${danger ? "btn-danger" : "btn-primary"}`}
            disabled={busy}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}
