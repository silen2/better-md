import type { ComparePair, OpenTab } from "../types/workspace";

export function isPathInComparePair(
  pair: ComparePair | null,
  path: string | undefined,
): boolean {
  return Boolean(pair && path && (pair[0] === path || pair[1] === path));
}

export function canStartCompare(tabs: OpenTab[], targetPath: string): boolean {
  if (tabs.length < 2) return false;
  const target = tabs.find((tab) => tab.node.path === targetPath);
  return Boolean(
    target && target.node.extension === "md" && target.viewMode === "preview",
  );
}

export function resolveComparePair(
  tabs: OpenTab[],
  targetPath: string,
): ComparePair | null {
  if (tabs.length < 2) return null;
  const index = tabs.findIndex((tab) => tab.node.path === targetPath);
  if (index < 0) return null;
  if (index < tabs.length - 1) {
    return [tabs[index].node.path, tabs[index + 1].node.path];
  }
  return [tabs[index - 1].node.path, tabs[index].node.path];
}

export function getValidCompareTabs(
  tabs: OpenTab[],
  pair: ComparePair | null,
): [OpenTab, OpenTab] | null {
  if (!pair || pair[0] === pair[1]) return null;
  const left = tabs.find((tab) => tab.node.path === pair[0]);
  const right = tabs.find((tab) => tab.node.path === pair[1]);
  if (!left || !right) return null;
  return [left, right];
}
