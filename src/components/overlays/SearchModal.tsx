import { useEffect, useState, type KeyboardEvent } from "react";
import { Search, X } from "lucide-react";
import type { SearchMatch } from "../../types/workspace";
import type { Translator } from "../../lib/i18n";
import { relativePath } from "../../lib/paths";
import { splitHighlightSegments } from "../../lib/search";
import { Modal } from "./Modal";

export interface SearchModalProps {
  scope: "file" | "project";
  hasActiveFile: boolean;
  workspaceRoot?: string;
  query: string;
  matches: SearchMatch[];
  onScopeChange: (scope: "file" | "project") => void;
  onQueryChange: (query: string) => void;
  onSearch: () => void;
  onSelectMatch: (match: SearchMatch) => void;
  onClose: () => void;
  t: Translator;
}

export function SearchModal({
  scope,
  hasActiveFile,
  workspaceRoot,
  query,
  matches,
  onScopeChange,
  onQueryChange,
  onSearch,
  onSelectMatch,
  onClose,
  t,
}: SearchModalProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => {
    setSelectedIndex(0);
  }, [matches, scope]);

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      if (matches.length > 0 && matches[selectedIndex]) {
        onSelectMatch(matches[selectedIndex]);
      } else {
        onSearch();
      }
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setSelectedIndex((idx) => (matches.length ? (idx + 1) % matches.length : 0));
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setSelectedIndex((idx) =>
        matches.length ? (idx - 1 + matches.length) % matches.length : 0,
      );
    }
  };

  return (
    <Modal onClose={onClose} alignTop>
      <div className="search-dialog" role="dialog" aria-modal="true" aria-label={t("搜索")}>
        <div className="search-input-bar">
          <Search size={16} strokeWidth={2} className="search-input-icon" />
          <input
            autoFocus
            className="search-input"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={t(
              scope === "file" ? "输入关键词搜索当前文件…" : "输入关键词搜索整个工作区…",
            )}
          />
          <div className="segmented">
            <button
              type="button"
              className={`segmented-item ${scope === "file" ? "is-selected" : ""}`}
              disabled={!hasActiveFile}
              onClick={() => onScopeChange("file")}
            >
              {t("文件内搜索")}
            </button>
            <button
              type="button"
              className={`segmented-item ${scope === "project" ? "is-selected" : ""}`}
              onClick={() => onScopeChange("project")}
            >
              {t("全项目搜索")}
            </button>
          </div>
          <button
            type="button"
            className="icon-btn"
            title={t("关闭")}
            aria-label={t("关闭")}
            onClick={onClose}
          >
            <X size={15} strokeWidth={2} />
          </button>
        </div>

        <div className="search-results">
          {!query.trim() ? (
            <div className="search-empty">{t("输入关键词开始搜索")}</div>
          ) : matches.length === 0 ? (
            <div className="search-empty">{t("未找到匹配内容")}</div>
          ) : (
            matches.map((match, index) => {
              const segments = splitHighlightSegments(match.text.trim(), query);
              return (
                <button
                  key={`${match.path}:${match.line}:${index}`}
                  type="button"
                  className={`search-result-item ${index === selectedIndex ? "is-highlighted" : ""}`}
                  onMouseEnter={() => setSelectedIndex(index)}
                  onClick={() => onSelectMatch(match)}
                >
                  <div className="search-result-meta">
                    <span className="search-result-file">
                      {match.path ? relativePath(workspaceRoot, match.path) : t("文件内搜索")}
                    </span>
                    <span className="search-result-line">
                      {t("第 {line} 行", { line: match.line })}
                    </span>
                  </div>
                  <div className="search-result-snippet">
                    {segments.map((seg, segIndex) =>
                      seg.match ? (
                        <mark key={segIndex}>{seg.text}</mark>
                      ) : (
                        <span key={segIndex}>{seg.text}</span>
                      ),
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="search-footer">
          <span>
            {query.trim() ? t("找到 {count} 条结果", { count: matches.length }) : ""}
          </span>
          <div className="search-footer-hints">
            <span>
              <kbd className="keycap">↑↓</kbd> {t("选择")}
            </span>
            <span>
              <kbd className="keycap">Enter</kbd> {t("跳转")}
            </span>
            <span>
              <kbd className="keycap">Esc</kbd> {t("关闭")}
            </span>
          </div>
        </div>
      </div>
    </Modal>
  );
}
