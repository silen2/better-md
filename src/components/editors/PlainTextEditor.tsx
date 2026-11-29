import type { RefObject } from "react";
import type { Translator } from "../../lib/i18n";

export interface PlainTextEditorProps {
  value: string;
  onChange: (value: string) => void;
  textareaRef: RefObject<HTMLTextAreaElement>;
  t: Translator;
}

export function PlainTextEditor({
  value,
  onChange,
  textareaRef,
  t,
}: PlainTextEditorProps) {
  return (
    <div className="document-stage plain-text-stage">
      <div className="source-pane">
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
    </div>
  );
}
