import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { WorkspaceEntryDialog } from "./WorkspaceEntryDialog";

describe("WorkspaceEntryDialog", () => {
  it("submits a selected entry type", () => {
    const onConfirm = vi.fn();
    render(<WorkspaceEntryDialog mode="create" onConfirm={onConfirm} onCancel={vi.fn()} t={(key) => key} />);
    fireEvent.change(screen.getByPlaceholderText("输入名称"), { target: { value: "notes" } });
    fireEvent.change(screen.getByLabelText("类型"), { target: { value: "folder" } });
    fireEvent.click(screen.getByRole("button", { name: "新建" }));
    expect(onConfirm).toHaveBeenCalledWith("notes", "folder");
  });
});
