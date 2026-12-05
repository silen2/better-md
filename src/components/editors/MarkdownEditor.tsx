import {
  isValidElement,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Check, Copy, X } from "lucide-react";
import type { ViewMode } from "../../types/workspace";
import type { Translator } from "../../lib/i18n";

export interface OutlineHeading {
  index: number;
  level: 1 | 2 | 3;
  text: string;
}

export function extractMarkdownHeadings(markdown: string): OutlineHeading[] {
  const headings: OutlineHeading[] = [];
  let inFence = false;
  let index = 0;

  for (const line of markdown.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const match = /^(#{1,3})\s+(.+?)\s*#*\s*$/.exec(line);
    if (match) {
      headings.push({
        index,
        level: match[1].length as 1 | 2 | 3,
        text: match[2].replace(/[*_`~]/g, ""),
      });
      index += 1;
    }
  }
  return headings;
}

function CodeBlockCard({
  children,
  t,
}: {
  children?: ReactNode;
  t: Translator;
}) {
  const [copied, setCopied] = useState(false);

  const codeChild = isValidElement(children) ? children : null;
  const className =
    codeChild && typeof codeChild.props?.className === "string"
      ? codeChild.props.className
      : "";
  const langMatch = /language-([\w-]+)/.exec(className);
  const language = langMatch ? langMatch[1] : "text";
  const rawCode =
    codeChild && codeChild.props?.children != null
      ? String(codeChild.props.children).replace(/\n$/, "")
      : "";

  const handleCopy = async () => {
    try {
      await navigator.clipboard?.writeText(rawCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  return (
    <div className="md-code-card">
      <div className="md-code-header">
        <span className="md-code-lang">{language}</span>
        <button
          type="button"
          className="md-code-copy"
          onClick={() => void handleCopy()}
        >
          {copied ? <Check size={12.5} strokeWidth={2.2} /> : <Copy size={12.5} strokeWidth={1.9} />}
          <span>{t(copied ? "已复制" : "复制")}</span>
        </button>
      </div>
      <pre>{children}</pre>
    </div>
  );
}

export function MarkdownPreviewArticle({
  value,
  onOpenLink,
  t,
}: {
  value: string;
  onOpenLink: (href: string) => void;
  t: Translator;
}) {
  const handleArticleClick = (event: MouseEvent<HTMLElement>) => {
    const anchor = (event.target as Element).closest("a") as HTMLAnchorElement | null;
    const href = anchor?.getAttribute("href");
    if (!anchor || !href || /^(https?:|mailto:|#)/i.test(href)) return;
    event.preventDefault();
    onOpenLink(href);
  };

  const components = useMemo(
    () => ({
      pre: ({ children }: { children?: ReactNode }) => (
        <CodeBlockCard t={t}>{children}</CodeBlockCard>
      ),
    }),
    [t],
  );

  return (
    <article className="markdown-article" onClick={handleArticleClick}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {value}
      </ReactMarkdown>
    </article>
  );
}

export interface MarkdownEditorProps {
  value: string;
  viewMode: ViewMode;
  outlineOpen: boolean;
  syncScroll?: boolean;
  onCloseOutline: () => void;
  onChange: (value: string) => void;
  onOpenLink: (href: string) => void;
  textareaRef: RefObject<HTMLTextAreaElement>;
  t: Translator;
}

export function MarkdownEditor({
  value,
  viewMode,
  outlineOpen,
  syncScroll = true,
  onCloseOutline,
  onChange,
  onOpenLink,
  textareaRef,
  t,
}: MarkdownEditorProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const syncLockRef = useRef<"editor" | "preview" | null>(null);
  const syncTimerRef = useRef<number>();
  const [splitRatio, setSplitRatio] = useState(50);
  const [dragging, setDragging] = useState(false);

  const headings = useMemo(() => extractMarkdownHeadings(value), [value]);

  const scheduleUnlock = () => {
    window.clearTimeout(syncTimerRef.current);
    syncTimerRef.current = window.setTimeout(() => {
      syncLockRef.current = null;
    }, 80);
  };

  const handleEditorScroll = () => {
    if (!syncScroll || viewMode !== "split" || syncLockRef.current === "preview") return;
    const editor = textareaRef.current;
    const preview = previewRef.current;
    if (!editor || !preview) return;
    const maxEditor = editor.scrollHeight - editor.clientHeight;
    const maxPreview = preview.scrollHeight - preview.clientHeight;
    if (maxEditor <= 0 || maxPreview <= 0) return;
    syncLockRef.current = "editor";
    preview.scrollTop = (editor.scrollTop / maxEditor) * maxPreview;
    scheduleUnlock();
  };

  const handlePreviewScroll = () => {
    if (!syncScroll || viewMode !== "split" || syncLockRef.current === "editor") return;
    const editor = textareaRef.current;
    const preview = previewRef.current;
    if (!editor || !preview) return;
    const maxEditor = editor.scrollHeight - editor.clientHeight;
    const maxPreview = preview.scrollHeight - preview.clientHeight;
    if (maxEditor <= 0 || maxPreview <= 0) return;
    syncLockRef.current = "preview";
    editor.scrollTop = (preview.scrollTop / maxPreview) * maxEditor;
    scheduleUnlock();
  };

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

  const jumpToHeading = (headingIndex: number) => {
    const container = previewRef.current;
    if (!container) return;
    const targets = container.querySelectorAll("h1, h2, h3");
    const el = targets[headingIndex];
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <div ref={containerRef} className={`markdown-stage is-${viewMode}`}>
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
            onScroll={handleEditorScroll}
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
        <div
          ref={previewRef}
          className="markdown-preview-scroll"
          onScroll={handlePreviewScroll}
        >
          <MarkdownPreviewArticle value={value} onOpenLink={onOpenLink} t={t} />
        </div>
      )}

      {viewMode !== "text" && outlineOpen && (
        <aside className="markdown-outline" aria-label={t("目录大纲")}>
          <div className="markdown-outline-header">
            <span>{t("目录大纲")}</span>
            <button
              type="button"
              className="icon-btn icon-btn-sm"
              title={t("关闭")}
              aria-label={t("关闭")}
              onClick={onCloseOutline}
            >
              <X size={13} strokeWidth={2} />
            </button>
          </div>
          <div className="markdown-outline-list">
            {headings.length > 0 ? (
              headings.map((item) => (
                <button
                  key={`${item.index}-${item.text}`}
                  type="button"
                  className={`outline-item level-${item.level}`}
                  title={item.text}
                  onClick={() => jumpToHeading(item.index)}
                >
                  {item.text}
                </button>
              ))
            ) : (
              <div className="outline-empty">{t("暂无标题")}</div>
            )}
          </div>
        </aside>
      )}
    </div>
  );
}
