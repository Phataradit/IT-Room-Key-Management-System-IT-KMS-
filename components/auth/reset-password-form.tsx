"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import {
  CheckCircleFilled,
  CloseCircleFilled,
  EyeInvisibleOutlined,
  EyeOutlined,
} from "@ant-design/icons";
import { PASSWORD_MIN_LENGTH, validateNewPassword } from "@/lib/auth/password-policy.mjs";

type ResetPasswordFormProps = {
  token: string;
  username: string;
  studentId: string | null;
  employeeId: string | null;
};

export function ResetPasswordForm({
  token,
  username,
  studentId,
  employeeId,
}: ResetPasswordFormProps) {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const policy = validateNewPassword(newPassword, {
    username,
    studentId,
    employeeId,
  });

  const hasMinLength = newPassword.length >= PASSWORD_MIN_LENGTH;
  const hasLetterAndDigit = /\p{L}/u.test(newPassword) && /[0-9]/.test(newPassword);
  const normalizedNew = newPassword.trim().toLowerCase();
  const notMatchesIdentity =
    normalizedNew.length > 0 &&
    ![username, studentId, employeeId]
      .map((item) => (typeof item === "string" ? item.trim().toLowerCase() : ""))
      .filter(Boolean)
      .includes(normalizedNew);
  const matchesConfirm = confirmPassword.length > 0 && newPassword === confirmPassword;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    setError("");
    if (!policy.valid) {
      setError(policy.errors[0] ?? "รหัสผ่านใหม่ไม่ผ่านเงื่อนไขความปลอดภัย");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("ยืนยันรหัสผ่านใหม่ไม่ตรงกัน");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword, confirmPassword }),
      });

      const json = await response.json();
      if (!response.ok || !json?.success) {
        setError(json?.message ?? "ไม่สามารถตั้งรหัสผ่านใหม่ได้");
        setLoading(false);
        return;
      }

      window.location.href = json.data?.redirectTo ?? "/login?reset=success";
    } catch {
      setError("เกิดข้อผิดพลาดในการเชื่อมต่อ กรุณาลองใหม่อีกครั้ง");
      setLoading(false);
    }
  }

  return (
    <form className="login-form" onSubmit={handleSubmit}>
      <fieldset className="login-fieldset" disabled={loading}>
        <label htmlFor="reset-new-password">รหัสผ่านใหม่ (บัญชี @{username})</label>
        <div className="password-input-wrap">
          <input
            id="reset-new-password"
            type={showNew ? "text" : "password"}
            autoComplete="new-password"
            placeholder="อย่างน้อย 8 ตัวอักษร (ตัวอักษร + ตัวเลข)"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            required
          />
          <button
            type="button"
            className="password-toggle-btn"
            aria-pressed={showNew}
            aria-label={showNew ? "ซ่อนรหัสผ่านใหม่" : "แสดงรหัสผ่านใหม่"}
            onClick={() => setShowNew((prev) => !prev)}
          >
            {showNew ? <EyeInvisibleOutlined /> : <EyeOutlined />}
          </button>
        </div>

        <div className="password-strength-meter" aria-live="polite">
          <div className="password-strength-track">
            <div
              className={`password-strength-fill level-${policy.strength.level}`}
              style={{
                width: `${Math.max(12, Math.round(((policy.strength.score + (newPassword ? 1 : 0)) / 4) * 100))}%`,
              }}
            />
          </div>
          <span className={`password-strength-label level-${policy.strength.level}`}>
            ความแข็งแรง: {newPassword ? policy.strength.label : "—"}
          </span>
        </div>

        <ul className="password-policy-list" aria-label="เงื่อนไขรหัสผ่าน">
          <li className={hasMinLength ? "ok" : ""}>
            {hasMinLength ? <CheckCircleFilled /> : <CloseCircleFilled />}
            <span>อย่างน้อย {PASSWORD_MIN_LENGTH} ตัวอักษร</span>
          </li>
          <li className={hasLetterAndDigit ? "ok" : ""}>
            {hasLetterAndDigit ? <CheckCircleFilled /> : <CloseCircleFilled />}
            <span>มีทั้งตัวอักษรและตัวเลข</span>
          </li>
          <li className={notMatchesIdentity ? "ok" : ""}>
            {notMatchesIdentity ? <CheckCircleFilled /> : <CloseCircleFilled />}
            <span>ไม่ซ้ำกับชื่อผู้ใช้ หรือรหัสนักศึกษา/บุคลากร</span>
          </li>
          <li className={matchesConfirm ? "ok" : ""}>
            {matchesConfirm ? <CheckCircleFilled /> : <CloseCircleFilled />}
            <span>ยืนยันรหัสผ่านใหม่ตรงกัน</span>
          </li>
        </ul>

        <label htmlFor="reset-confirm-password">ยืนยันรหัสผ่านใหม่</label>
        <div className="password-input-wrap">
          <input
            id="reset-confirm-password"
            type={showConfirm ? "text" : "password"}
            autoComplete="new-password"
            placeholder="กรอกรหัสผ่านใหม่อีกครั้ง"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            required
          />
          <button
            type="button"
            className="password-toggle-btn"
            aria-pressed={showConfirm}
            aria-label={showConfirm ? "ซ่อนยืนยันรหัสผ่าน" : "แสดงยืนยันรหัสผ่าน"}
            onClick={() => setShowConfirm((prev) => !prev)}
          >
            {showConfirm ? <EyeInvisibleOutlined /> : <EyeOutlined />}
          </button>
        </div>

        {error && <p className="login-error" role="alert">{error}</p>}

        <button type="submit" className="primary-button login-submit" aria-busy={loading}>
          {loading ? "กำลังบันทึกรหัสผ่าน..." : "ตั้งรหัสผ่านใหม่"}
          <span aria-hidden="true">→</span>
        </button>

        <div className="auth-back-link-wrap">
          <Link href="/login" className="login-forgot-link">
            ← กลับไปหน้าเข้าสู่ระบบ
          </Link>
        </div>
      </fieldset>
    </form>
  );
}
