import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {
  DEFAULT_FONT_SCALE,
  DEFAULT_THEME,
  FONT_SCALES,
  FONT_SCALE_STORAGE_KEY,
  THEME_STORAGE_KEY,
  applyPreferencesToElement,
  buildInitPreferencesScript,
  getAntdThemeTokens,
  getFontScaleMeta,
  normalizeFontScale,
  normalizeTheme,
  stepFontScale,
} from "../lib/ui/preferences.mjs";

test("normalizeTheme defaults to light and accepts dark", () => {
  assert.equal(DEFAULT_THEME, "light");
  assert.equal(normalizeTheme("dark"), "dark");
  assert.equal(normalizeTheme("light"), "light");
  assert.equal(normalizeTheme(null), "light");
  assert.equal(normalizeTheme(undefined), "light");
  assert.equal(normalizeTheme("sepia"), "light");
});

test("normalizeFontScale validates and snaps to allowed scale steps", () => {
  assert.deepEqual([...FONT_SCALES], [0.9, 1, 1.15, 1.3]);
  assert.equal(DEFAULT_FONT_SCALE, 1);
  assert.equal(normalizeFontScale(null), 1);
  assert.equal(normalizeFontScale(""), 1);
  assert.equal(normalizeFontScale("invalid"), 1);
  assert.equal(normalizeFontScale(0), 1);
  assert.equal(normalizeFontScale(-1), 1);
  assert.equal(normalizeFontScale(0.9), 0.9);
  assert.equal(normalizeFontScale("1.15"), 1.15);
  assert.equal(normalizeFontScale(1.3), 1.3);
  assert.equal(normalizeFontScale(0.8), 0.9);
  assert.equal(normalizeFontScale(1.2), 1.15);
  assert.equal(normalizeFontScale(1.5), 1.3);
});

test("stepFontScale steps cleanly between 90% and 130% with clamping", () => {
  assert.equal(stepFontScale(1, "down"), 0.9);
  assert.equal(stepFontScale(0.9, "down"), 0.9);
  assert.equal(stepFontScale(0.9, "up"), 1);
  assert.equal(stepFontScale(1, "up"), 1.15);
  assert.equal(stepFontScale(1.15, "up"), 1.3);
  assert.equal(stepFontScale(1.3, "up"), 1.3);
});

test("getFontScaleMeta reports Thai labels, percentages, and boundary flags", () => {
  const small = getFontScaleMeta(0.9);
  assert.equal(small.percent, 90);
  assert.equal(small.shortLabel, "90%");
  assert.equal(small.canDecrease, false);
  assert.equal(small.canIncrease, true);
  assert.equal(small.isDefault, false);

  const normal = getFontScaleMeta(1);
  assert.equal(normal.percent, 100);
  assert.equal(normal.isDefault, true);
  assert.equal(normal.canDecrease, true);
  assert.equal(normal.canIncrease, true);

  const largest = getFontScaleMeta(1.3);
  assert.equal(largest.percent, 130);
  assert.equal(largest.canDecrease, true);
  assert.equal(largest.canIncrease, false);
  assert.equal(largest.isDefault, false);
});

test("getAntdThemeTokens scales font sizes and includes dark mode palette when dark", () => {
  const lightNormal = getAntdThemeTokens("light", 1);
  assert.equal(lightNormal.fontSize, 14);
  assert.equal(lightNormal.controlHeight, 36);
  assert.equal(lightNormal.colorBgBase, undefined);

  const darkLarge = getAntdThemeTokens("dark", 1.3);
  assert.equal(darkLarge.fontSize, 18);
  assert.equal(darkLarge.controlHeight, 47);
  assert.equal(darkLarge.colorBgBase, "#0b1320");
  assert.equal(darkLarge.colorBgContainer, "#131f33");
  assert.equal(darkLarge.colorTextBase, "#eef3fb");
});

test("applyPreferencesToElement updates dataset, dark class, colorScheme, and --font-scale", () => {
  const classes = new Set();
  const properties = new Map();
  const root = {
    dataset: {},
    classList: {
      toggle(name, force) {
        if (force) classes.add(name);
        else classes.delete(name);
      },
    },
    style: {
      colorScheme: "",
      setProperty(key, val) {
        properties.set(key, val);
      },
    },
  };

  applyPreferencesToElement(root, { theme: "dark", fontScale: 1.3 });
  assert.equal(root.dataset.theme, "dark");
  assert.equal(root.dataset.fontScale, "1.3");
  assert.equal(classes.has("dark"), true);
  assert.equal(root.style.colorScheme, "dark");
  assert.equal(properties.get("--font-scale"), "1.3");

  applyPreferencesToElement(root, { theme: "light", fontScale: 1 });
  assert.equal(root.dataset.theme, "light");
  assert.equal(classes.has("dark"), false);
  assert.equal(root.style.colorScheme, "light");
  assert.equal(properties.get("--font-scale"), "1");
});

test("buildInitPreferencesScript executes cleanly and initializes documentElement from localStorage", () => {
  const classes = new Set();
  const properties = new Map();
  const storage = new Map([
    [THEME_STORAGE_KEY, "dark"],
    [FONT_SCALE_STORAGE_KEY, "1.15"],
  ]);

  const root = {
    dataset: {},
    classList: {
      toggle(name, force) {
        if (force) classes.add(name);
        else classes.delete(name);
      },
    },
    style: {
      colorScheme: "",
      setProperty(key, val) {
        properties.set(key, val);
      },
    },
  };

  vm.runInNewContext(buildInitPreferencesScript(), {
    document: { documentElement: root },
    localStorage: {
      getItem(key) {
        return storage.get(key) ?? null;
      },
    },
  });

  assert.equal(root.dataset.theme, "dark");
  assert.equal(root.dataset.fontScale, "1.15");
  assert.equal(classes.has("dark"), true);
  assert.equal(root.style.colorScheme, "dark");
  assert.equal(properties.get("--font-scale"), "1.15");
});
