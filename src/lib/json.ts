import type { JsonTransform } from "../types/workspace";

export function transformJson(content: string, action: JsonTransform): string {
  if (action === "validate") {
    JSON.parse(content);
    return content;
  }
  if (action === "format") return JSON.stringify(JSON.parse(content), null, 2);
  if (action === "minify") return JSON.stringify(JSON.parse(content));
  if (action === "escape") return JSON.stringify(content).slice(1, -1);
  return JSON.parse(`"${content}"`) as string;
}

export function prettyJsonOrRaw(content: string): string {
  try {
    return JSON.stringify(JSON.parse(content), null, 2);
  } catch {
    return content;
  }
}

export function isValidJson(content: string): boolean {
  if (!content.trim()) return true;
  try {
    JSON.parse(content);
    return true;
  } catch {
    return false;
  }
}
