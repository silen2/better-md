import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { UnsavedChangesDialog } from "./UnsavedChangesDialog";

describe("UnsavedChangesDialog", () => {
  it("offers save, discard, and cancel before switching files", () => {
    const onSave = vi.fn();
    const onDiscard = vi.fn();
    const onCancel = vi.fn();
    render(<UnsavedChangesDialog closing={false} saving={false} onSave={onSave} onDiscard={onDiscard} onCancel={onCancel} t={(key) => key} />);
    fireEvent.click(screen.getByRole("button", { name: "保存并继续" }));
    fireEvent.click(screen.getByRole("button", { name: "不保存" }));
    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    expect(onSave).toHaveBeenCalledOnce();
    expect(onDiscard).toHaveBeenCalledOnce();
    expect(onCancel).toHaveBeenCalledOnce();
  });
});
