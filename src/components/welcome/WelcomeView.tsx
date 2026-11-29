import {
  BookOpen,
  ExternalLink,
  Folder,
  FolderOpen,
  Monitor,
  Moon,
  Settings,
  Sun,
  X,
} from "lucide-react";
import appIcon from "../../assets/bettermd-icon.png";
import type { ThemePreference } from "../../types/workspace";
import type { Translator } from "../../lib/i18n";
import { baseName } from "../../lib/paths";

export interface WelcomeViewProps {
  recentFolders: string[];
  themePreference: ThemePreference;
  onChooseFolder: () => void;
  onOpenRecent: (folder: string) => void;
  onOpenRecentNewWindow: (folder: string) => void;
  onRemoveRecent: (folder: string) => void;
  onClearRecent: () => void;
  onSelectTheme: (theme: ThemePreference) => void;
  onOpenSettings: () => void;
  t: Translator;
}

const THEME_OPTIONS: { id: ThemePreference; label: string; icon: typeof Sun }[] = [
  { id: "light", label: "纯净白", icon: Sun },
  { id: "paper", label: "暖纸白", icon: BookOpen },
  { id: "dark", label: "深邃暗", icon: Moon },
  { id: "system", label: "跟随系统", icon: Monitor },
];

export function WelcomeView({
  recentFolders,
  themePreference,
  onChooseFolder,
  onOpenRecent,
  onOpenRecentNewWindow,
  onRemoveRecent,
  onClearRecent,
  onSelectTheme,
  onOpenSettings,
  t,
}: WelcomeViewProps) {
  return (
    <div className="welcome-view">
      <div className="welcome-container">
        <section className="welcome-hero">
          <div className="welcome-icon-frame">
            <img src={appIcon} alt="BetterMD" />
          </div>
          <h1>{t("安静阅读与编辑你的本地文档")}</h1>
          <p className="welcome-subtitle">
            {t("专为本地 Markdown、JSON、CSV 与纯文本打造的轻量桌面阅读器与编辑器。")}
          </p>

          <div className="welcome-formats" aria-hidden="true">
            <span className="format-pill">
              <span className="format-dot kind-md" />
              Markdown
            </span>
            <span className="format-pill">
              <span className="format-dot kind-json" />
              JSON
            </span>
            <span className="format-pill">
              <span className="format-dot kind-csv" />
              CSV
            </span>
            <span className="format-pill">
              <span className="format-dot kind-text" />
              Text
            </span>
          </div>

          <div className="welcome-actions">
            <button type="button" className="btn btn-primary" onClick={onChooseFolder}>
              <FolderOpen size={16} strokeWidth={2} />
              <span>{t("打开文件夹")}</span>
            </button>
            <button type="button" className="btn" onClick={onOpenSettings}>
              <Settings size={15} strokeWidth={1.85} />
              <span>{t("偏好设置")}</span>
            </button>
          </div>
        </section>

        <section className="welcome-recent">
          <div className="welcome-recent-header">
            <h2>{t("最近打开")}</h2>
            {recentFolders.length > 0 && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={onClearRecent}
              >
                {t("清除记录")}
              </button>
            )}
          </div>

          {recentFolders.length > 0 ? (
            <div className="welcome-recent-list">
              {recentFolders.map((folder) => (
                <div key={folder} className="recent-row">
                  <button
                    type="button"
                    className="recent-row-main"
                    onClick={() => onOpenRecent(folder)}
                  >
                    <span className="recent-folder-badge">
                      <Folder size={16} strokeWidth={1.85} />
                    </span>
                    <span className="recent-folder-meta">
                      <strong>{baseName(folder)}</strong>
                      <span>{folder}</span>
                    </span>
                  </button>
                  <div className="recent-row-actions">
                    <button
                      type="button"
                      className="icon-btn"
                      title={t("在新窗口中打开")}
                      aria-label={t("在新窗口中打开")}
                      onClick={() => onOpenRecentNewWindow(folder)}
                    >
                      <ExternalLink size={14} strokeWidth={1.85} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      title={t("从列表中移除")}
                      aria-label={t("从列表中移除")}
                      onClick={() => onRemoveRecent(folder)}
                    >
                      <X size={14} strokeWidth={1.85} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="welcome-empty-recent">
              {t("尚未打开过文件夹。历史记录仅保存在本机。")}
            </p>
          )}
        </section>

        <div className="welcome-theme-bar">
          <div className="segmented" role="radiogroup" aria-label={t("主题风格")}>
            {THEME_OPTIONS.map((option) => {
              const Icon = option.icon;
              const selected = themePreference === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={`segmented-item ${selected ? "is-selected" : ""}`}
                  onClick={() => onSelectTheme(option.id)}
                >
                  <Icon size={13} strokeWidth={1.9} />
                  <span>{t(option.label)}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
