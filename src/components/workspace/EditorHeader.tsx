import {
  BookOpen,
  ChevronRight,
  Code2,
  Columns2,
  Plus,
  Save,
  Table,
  Trash2,
} from "lucide-react";
import type {
  CsvViewMode,
  FileKind,
  JsonTransform,
  SaveState,
  ViewMode,
} from "../../types/workspace";
import type { Translator } from "../../lib/i18n";
import { breadcrumbSegments } from "../../lib/paths";

export interface EditorHeaderProps {
  workspaceRoot: string;
  currentPath?: string;
  fileKind?: FileKind;
  viewMode: ViewMode;
  csvViewMode: CsvViewMode;
  csvHasHeader: boolean;
  toolFeedback?: string;
  isDirty: boolean;
  saveState: SaveState;
  onSave: () => void;
  onMarkdownMode: (mode: ViewMode) => void;
  onJsonAction: (action: JsonTransform) => void;
  onCsvViewMode: (mode: CsvViewMode) => void;
  onFormatCsv: () => void;
  onToggleCsvHeader: () => void;
  onAddCsvRow: () => void;
  onDeleteCsvRows: () => void;
  t: Translator;
}

export function EditorHeader({
  workspaceRoot,
  currentPath,
  fileKind,
  viewMode,
  csvViewMode,
  csvHasHeader,
  toolFeedback,
  isDirty,
  saveState,
  onSave,
  onMarkdownMode,
  onJsonAction,
  onCsvViewMode,
  onFormatCsv,
  onToggleCsvHeader,
  onAddCsvRow,
  onDeleteCsvRows,
  t,
}: EditorHeaderProps) {
  const segments = currentPath ? breadcrumbSegments(workspaceRoot, currentPath) : [];

  return (
    <div className="editor-header">
      <div className="editor-breadcrumb" title={currentPath ?? ""}>
        {segments.length > 0 ? (
          segments.map((segment, index) => {
            const isLast = index === segments.length - 1;
            return (
              <span key={`${segment}-${index}`} style={{ display: "inline-flex", alignItems: "center", gap: 4, minWidth: 0 }}>
                {index > 0 && <ChevronRight size={13} className="breadcrumb-sep" />}
                <span className={`breadcrumb-segment ${isLast ? "is-current" : ""}`}>
                  {segment}
                </span>
              </span>
            );
          })
        ) : (
          <span className="breadcrumb-segment">{t("未打开文件")}</span>
        )}
      </div>

      <div className="editor-toolbar-right">
        {toolFeedback && <span className="tool-feedback">{toolFeedback}</span>}

        {fileKind === "md" && (
          <div className="segmented" role="group" aria-label={t("Markdown 视图模式")}>
            <button
              type="button"
              className={`segmented-item ${viewMode === "text" ? "is-selected" : ""}`}
              onClick={() => onMarkdownMode("text")}
            >
              <Code2 size={13} strokeWidth={1.9} />
              <span>{t("源码模式")}</span>
            </button>
            <button
              type="button"
              className={`segmented-item ${viewMode === "split" ? "is-selected" : ""}`}
              onClick={() => onMarkdownMode("split")}
            >
              <Columns2 size={13} strokeWidth={1.9} />
              <span>{t("分栏")}</span>
            </button>
            <button
              type="button"
              className={`segmented-item ${viewMode === "preview" ? "is-selected" : ""}`}
              onClick={() => onMarkdownMode("preview")}
            >
              <BookOpen size={13} strokeWidth={1.9} />
              <span>{t("阅读")}</span>
            </button>
          </div>
        )}

        {fileKind === "json" && (
          <div className="tool-group" role="group" aria-label={t("JSON 工具")}>
            <button
              type="button"
              className="tool-btn"
              title={t("格式化 JSON")}
              onClick={() => onJsonAction("format")}
            >
              {t("格式化")}
            </button>
            <button
              type="button"
              className="tool-btn"
              title={t("压缩 JSON")}
              onClick={() => onJsonAction("minify")}
            >
              {t("压缩")}
            </button>
            <button
              type="button"
              className="tool-btn"
              title={t("转义 JSON 文本")}
              onClick={() => onJsonAction("escape")}
            >
              {t("转义")}
            </button>
            <button
              type="button"
              className="tool-btn"
              title={t("去转义 JSON 文本")}
              onClick={() => onJsonAction("unescape")}
            >
              {t("去转义")}
            </button>
            <button
              type="button"
              className="tool-btn"
              title={t("校验 JSON 格式")}
              onClick={() => onJsonAction("validate")}
            >
              {t("校验")}
            </button>
          </div>
        )}

        {fileKind === "csv" && (
          <div className="tool-group" role="group" aria-label={t("CSV 工具")}>
            <div className="segmented">
              <button
                type="button"
                className={`segmented-item ${csvViewMode === "table" ? "is-selected" : ""}`}
                onClick={() => onCsvViewMode("table")}
              >
                <Table size={13} strokeWidth={1.9} />
                <span>{t("表格")}</span>
              </button>
              <button
                type="button"
                className={`segmented-item ${csvViewMode === "text" ? "is-selected" : ""}`}
                onClick={() => onCsvViewMode("text")}
              >
                <Code2 size={13} strokeWidth={1.9} />
                <span>{t("源码")}</span>
              </button>
            </div>

            <button
              type="button"
              className={`tool-btn ${csvHasHeader ? "is-active" : ""}`}
              onClick={onToggleCsvHeader}
            >
              {t("首行表头")}
            </button>

            <button type="button" className="tool-btn" onClick={onFormatCsv}>
              {t("规范化")}
            </button>

            {csvViewMode === "table" && (
              <>
                <button type="button" className="tool-btn" onClick={onAddCsvRow}>
                  <Plus size={13} strokeWidth={2} />
                  <span>{t("添加行")}</span>
                </button>
                <button type="button" className="tool-btn" onClick={onDeleteCsvRows}>
                  <Trash2 size={13} strokeWidth={1.9} />
                  <span>{t("删除选中")}</span>
                </button>
              </>
            )}
          </div>
        )}

        {currentPath && (
          <button
            type="button"
            className={`tool-btn ${isDirty ? "is-save-dirty" : ""}`}
            title={t(isDirty ? "有未保存的更改" : "已保存")}
            aria-label={t("保存")}
            disabled={!isDirty || saveState === "saving"}
            onClick={onSave}
          >
            <Save size={14} strokeWidth={1.9} />
            <span>{saveState === "saving" ? t("保存中…") : t("保存")}</span>
          </button>
        )}
      </div>
    </div>
  );
}
