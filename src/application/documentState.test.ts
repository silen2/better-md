import { describe, expect, it } from "vitest";
import { isDocumentDirty } from "./documentState";

describe("isDocumentDirty", () => {
  it("only marks an opened document dirty when its content diverges from the saved baseline", () => {
    expect(isDocumentDirty(undefined, "draft", "")).toBe(false);
    expect(isDocumentDirty("D:/note.md", "same", "same")).toBe(false);
    expect(isDocumentDirty("D:/note.md", "changed", "saved")).toBe(true);
  });
});
