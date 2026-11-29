import { Copy, Minus, Square, X } from "lucide-react";
import type { Translator } from "../../lib/i18n";
import { currentDesktopWindow, isDesktopRuntime } from "../../lib/desktop";

export interface WindowControlsProps {
  maximized: boolean;
  onCloseWindow: () => void;
  t: Translator;
}

export function WindowControls({
  maximized,
  onCloseWindow,
  t,
}: WindowControlsProps) {
  const control = async (action: "minimize" | "maximize") => {
    if (!isDesktopRuntime()) return;
    const win = currentDesktopWindow();
    if (action === "minimize") await win.minimize();
    if (action === "maximize") await win.toggleMaximize();
  };

  return (
    <div className="window-controls">
      <button
        type="button"
        className="window-control-btn"
        title={t("最小化")}
        aria-label={t("最小化")}
        onClick={() => void control("minimize")}
      >
        <Minus size={14} strokeWidth={1.85} />
      </button>
      <button
        type="button"
        className="window-control-btn"
        title={t("最大化或还原")}
        aria-label={t("最大化或还原")}
        onClick={() => void control("maximize")}
      >
        {maximized ? (
          <Copy size={12} strokeWidth={1.9} />
        ) : (
          <Square size={12} strokeWidth={1.9} />
        )}
      </button>
      <button
        type="button"
        className="window-control-btn is-close"
        title={t("关闭窗口")}
        aria-label={t("关闭窗口")}
        onClick={onCloseWindow}
      >
        <X size={15} strokeWidth={1.9} />
      </button>
    </div>
  );
}
