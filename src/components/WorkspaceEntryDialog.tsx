import { useState } from "react";
import type { FileKind } from "../domain/types";
import type { Translator } from "../i18n";

export type EntryKind = FileKind | "folder";
type WorkspaceEntryDialogProps = {
  mode: "create" | "rename";
  initialName?: string;
  initialKind?: EntryKind;
  onConfirm: (name: string, kind: EntryKind) => void;
  onCancel: () => void;
  t: Translator;
};

const kinds: EntryKind[] = ["md", "json", "text", "csv", "folder"];
const labels: Record<EntryKind, string> = {
  md: "Markdown (.md)", json: "JSON (.json)", text: "文本 (.txt)", csv: "CSV (.csv)", folder: "文件夹",
};

export function WorkspaceEntryDialog({ mode, initialName = "", initialKind = "md", onConfirm, onCancel, t }: WorkspaceEntryDialogProps) {
  const [name, setName] = useState(initialName);
  const [kind, setKind] = useState<EntryKind>(initialKind);
  const isCreate = mode === "create";
  return <div className="modal" role="presentation">
    <form className="dialog entry-dialog" role="dialog" aria-modal="true" onSubmit={(event) => { event.preventDefault(); onConfirm(name.trim(), kind); }}>
      <h2>{t(isCreate ? "新建项目项" : "重命名")}</h2>
      <label>{t("名称")}<input autoFocus value={name} onChange={(event) => setName(event.target.value)} placeholder={t("输入名称")} /></label>
      {isCreate && <label>{t("类型")}<select value={kind} onChange={(event) => setKind(event.target.value as EntryKind)}>{kinds.map((value) => <option key={value} value={value}>{t(labels[value])}</option>)}</select></label>}
      <div className="dialog-actions"><button className="primary" type="submit" disabled={!name.trim()}>{t(isCreate ? "新建" : "重命名")}</button><button type="button" onClick={onCancel}>{t("取消")}</button></div>
    </form>
  </div>;
}
