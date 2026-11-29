import { BookOpenText, FilePlus2, Search } from "lucide-react";
import type { Translator } from "../../lib/i18n";

export interface EmptyEditorStateProps {
  onNewEntry: () => void;
  onOpenSearch: () => void;
  t: Translator;
}

export function EmptyEditorState({
  onNewEntry,
  onOpenSearch,
  t,
}: EmptyEditorStateProps) {
  return (
    <div className="editor-empty">
      <div className="editor-empty-icon">
        <BookOpenText size={26} strokeWidth={1.6} />
      </div>
      <h2>{t("选择一份文档开始阅读")}</h2>
      <p>{t("从左侧目录树打开任意 Markdown、JSON、CSV 或文本文件，或快速新建一份文档。")}</p>
      <div className="editor-empty-actions">
        <button type="button" className="btn btn-primary btn-sm" onClick={onNewEntry}>
          <FilePlus2 size={14} strokeWidth={2} />
          <span>{t("新建文档")}</span>
        </button>
        <button type="button" className="btn btn-sm" onClick={onOpenSearch}>
          <Search size={14} strokeWidth={2} />
          <span>{t("搜索工作区")}</span>
        </button>
      </div>
    </div>
  );
}
