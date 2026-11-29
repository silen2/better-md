import type { SearchMatch } from "../types/workspace";

export function findInText(content: string, query: string, path = ""): SearchMatch[] {
  const normalized = query.trim().toLocaleLowerCase();
  if (!normalized) return [];
  return content.split(/\r?\n/).flatMap((text, index) =>
    text.toLocaleLowerCase().includes(normalized)
      ? [{ path, line: index + 1, text }]
      : [],
  );
}

export function lineRange(text: string, line: number): { start: number; end: number } {
  let start = 0;
  for (let index = 1; index < line; index += 1) {
    const nextBreak = text.indexOf("\n", start);
    if (nextBreak < 0) return { start: text.length, end: text.length };
    start = nextBreak + 1;
  }
  const nextBreak = text.indexOf("\n", start);
  return { start, end: nextBreak < 0 ? text.length : nextBreak };
}

export interface HighlightSegment {
  text: string;
  match: boolean;
}

export function splitHighlightSegments(text: string, query: string): HighlightSegment[] {
  const needle = query.trim();
  if (!needle) return [{ text, match: false }];
  const lowerText = text.toLocaleLowerCase();
  const lowerNeedle = needle.toLocaleLowerCase();
  const segments: HighlightSegment[] = [];
  let cursor = 0;

  while (cursor < text.length) {
    const idx = lowerText.indexOf(lowerNeedle, cursor);
    if (idx < 0) {
      segments.push({ text: text.slice(cursor), match: false });
      break;
    }
    if (idx > cursor) {
      segments.push({ text: text.slice(cursor, idx), match: false });
    }
    segments.push({ text: text.slice(idx, idx + needle.length), match: true });
    cursor = idx + needle.length;
  }

  return segments.length ? segments : [{ text, match: false }];
}
