"use client";

import { MoonOutlined, ReloadOutlined, SunOutlined } from "@ant-design/icons";
import { useUiPreferences } from "@/components/providers/ui-preferences-provider";

type AccessibilityControlsProps = {
  variant: "topbar" | "drawer" | "login";
};

export function AccessibilityControls({ variant }: AccessibilityControlsProps) {
  const {
    isDark,
    toggleTheme,
    fontScaleMeta,
    increaseFontScale,
    decreaseFontScale,
    resetFontScale,
  } = useUiPreferences();

  const themeActionLabel = isDark ? "โหมดสว่าง" : "โหมดมืด";
  const themeAriaLabel = isDark ? "สลับเป็นโหมดสว่าง" : "สลับเป็นโหมดมืด";
  const themeStatusText = isDark ? "เปิดโหมดมืดอยู่" : "เปิดโหมดสว่างอยู่";

  if (variant === "drawer") {
    return (
      <section className="a11y-drawer-panel" aria-label="การแสดงผลและขนาดตัวอักษร">
        <div className="a11y-drawer-header">
          <span>การแสดงผล</span>
          <small>{themeStatusText}</small>
        </div>
        <button
          type="button"
          className="a11y-drawer-theme-btn"
          aria-pressed={isDark}
          aria-label={themeAriaLabel}
          onClick={toggleTheme}
        >
          <span className="a11y-btn-icon" aria-hidden="true">
            {isDark ? <SunOutlined /> : <MoonOutlined />}
          </span>
          <span className="a11y-drawer-theme-text">
            <strong>{isDark ? "สลับเป็นโหมดสว่าง" : "เปิดใช้งานโหมดมืด"}</strong>
            <small>{isDark ? "พื้นหลังสว่างสำหรับเวลากลางวัน" : "ลดแสงจ้า ถนอมสายตา"}</small>
          </span>
          <span className={`a11y-mode-pill ${isDark ? "is-dark" : ""}`}>
            {isDark ? "มืด" : "สว่าง"}
          </span>
        </button>

        <div className="a11y-drawer-header a11y-drawer-font-header">
          <span>ขนาดตัวอักษร</span>
          <small>{fontScaleMeta.label}</small>
        </div>
        <div className="a11y-drawer-font-grid" role="group" aria-label="ปรับขนาดตัวอักษร">
          <button
            type="button"
            className="a11y-font-btn"
            onClick={decreaseFontScale}
            disabled={!fontScaleMeta.canDecrease}
            aria-label="ลดขนาดตัวอักษร"
          >
            ก-
          </button>
          <button
            type="button"
            className="a11y-font-btn a11y-font-reset"
            onClick={resetFontScale}
            disabled={fontScaleMeta.isDefault}
            aria-label="รีเซ็ตขนาดตัวอักษรเป็นปกติ 100%"
          >
            <ReloadOutlined aria-hidden="true" />
            <span>รีเซ็ต</span>
          </button>
          <button
            type="button"
            className="a11y-font-btn"
            onClick={increaseFontScale}
            disabled={!fontScaleMeta.canIncrease}
            aria-label="ขยายขนาดตัวอักษร"
          >
            ก+
          </button>
        </div>
      </section>
    );
  }

  return (
    <div
      className={`a11y-controls a11y-controls-${variant}`}
      role="group"
      aria-label="การแสดงผลและขนาดตัวอักษร"
    >
      <div className="a11y-font-stepper" role="group" aria-label="ปรับขนาดตัวอักษร">
        <button
          type="button"
          className="a11y-stepper-btn"
          onClick={decreaseFontScale}
          disabled={!fontScaleMeta.canDecrease}
          aria-label="ลดขนาดตัวอักษร"
          title="ลดขนาดตัวอักษร"
        >
          ก-
        </button>
        <button
          type="button"
          className={`a11y-stepper-btn a11y-stepper-reset ${fontScaleMeta.isDefault ? "" : "is-modified"}`}
          onClick={resetFontScale}
          disabled={fontScaleMeta.isDefault}
          aria-label={`ขนาดตัวอักษรปัจจุบัน ${fontScaleMeta.label} คลิกเพื่อรีเซ็ตเป็น 100%`}
          title={fontScaleMeta.isDefault ? `ขนาดปกติ (${fontScaleMeta.shortLabel})` : `คลิกเพื่อรีเซ็ตเป็น 100% (ปัจจุบัน ${fontScaleMeta.label})`}
        >
          {fontScaleMeta.shortLabel}
        </button>
        <button
          type="button"
          className="a11y-stepper-btn"
          onClick={increaseFontScale}
          disabled={!fontScaleMeta.canIncrease}
          aria-label="ขยายขนาดตัวอักษร"
          title="ขยายขนาดตัวอักษร"
        >
          ก+
        </button>
      </div>

      <button
        type="button"
        className={`a11y-theme-btn ${isDark ? "is-dark" : ""}`}
        aria-pressed={isDark}
        aria-label={themeAriaLabel}
        title={themeAriaLabel}
        onClick={toggleTheme}
      >
        <span className="a11y-btn-icon" aria-hidden="true">
          {isDark ? <SunOutlined /> : <MoonOutlined />}
        </span>
        <span className="a11y-theme-label">{themeActionLabel}</span>
      </button>
    </div>
  );
}
