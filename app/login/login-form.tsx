"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { EyeInvisibleOutlined, EyeOutlined, WarningOutlined } from "@ant-design/icons";
import { getSession, signIn } from "next-auth/react";
import { AccessibilityControls } from "@/components/layout/accessibility-controls";
import { REMEMBERED_USERNAME_STORAGE_KEY } from "@/lib/ui/preferences.mjs";

type LogoutStatus = "success" | "error" | "verify-error" | null;

type LoginErrorMapping = {
  message: string;
  focusTarget: "username" | "password" | "none";
};

function mapLoginError(errorCode?: string | null, status?: number): LoginErrorMapping {
  if (status === 429) {
    return {
      message: "มีการพยายามเข้าสู่ระบบมากเกินไป กรุณารอสักครู่แล้วลองใหม่อีกครั้ง",
      focusTarget: "password",
    };
  }

  switch (errorCode) {
    case "DatabaseError":
      return {
        message: "ระบบไม่สามารถเชื่อมต่อฐานข้อมูลได้ กรุณาลองใหม่อีกครั้ง",
        focusTarget: "none",
      };
    case "AccountNotFound":
      return {
        message: "ไม่พบบัญชีผู้ใช้นี้ในระบบ กรุณาตรวจสอบชื่อผู้ใช้หรืออีเมล",
        focusTarget: "username",
      };
    case "InvalidPassword":
      return {
        message: "รหัสผ่านไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง",
        focusTarget: "password",
      };
    case "AccountSuspended":
      return {
        message: "บัญชีนี้ถูกระงับการใช้งาน กรุณาติดต่อเจ้าหน้าที่ห้อง IT",
        focusTarget: "none",
      };
    case "AccountInactive":
      return {
        message: "บัญชีนี้ยังไม่ได้เปิดใช้งานหรือถูกปิดใช้งาน กรุณาติดต่อเจ้าหน้าที่ห้อง IT",
        focusTarget: "none",
      };
    default:
      return {
        message: "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง",
        focusTarget: "password",
      };
  }
}

export function LoginForm({
  logoutStatus,
  resetSuccess = false,
  callbackUrl = null,
}: {
  logoutStatus: LogoutStatus;
  resetSuccess?: boolean;
  callbackUrl?: string | null;
}) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [rememberUsername, setRememberUsername] = useState(true);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const usernameInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let savedUsername = "";
    try {
      savedUsername = window.localStorage.getItem(REMEMBERED_USERNAME_STORAGE_KEY)?.trim() ?? "";
    } catch {
      // Ignore storage access errors in restricted browsing contexts.
    }
    if (!savedUsername) return;

    const frameId = window.requestAnimationFrame(() => {
      setUsername(savedUsername);
      passwordInputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frameId);
  }, []);

  function updateCapsLockState(event: KeyboardEvent<HTMLInputElement> | React.FocusEvent<HTMLInputElement>) {
    if ("getModifierState" in event && typeof event.getModifierState === "function") {
      setCapsLockOn(event.getModifierState("CapsLock"));
    }
  }

  function handleRememberChange(checked: boolean) {
    setRememberUsername(checked);
    if (!checked) {
      try {
        window.localStorage.removeItem(REMEMBERED_USERNAME_STORAGE_KEY);
      } catch {
        // Ignore storage access errors.
      }
    }
  }

  function focusField(target: LoginErrorMapping["focusTarget"]) {
    if (target === "none") return;
    window.requestAnimationFrame(() => {
      if (target === "username") {
        usernameInputRef.current?.focus();
        usernameInputRef.current?.select();
      } else {
        passwordInputRef.current?.focus();
      }
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    const trimmedUsername = username.trim();
    setError("");
    setLoading(true);

    try {
      const result = await signIn("credentials", {
        username: trimmedUsername,
        password,
        redirect: false,
      });

      if (!result || result.error || result.status === 429) {
        const mapped = mapLoginError(result?.error, result?.status);
        setPassword("");
        setCapsLockOn(false);
        setLoading(false);
        setError(mapped.message);
        focusField(mapped.focusTarget);
        return;
      }

      try {
        if (rememberUsername && trimmedUsername) {
          window.localStorage.setItem(REMEMBERED_USERNAME_STORAGE_KEY, trimmedUsername);
        } else {
          window.localStorage.removeItem(REMEMBERED_USERNAME_STORAGE_KEY);
        }
      } catch {
        // Ignore storage access errors.
      }

      const session = await getSession();
      const safeTarget = callbackUrl && callbackUrl.startsWith("/") && !callbackUrl.startsWith("//")
        ? callbackUrl
        : null;
      const targetUrl = session?.user?.mustChangePassword
        ? "/account/change-password"
        : safeTarget ?? (session?.user?.role === "ADMIN" ? "/admin/dashboard" : "/dashboard");
      window.location.href = targetUrl;
    } catch (err) {
      console.error("Login unexpected error:", err);
      setPassword("");
      setCapsLockOn(false);
      setError("เกิดข้อผิดพลาดในการเข้าสู่ระบบ กรุณาลองใหม่อีกครั้ง");
      setLoading(false);
      focusField("password");
    }
  }

  return (
    <main className="login-page">
      <section className="login-brand">
        <div className="brand-showcase">
          <span className="eyebrow">Thonburi Commercial College</span>
          <div className="brand-logo-wrap">
            <Image
              src="/images/it-kms-logo-full.png"
              alt="IT-KMS — IT Room Key Management System, Digital Business Technology"
              width={635}
              height={553}
              priority
              className="brand-logo-img"
            />
          </div>
          <div className="brand-copy">
            <h1 className="sr-only">IT-KMS</h1>
            <p>ระบบบริหารจัดการกุญแจห้องปฏิบัติการ</p>
          </div>
        </div>
        <div className="brand-foot">จัดการห้องและกุญแจได้ในที่เดียว</div>
      </section>
      <section className="login-panel">
        <div className="login-toolbar">
          <AccessibilityControls variant="login" />
        </div>
        <div className="login-card">
          <div className="mobile-brand">
            <Image
              src="/images/it-kms-logo-icon.png"
              alt=""
              width={32}
              height={32}
              priority
              className="mobile-brand-logo"
            />
            <span className="mobile-brand-text">
              IT-KMS <span>•</span> วิทยาลัยพณิชยการธนบุรี
            </span>
          </div>
          <div className="login-heading">
            <span className="eyebrow">ยินดีต้อนรับ</span>
            <h2>เข้าสู่ระบบ</h2>
            <p>กรอกบัญชีผู้ใช้เพื่อดำเนินการต่อ</p>
          </div>
          {resetSuccess && (
            <p className="login-success" role="status">
              ตั้งรหัสผ่านใหม่เรียบร้อยแล้ว กรุณาเข้าสู่ระบบด้วยรหัสผ่านใหม่
            </p>
          )}
          {logoutStatus === "success" && (
            <p className="login-success" role="status">ออกจากระบบเรียบร้อยแล้ว</p>
          )}
          {logoutStatus === "error" && (
            <p className="login-error" role="alert">
              ยกเลิก Session แล้ว แต่ล้างข้อมูลเข้าสู่ระบบในเบราว์เซอร์ไม่สำเร็จ กรุณาลองเข้าสู่ระบบใหม่
            </p>
          )}
          {logoutStatus === "verify-error" && (
            <p className="login-error" role="alert">
              ไม่สามารถตรวจสอบ Session ที่กู้คืนได้ กรุณาเข้าสู่ระบบอีกครั้ง
            </p>
          )}
          <form className="login-form" onSubmit={handleSubmit}>
            <fieldset className="login-fieldset" disabled={loading}>
              <label htmlFor="username">ชื่อผู้ใช้หรืออีเมล</label>
              <input
                ref={usernameInputRef}
                id="username"
                name="username"
                type="text"
                autoComplete="username"
                placeholder="กรอกชื่อผู้ใช้หรืออีเมล"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                required
              />
              <label htmlFor="password">รหัสผ่าน</label>
              <div className="password-input-wrap">
                <input
                  ref={passwordInputRef}
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="กรอกรหัสผ่าน"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  onKeyDown={updateCapsLockState}
                  onKeyUp={updateCapsLockState}
                  onFocus={updateCapsLockState}
                  onBlur={() => setCapsLockOn(false)}
                  required
                />
                <button
                  type="button"
                  className="password-toggle-btn"
                  aria-pressed={showPassword}
                  aria-label={showPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
                  onClick={() => setShowPassword((prev) => !prev)}
                >
                  {showPassword ? <EyeInvisibleOutlined /> : <EyeOutlined />}
                </button>
              </div>
              <div className="caps-lock-slot" role="status" aria-live="polite">
                {capsLockOn && (
                  <p className="caps-lock-warning">
                    <WarningOutlined aria-hidden="true" />
                    <span>เปิด Caps Lock อยู่</span>
                  </p>
                )}
              </div>
              <div className="login-options-row">
                <label className="login-remember" htmlFor="remember-username">
                  <input
                    id="remember-username"
                    type="checkbox"
                    checked={rememberUsername}
                    onChange={(event) => handleRememberChange(event.target.checked)}
                  />
                  <span>จดจำชื่อผู้ใช้</span>
                </label>
                <Link href="/forgot-password" className="login-forgot-link">
                  ลืมรหัสผ่าน?
                </Link>
              </div>
              {error && <p className="login-error" role="alert">{error}</p>}
              <button
                type="submit"
                className="primary-button login-submit"
                aria-busy={loading}
              >
                {loading ? "กำลังเข้าสู่ระบบ..." : "เข้าสู่ระบบ"}
                <span aria-hidden="true">→</span>
              </button>
            </fieldset>
          </form>
          <div className="login-note">
            <span className="secure-icon" aria-hidden="true">✓</span>
            ระบบสำหรับนักเรียน/นักศึกษาและบุคลากร วิทยาลัยพณิชยการธนบุรี
          </div>
        </div>
        <footer className="login-footer">IT Room Key Management System <span>·</span> © 2026</footer>
      </section>
    </main>
  );
}
