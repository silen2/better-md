import type {
  AppearanceSettings,
  Locale,
  ResolvedTheme,
  ShortcutSettings,
  TextTypeSettings,
  ThemePreference,
} from "../types/workspace";

// Preserve the legacy "better-md.*" prefix so existing users keep their settings after the Folio rebrand.
export const preferenceKeys = {
  shortcuts: "better-md.shortcuts",
  recentFolders: "better-md.recent-folders",
  appearance: "better-md.appearance",
  textTypes: "better-md.text-type-settings",
  locale: "better-md.locale",
  sidebarWidth: "better-md.sidebar-width",
  updateProxy: "better-md.update-proxy",
} as const;

export const defaultShortcuts: ShortcutSettings = {
  find: "Ctrl+F",
  projectFind: "Ctrl+Shift+F",
};

export const defaultAppearance: AppearanceSettings = {
  fontFamily: "JetBrains Mono",
  fontSize: 14,
  lineHeight: 1.7,
  theme: "system",
};

export const defaultTextTypeSettings: TextTypeSettings = {
  markdownView: "split",
  markdownSyncScroll: true,
  autoSave: false,
  autoSaveDelayMs: 1200,
};

export const DEFAULT_SIDEBAR_WIDTH = 264;
export const MIN_SIDEBAR_WIDTH = 200;
export const MAX_SIDEBAR_WIDTH = 440;

export function normalizeTheme(value: unknown): ThemePreference {
  if (value === "light" || value === "paper" || value === "dark" || value === "system") {
    return value;
  }
  if (value === "ide-dark" || value === "dim-dark") {
    return "dark";
  }
  return "system";
}

export function resolveTheme(
  preference: ThemePreference,
  systemPrefersDark: boolean,
): ResolvedTheme {
  if (preference === "system") {
    return systemPrefersDark ? "dark" : "light";
  }
  return preference;
}

export function clampAppearance(
  appearance: AppearanceSettings,
  field: "fontSize" | "lineHeight",
  value: number,
): AppearanceSettings {
  const fallback =
    field === "fontSize" ? defaultAppearance.fontSize : defaultAppearance.lineHeight;
  const safe = Number.isFinite(value) ? value : fallback;
  return {
    ...appearance,
    [field]:
      field === "fontSize"
        ? Math.max(11, Math.min(24, Math.round(safe)))
        : Math.max(1.2, Math.min(2.4, Number(safe.toFixed(2)))),
  };
}

export function clampSidebarWidth(width: number): number {
  if (!Number.isFinite(width)) return DEFAULT_SIDEBAR_WIDTH;
  return Math.max(MIN_SIDEBAR_WIDTH, Math.min(MAX_SIDEBAR_WIDTH, Math.round(width)));
}

export function readStoredRecord<T extends object>(serialized: string | null, defaults: T): T {
  if (!serialized) return { ...defaults };
  try {
    const parsed: unknown = JSON.parse(serialized);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? { ...defaults, ...(parsed as Partial<T>) }
      : { ...defaults };
  } catch {
    return { ...defaults };
  }
}

export function readStoredList(serialized: string | null): string[] {
  try {
    const parsed: unknown = JSON.parse(serialized ?? "[]");
    return Array.isArray(parsed) && parsed.every((item) => typeof item === "string")
      ? parsed
      : [];
  } catch {
    return [];
  }
}

export function normalizeLocale(value: string | null): Locale {
  return value === "en-US" ? "en-US" : "zh-CN";
}

export function loadStoredAppearance(): AppearanceSettings {
  const raw = readStoredRecord(
    window.localStorage.getItem(preferenceKeys.appearance),
    defaultAppearance,
  );
  return {
    fontFamily: typeof raw.fontFamily === "string" && raw.fontFamily ? raw.fontFamily : defaultAppearance.fontFamily,
    fontSize: clampAppearance(defaultAppearance, "fontSize", Number(raw.fontSize)).fontSize,
    lineHeight: clampAppearance(defaultAppearance, "lineHeight", Number(raw.lineHeight)).lineHeight,
    theme: normalizeTheme(raw.theme),
  };
}

export function loadStoredRecord<T extends object>(key: string, defaults: T): T {
  return readStoredRecord(window.localStorage.getItem(key), defaults);
}

export function loadStoredList(key: string): string[] {
  return readStoredList(window.localStorage.getItem(key));
}

export function loadStoredLocale(): Locale {
  return normalizeLocale(window.localStorage.getItem(preferenceKeys.locale));
}

export function loadStoredSidebarWidth(): number {
  const raw = window.localStorage.getItem(preferenceKeys.sidebarWidth);
  return raw ? clampSidebarWidth(Number(raw)) : DEFAULT_SIDEBAR_WIDTH;
}

export function savePreference(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(
      key,
      typeof value === "string" ? value : JSON.stringify(value),
    );
  } catch {
    // Ignore quota or storage restriction errors.
  }
}
