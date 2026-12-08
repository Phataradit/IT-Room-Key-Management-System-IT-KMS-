"use client";

import Link from "next/link";
import Image from "next/image";
import { useState, type FormEvent } from "react";
import { AccessibilityControls } from "@/components/layout/accessibility-controls";

export function ForgotPasswordForm() {
  const [identifier, setIdentifier] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    const trimmed = identifier.trim();
    if (!trimmed) {
      setError("กรุณากรอกชื่อผู้ใช้หรืออีเมล @panitthon.ac.th");
      return;
    }

    setError("");
    setSuccessMessage("");
    setLoading(true);

    try {
      const response = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: trimmed }),
      });

      const json = await response.json();
      if (!response.ok || !json?.success) {
        setError(json?.message ?? "ไม่สามารถส่งคำขอรีเซ็ตรหัสผ่านได้");
        return;
      }

      setSuccessMessage(
        json.message ??
          "หากบัญชีนี้มีอีเมลที่ลงทะเบียนไว้ ระบบได้ส่งลิงก์รีเซ็ตรหัสผ่านไปยังอีเมลแล้ว",
      );
      setIdentifier("");
    } catch {
      setError("เกิดข้อผิดพลาดในการเชื่อมต่อ กรุณาลองใหม่อีกครั้ง");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="forced-change-shell">
      <div className="forced-change-topbar">
        <div className="mobile-brand" style={{ display: "flex", marginBottom: 0 }}>
          <Image
            src="/images/it-kms-logo-icon.png"
            alt="IT-KMS"
            width={32}
            height={32}
            priority
            className="mobile-brand-logo"
          />
          <span className="mobile-brand-text">
            IT-KMS <span>•</span> วิทยาลัยพณิชยการธนบุรี
          </span>
        </div>
        <AccessibilityControls variant="login" />
      </div>

      <section className="forced-change-container">
        <div className="login-heading">
          <span className="eyebrow">กู้คืนบัญชีผู้ใช้</span>
          <h1>ลืมรหัสผ่าน</h1>
          <p>กรอกชื่อผู้ใช้หรืออีเมล @panitthon.ac.th เพื่อรับลิงก์ตั้งรหัสผ่านใหม่</p>
        </div>

        <form className="login-form" onSubmit={handleSubmit}>
          <fieldset className="login-fieldset" disabled={loading}>
            <label htmlFor="forgot-identifier">ชื่อผู้ใช้หรืออีเมล</label>
            <input
              id="forgot-identifier"
              name="identifier"
              type="text"
              autoComplete="username"
              placeholder="กรอกชื่อผู้ใช้ หรืออีเมล @panitthon.ac.th"
              value={identifier}
              onChange={(event) => setIdentifier(event.target.value)}
              required
            />

            {error && <p className="login-error" role="alert">{error}</p>}
            {successMessage && <p className="login-success" role="status">{successMessage}</p>}

            <button type="submit" className="primary-button login-submit" aria-busy={loading}>
              {loading ? "กำลังส่งคำขอ..." : "ส่งลิงก์รีเซ็ตรหัสผ่าน"}
              <span aria-hidden="true">→</span>
            </button>
          </fieldset>
        </form>

        <div className="login-note">
          <span className="secure-icon" aria-hidden="true">i</span>
          <span>
            หากบัญชีของคุณยังไม่มีอีเมล @panitthon.ac.th กรุณาติดต่อเจ้าหน้าที่ห้อง IT เพื่อขอรีเซ็ตรหัสผ่านชั่วคราว
          </span>
        </div>

        <div className="auth-back-link-wrap">
          <Link href="/login" className="login-forgot-link">
            ← กลับไปหน้าเข้าสู่ระบบ
          </Link>
        </div>
      </section>
    </main>
  );
}
