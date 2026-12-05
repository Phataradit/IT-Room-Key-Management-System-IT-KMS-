export type ThemeMode = "light" | "dark";
export type FontScale = 0.9 | 1 | 1.15 | 1.3;

export type FontScaleMeta = {
  scale: FontScale;
  percent: number;
  shortLabel: string;
  label: string;
  canDecrease: boolean;
  canIncrease: boolean;
  isDefault: boolean;
};

export const THEME_STORAGE_KEY: string;
export const FONT_SCALE_STORAGE_KEY: string;
export const REMEMBERED_USERNAME_STORAGE_KEY: string;
export const DEFAULT_THEME: ThemeMode;
export const FONT_SCALES: readonly FontScale[];
export const DEFAULT_FONT_SCALE: FontScale;

export function normalizeTheme(value: unknown): ThemeMode;
export function normalizeFontScale(value: unknown): FontScale;
export function stepFontScale(current: unknown, direction: "up" | "down"): FontScale;
export function getFontScaleMeta(scale: unknown): FontScaleMeta;
export function getAntdThemeTokens(
  themeMode: unknown,
  fontScale: unknown,
): Record<string, string | number>;
export function applyPreferencesToElement(
  root: HTMLElement | null | undefined,
  preferences: { theme?: unknown; fontScale?: unknown },
): void;
export function buildInitPreferencesScript(): string;
