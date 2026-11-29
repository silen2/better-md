import { useEffect, type PropsWithChildren } from "react";

export interface ModalProps extends PropsWithChildren {
  onClose: () => void;
  alignTop?: boolean;
  disableEscape?: boolean;
}

export function Modal({
  onClose,
  alignTop = false,
  disableEscape = false,
  children,
}: ModalProps) {
  useEffect(() => {
    if (disableEscape) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [disableEscape, onClose]);

  return (
    <div
      className={`modal-backdrop ${alignTop ? "is-top" : ""}`}
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      {children}
    </div>
  );
}
