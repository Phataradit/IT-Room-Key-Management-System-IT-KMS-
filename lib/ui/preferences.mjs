export const THEME_STORAGE_KEY = "it-kms-theme";
export const FONT_SCALE_STORAGE_KEY = "it-kms-font-scale";
export const REMEMBERED_USERNAME_STORAGE_KEY = "it-kms-remembered-username";

export const DEFAULT_THEME = "light";
export const FONT_SCALES = [0.9, 1, 1.15, 1.3];
export const DEFAULT_FONT_SCALE = 1;

const FONT_SCALE_LABELS = {
  "0.9": "เล็ก (90%)",
  "1": "ปกติ (100%)",
  "1.15": "ใหญ่ (115%)",
  "1.3": "ใหญ่มาก (130%)",
};

export function normalizeTheme(value) {
  return value === "dark" ? "dark" : DEFAULT_THEME;
}

export function normalizeFontScale(value) {
  if (value === null || value === undefined || value === "") {
    return DEFAULT_FONT_SCALE;
  }

  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return DEFAULT_FONT_SCALE;
  }

  let closest = DEFAULT_FONT_SCALE;
  let smallestDiff = Infinity;
  for (const candidate of FONT_SCALES) {
    const diff = Math.abs(parsed - candidate);
    if (diff < smallestDiff) {
      smallestDiff = diff;
      closest = candidate;
    }
  }
  return closest;
}

export function stepFontScale(current, direction) {
  const normalized = normalizeFontScale(current);
  const currentIndex = FONT_SCALES.indexOf(normalized);
  const delta = direction === "down" ? -1 : 1;
  const nextIndex = Math.max(0, Math.min(FONT_SCALES.length - 1, currentIndex + delta));
  return FONT_SCALES[nextIndex];
}

export function getFontScaleMeta(scale) {
  const normalized = normalizeFontScale(scale);
  const index = FONT_SCALES.indexOf(normalized);
  const percent = Math.round(normalized * 100);
  const key = String(normalized);

  return {
    scale: normalized,
    percent,
    shortLabel: `${percent}%`,
    label: FONT_SCALE_LABELS[key] ?? `${percent}%`,
    canDecrease: index > 0,
    canIncrease: index < FONT_SCALES.length - 1,
    isDefault: normalized === DEFAULT_FONT_SCALE,
  };
}

export function getAntdThemeTokens(themeMode, fontScale) {
  const normalizedTheme = normalizeTheme(themeMode);
  const scale = normalizeFontScale(fontScale);
  const isDark = normalizedTheme === "dark";

  return {
    fontFamily: "var(--font-family-base)",
    colorPrimary: isDark ? "#3b82f6" : "#2563eb",
    fontSize: Math.round(14 * scale),
    controlHeight: Math.max(36, Math.round(36 * scale)),
    borderRadius: 8,
    ...(isDark
      ? {
          colorBgBase: "#0b1320",
          colorBgContainer: "#131f33",
          colorBgElevated: "#1a2842",
          colorBgLayout: "#0b1320",
          colorBorder: "#2a3c59",
          colorBorderSecondary: "#203048",
          colorTextBase: "#eef3fb",
        }
      : {}),
  };
}

export function applyPreferencesToElement(root, preferences) {
  if (!root) return;
  const themeMode = normalizeTheme(preferences?.theme);
  const fontScale = normalizeFontScale(preferences?.fontScale);

  root.dataset.theme = themeMode;
  root.classList?.toggle("dark", themeMode === "dark");
  if (root.style) {
    root.style.colorScheme = themeMode;
    root.style.setProperty("--font-scale", String(fontScale));
  }
  root.dataset.fontScale = String(fontScale);
}

export function buildInitPreferencesScript() {
  return `(function(){try{var r=document.documentElement;var t=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)})==="dark"?"dark":"light";var raw=Number(localStorage.getItem(${JSON.stringify(FONT_SCALE_STORAGE_KEY)}));var allowed=${JSON.stringify(FONT_SCALES)};var s=${DEFAULT_FONT_SCALE};if(Number.isFinite(raw)&&raw>0){var best=Infinity;for(var i=0;i<allowed.length;i++){var d=Math.abs(raw-allowed[i]);if(d<best){best=d;s=allowed[i];}}}r.dataset.theme=t;r.classList.toggle("dark",t==="dark");r.style.colorScheme=t;r.dataset.fontScale=String(s);r.style.setProperty("--font-scale",String(s));}catch(e){}})();`;
}
