"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { ConfigProvider, theme as antdTheme } from "antd";
import {
  DEFAULT_FONT_SCALE,
  DEFAULT_THEME,
  FONT_SCALE_STORAGE_KEY,
  THEME_STORAGE_KEY,
  applyPreferencesToElement,
  getAntdThemeTokens,
  getFontScaleMeta,
  normalizeFontScale,
  normalizeTheme,
  stepFontScale,
  type FontScale,
  type FontScaleMeta,
  type ThemeMode,
} from "@/lib/ui/preferences.mjs";

type PreferencesSnapshot = {
  theme: ThemeMode;
  fontScale: FontScale;
};

type UiPreferencesContextValue = {
  theme: ThemeMode;
  isDark: boolean;
  fontScale: FontScale;
  fontScaleMeta: FontScaleMeta;
  setTheme: (nextTheme: ThemeMode) => void;
  toggleTheme: () => void;
  setFontScale: (nextScale: FontScale) => void;
  increaseFontScale: () => void;
  decreaseFontScale: () => void;
  resetFontScale: () => void;
};

const SERVER_SNAPSHOT: PreferencesSnapshot = {
  theme: DEFAULT_THEME,
  fontScale: DEFAULT_FONT_SCALE,
};

let cachedSnapshot: PreferencesSnapshot = SERVER_SNAPSHOT;
const listeners = new Set<() => void>();

function readStoredPreferences(): PreferencesSnapshot {
  if (typeof window === "undefined") {
    return SERVER_SNAPSHOT;
  }

  let storedTheme: string | null = null;
  let storedScale: string | null = null;
  try {
    storedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
    storedScale = window.localStorage.getItem(FONT_SCALE_STORAGE_KEY);
  } catch {
    storedTheme = document.documentElement.dataset.theme ?? null;
    storedScale = document.documentElement.dataset.fontScale ?? null;
  }

  const nextTheme = normalizeTheme(storedTheme ?? document.documentElement.dataset.theme);
  const nextScale = normalizeFontScale(storedScale ?? document.documentElement.dataset.fontScale);

  if (cachedSnapshot.theme === nextTheme && cachedSnapshot.fontScale === nextScale) {
    return cachedSnapshot;
  }

  cachedSnapshot = { theme: nextTheme, fontScale: nextScale };
  return cachedSnapshot;
}

function emitPreferencesChange() {
  for (const listener of listeners) {
    listener();
  }
}

function updateStoredPreferences(partial: Partial<PreferencesSnapshot>) {
  const current = readStoredPreferences();
  const next: PreferencesSnapshot = {
    theme: partial.theme ? normalizeTheme(partial.theme) : current.theme,
    fontScale: partial.fontScale !== undefined ? normalizeFontScale(partial.fontScale) : current.fontScale,
  };

  cachedSnapshot = next;

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next.theme);
      window.localStorage.setItem(FONT_SCALE_STORAGE_KEY, String(next.fontScale));
    } catch {
      // Ignore storage failures in restricted browsing contexts.
    }
    applyPreferencesToElement(document.documentElement, next);
  }

  emitPreferencesChange();
}

function subscribeToPreferences(listener: () => void) {
  listeners.add(listener);

  if (typeof window === "undefined") {
    return () => {
      listeners.delete(listener);
    };
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key !== null && event.key !== THEME_STORAGE_KEY && event.key !== FONT_SCALE_STORAGE_KEY) {
      return;
    }
    const next = readStoredPreferences();
    applyPreferencesToElement(document.documentElement, next);
    emitPreferencesChange();
  };

  window.addEventListener("storage", handleStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", handleStorage);
  };
}

function getServerPreferencesSnapshot() {
  return SERVER_SNAPSHOT;
}

const UiPreferencesContext = createContext<UiPreferencesContextValue | null>(null);

export function UiPreferencesProvider({ children }: { children: ReactNode }) {
  const snapshot = useSyncExternalStore(
    subscribeToPreferences,
    readStoredPreferences,
    getServerPreferencesSnapshot,
  );

  useEffect(() => {
    applyPreferencesToElement(document.documentElement, snapshot);
  }, [snapshot]);

  const setTheme = useCallback((nextTheme: ThemeMode) => {
    updateStoredPreferences({ theme: nextTheme });
  }, []);

  const toggleTheme = useCallback(() => {
    const current = readStoredPreferences();
    updateStoredPreferences({ theme: current.theme === "dark" ? "light" : "dark" });
  }, []);

  const setFontScale = useCallback((nextScale: FontScale) => {
    updateStoredPreferences({ fontScale: nextScale });
  }, []);

  const increaseFontScale = useCallback(() => {
    const current = readStoredPreferences();
    updateStoredPreferences({ fontScale: stepFontScale(current.fontScale, "up") });
  }, []);

  const decreaseFontScale = useCallback(() => {
    const current = readStoredPreferences();
    updateStoredPreferences({ fontScale: stepFontScale(current.fontScale, "down") });
  }, []);

  const resetFontScale = useCallback(() => {
    updateStoredPreferences({ fontScale: DEFAULT_FONT_SCALE });
  }, []);

  const fontScaleMeta = useMemo(() => getFontScaleMeta(snapshot.fontScale), [snapshot.fontScale]);

  const contextValue = useMemo<UiPreferencesContextValue>(() => ({
    theme: snapshot.theme,
    isDark: snapshot.theme === "dark",
    fontScale: snapshot.fontScale,
    fontScaleMeta,
    setTheme,
    toggleTheme,
    setFontScale,
    increaseFontScale,
    decreaseFontScale,
    resetFontScale,
  }), [
    snapshot.theme,
    snapshot.fontScale,
    fontScaleMeta,
    setTheme,
    toggleTheme,
    setFontScale,
    increaseFontScale,
    decreaseFontScale,
    resetFontScale,
  ]);

  const antdConfig = useMemo(() => ({
    algorithm: snapshot.theme === "dark" ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
    token: getAntdThemeTokens(snapshot.theme, snapshot.fontScale),
  }), [snapshot.theme, snapshot.fontScale]);

  return (
    <UiPreferencesContext.Provider value={contextValue}>
      <ConfigProvider theme={antdConfig}>
        {children}
      </ConfigProvider>
    </UiPreferencesContext.Provider>
  );
}

export function useUiPreferences() {
  const context = useContext(UiPreferencesContext);
  if (!context) {
    throw new Error("useUiPreferences must be used within UiPreferencesProvider");
  }
  return context;
}
