export function isDocumentDirty(
  currentPath: string | undefined,
  content: string,
  savedContent: string,
) {
  return Boolean(currentPath && content !== savedContent);
}
