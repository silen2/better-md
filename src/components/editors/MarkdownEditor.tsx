import { useRef, useState, type MouseEvent, type RefObject } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { ViewMode } from "../../types/workspace";
import type { Translator } from "../../lib/i18n";

export interface MarkdownEditorProps {
  value: string;
  viewMode: ViewMode;
  onChange: (value: string) => void;
  onOpenLink: (href: string) => void;
  textareaRef: RefObject<HTMLTextAreaElement>;
  t: Translator;
}

export function MarkdownEditor({
  value,
  viewMode,
  onChange,
  onOpenLink,
  textareaRef,
  t,
}: MarkdownEditorProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [splitRatio, setSplitRatio] = useState(50);
  const [dragging, setDragging] = useState(false);

  const handleStartDrag = (event: MouseEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(true);

    const onMove = (moveEvent: globalThis.MouseEvent) => {
      const box = containerRef.current?.getBoundingClientRect();
      if (!box || box.width <= 0) return;
      const pct = ((moveEvent.clientX - box.left) / box.width) * 100;
      setSplitRatio(Math.max(25, Math.min(75, pct)));
    };

    const onUp = () => {
      setDragging(false);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const handleArticleClick = (event: MouseEvent<HTMLElement>) => {
    const anchor = (event.target as Element).closest("a") as HTMLAnchorElement | null;
    const href = anchor?.getAttribute("href");
    if (!anchor || !href || /^(https?:|mailto:|#)/i.test(href)) return;
    event.preventDefault();
    onOpenLink(href);
  };

  return (
    <div
      ref={containerRef}
      className={`markdown-stage is-${viewMode}`}
    >
      {viewMode !== "preview" && (
        <div
          className="source-pane"
          style={viewMode === "split" ? { width: `${splitRatio}%` } : undefined}
        >
          <textarea
            ref={textareaRef}
            className="source-textarea"
            aria-label={t("文件编辑器")}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            placeholder={t("开始输入内容…")}
            spellCheck={false}
          />
        </div>
      )}

      {viewMode === "split" && (
        <div
          className={`resize-handle ${dragging ? "is-dragging" : ""}`}
          role="separator"
          aria-orientation="vertical"
          onMouseDown={handleStartDrag}
          onDoubleClick={() => setSplitRatio(50)}
        />
      )}

      {viewMode !== "text" && (
        <div className="markdown-preview-scroll">
          <article className="markdown-article" onClick={handleArticleClick}>
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{value}</ReactMarkdown>
          </article>
        </div>
      )}
    </div>
  );
}
