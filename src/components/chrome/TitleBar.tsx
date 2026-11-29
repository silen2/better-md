import type { MouseEvent } from "react";
import {
  BookOpen,
  Copy,
  Menu,
  Minus,
  Monitor,
  Moon,
  PanelLeft,
  Search,
  Settings,
  Square,
  Sun,
  X,
} from "lucide-react";
import appIcon from "../../assets/bettermd-icon.png";
import type { ThemePreference } from "../../types/workspace";
import type { Translator } from "../../lib/i18n";
import { currentDesktopWindow, isDesktopRuntime } from "../../lib/desktop";

export interface TitleBarProps {
  workspaceName?: string;
  activeFileName?: string;
  isDirty?: boolean;
  isWelcome: boolean;
  maximized: boolean;
  menuOpen: boolean;
  sidebarVisible: boolean;
  themePreference: ThemePreference;
  findShortcut: string;
  onToggleMenu: () => void;
  onToggleSidebar: () => void;
  onOpenSearch: () => void;
  onCycleTheme: () => void;
  onOpenSettings: () => void;
  onCloseWindow: () => void;
  t: Translator;
}

function themeLabelKey(theme: ThemePreference): string {
  if (theme === "light") return "纯净白";
  if (theme === "paper") return "暖纸白";
  if (theme === "dark") return "深邃暗";
  return "跟随系统";
}

function ThemeIcon({ theme }: { theme: ThemePreference }) {
  if (theme === "light") return <Sun size={15} strokeWidth={1.85} />;
  if (theme === "paper") return <BookOpen size={15} strokeWidth={1.85} />;
  if (theme === "dark") return <Moon size={15} strokeWidth={1.85} />;
  return <Monitor size={15} strokeWidth={1.85} />;
}

export function TitleBar({
  workspaceName,
  activeFileName,
  isDirty,
  isWelcome,
  maximized,
  menuOpen,
  sidebarVisible,
  themePreference,
  findShortcut,
  onToggleMenu,
  onToggleSidebar,
  onOpenSearch,
  onCycleTheme,
  onOpenSettings,
  onCloseWindow,
  t,
}: TitleBarProps) {
  const handleWindowControl = async (action: "minimize" | "maximize") => {
    if (!isDesktopRuntime()) return;
    const win = currentDesktopWindow();
    if (action === "minimize") await win.minimize();
    if (action === "maximize") await win.toggleMaximize();
  };

  const handleDragMouseDown = (event: MouseEvent<HTMLDivElement>) => {
    if (event.button === 0 && event.detail === 1 && isDesktopRuntime()) {
      void currentDesktopWindow().startDragging();
    }
  };

  const handleDragDoubleClick = () => {
    if (isDesktopRuntime()) {
      void currentDesktopWindow().toggleMaximize();
    }
  };

  return (
    <header className={`titlebar ${isWelcome ? "is-welcome" : ""}`}>
      <div className="titlebar-left">
        <button
          type="button"
          className={`titlebar-brand ${menuOpen ? "is-active" : ""}`}
          title={t("主菜单")}
          aria-label={t("主菜单")}
          aria-expanded={menuOpen}
          onClick={onToggleMenu}
        >
          <img src={appIcon} alt="BetterMD" />
          <Menu size={14} strokeWidth={2} />
        </button>

        {!isWelcome && (
          <>
            <span className="titlebar-divider" aria-hidden="true" />
            <button
              type="button"
              className={`icon-btn ${sidebarVisible ? "is-active" : ""}`}
              title={t(sidebarVisible ? "收起侧边栏" : "展开侧边栏")}
              aria-label={t(sidebarVisible ? "收起侧边栏" : "展开侧边栏")}
              onClick={onToggleSidebar}
            >
              <PanelLeft size={15} strokeWidth={1.85} />
            </button>
          </>
        )}
      </div>

      <div
        className="titlebar-drag"
        data-tauri-drag-region
        onMouseDown={handleDragMouseDown}
        onDoubleClick={handleDragDoubleClick}
      >
        {!isWelcome && (
          <div className="titlebar-title">
            <span className="titlebar-workspace-name">{workspaceName ?? "BetterMD"}</span>
            {activeFileName && (
              <>
                <span className="titlebar-file-sep" aria-hidden="true">/</span>
                <span className="titlebar-file-name">{activeFileName}</span>
              </>
            )}
            {isDirty && (
              <span
                className="titlebar-dirty-dot"
                title={t("有未保存的更改")}
                aria-label={t("有未保存的更改")}
              />
            )}
          </div>
        )}
      </div>

      <div className="titlebar-right">
        <div className="titlebar-actions">
          {!isWelcome && (
            <button
              type="button"
              className="titlebar-search-trigger"
              title={t("搜索")}
              aria-label={t("搜索")}
              onClick={onOpenSearch}
            >
              <Search size={13} strokeWidth={2} />
              <span>{t("搜索")}</span>
              {findShortcut && <kbd className="keycap">{findShortcut}</kbd>}
            </button>
          )}

          <button
            type="button"
            className="icon-btn"
            title={`${t("切换主题")} · ${t(themeLabelKey(themePreference))}`}
            aria-label={t("切换主题")}
            onClick={onCycleTheme}
          >
            <ThemeIcon theme={themePreference} />
          </button>

          <button
            type="button"
            className="icon-btn"
            title={t("设置")}
            aria-label={t("设置")}
            onClick={onOpenSettings}
          >
            <Settings size={15} strokeWidth={1.85} />
          </button>
        </div>

        <div className="window-controls">
          <button
            type="button"
            className="window-control-btn"
            title={t("最小化")}
            aria-label={t("最小化")}
            onClick={() => void handleWindowControl("minimize")}
          >
            <Minus size={14} strokeWidth={1.8} />
          </button>
          <button
            type="button"
            className="window-control-btn"
            title={t("最大化或还原")}
            aria-label={t("最大化或还原")}
            onClick={() => void handleWindowControl("maximize")}
          >
            {maximized ? <Copy size={12} strokeWidth={1.9} /> : <Square size={12} strokeWidth={1.9} />}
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
      </div>
    </header>
  );
}
