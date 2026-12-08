"use client";

import { useState, type FormEvent } from "react";
import { CheckCircleFilled, CloseCircleFilled, EyeInvisibleOutlined, EyeOutlined } from "@ant-design/icons";
import { Alert } from "antd";
import { PASSWORD_MIN_LENGTH, validateNewPassword } from "@/lib/auth/password-policy.mjs";

type ChangePasswordFormProps = {
  forced: boolean;
  username: string;
  studentId: string | null;
  employeeId: string | null;
};

export function ChangePasswordForm({
  forced,
  username,
  studentId,
  employeeId,
}: ChangePasswordFormProps) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const policy = validateNewPassword(newPassword, {
    username,
    studentId,
    employeeId,
    currentPassword,
  });

  const hasMinLength = newPassword.length >= PASSWORD_MIN_LENGTH;
  const hasLetterAndDigit = /\p{L}/u.test(newPassword) && /[0-9]/.test(newPassword);
  const normalizedNew = newPassword.trim().toLowerCase();
  const notMatchesIdentity =
    normalizedNew.length > 0 &&
    ![username, studentId, employeeId, currentPassword]
      .map((item) => (typeof item === "string" ? item.trim().toLowerCase() : ""))
      .filter(Boolean)
      .includes(normalizedNew);
  const matchesConfirm = confirmPassword.length > 0 && newPassword === confirmPassword;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    setError("");
    setSuccessMessage("");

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
      const response = await fetch("/api/account/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });

      const json = await response.json();
      if (!response.ok || !json?.success) {
        setError(json?.message ?? "เปลี่ยนรหัสผ่านไม่สำเร็จ");
        setLoading(false);
        return;
      }

      setSuccessMessage("เปลี่ยนรหัสผ่านเรียบร้อยแล้ว กำลังพากลับไปยังหน้าหลัก...");
      const target = json.data?.redirectTo ?? "/dashboard";
      window.location.href = target;
    } catch {
      setError("เกิดข้อผิดพลาดในการเชื่อมต่อ กรุณาลองใหม่อีกครั้ง");
      setLoading(false);
    }
  }

  return (
    <div className="change-password-card">
      {forced && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message="จำเป็นต้องเปลี่ยนรหัสผ่านก่อนเข้าใช้งาน"
          description="กรุณาตั้งรหัสผ่านใหม่ที่ปลอดภัยเพื่อเปิดใช้งานบัญชีของคุณ และออกจากระบบในอุปกรณ์อื่น"
        />
      )}

      <form className="login-form" onSubmit={handleSubmit}>
        <fieldset className="login-fieldset" disabled={loading}>
          <label htmlFor="currentPassword">
            {forced ? "รหัสผ่านปัจจุบัน / รหัสผ่านเริ่มต้น" : "รหัสผ่านปัจจุบัน"}
          </label>
          <div className="password-input-wrap">
            <input
              id="currentPassword"
              type={showCurrent ? "text" : "password"}
              autoComplete="current-password"
              placeholder="กรอกรหัสผ่านปัจจุบัน"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              required
            />
            <button
              type="button"
              className="password-toggle-btn"
              aria-pressed={showCurrent}
              aria-label={showCurrent ? "ซ่อนรหัสผ่านปัจจุบัน" : "แสดงรหัสผ่านปัจจุบัน"}
              onClick={() => setShowCurrent((prev) => !prev)}
            >
              {showCurrent ? <EyeInvisibleOutlined /> : <EyeOutlined />}
            </button>
          </div>

          <label htmlFor="newPassword">รหัสผ่านใหม่</label>
          <div className="password-input-wrap">
            <input
              id="newPassword"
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
              <span>ไม่ซ้ำกับชื่อผู้ใช้ รหัสนักศึกษา/บุคลากร หรือรหัสผ่านเดิม</span>
            </li>
            <li className={matchesConfirm ? "ok" : ""}>
              {matchesConfirm ? <CheckCircleFilled /> : <CloseCircleFilled />}
              <span>ยืนยันรหัสผ่านใหม่ตรงกัน</span>
            </li>
          </ul>

          <label htmlFor="confirmPassword">ยืนยันรหัสผ่านใหม่</label>
          <div className="password-input-wrap">
            <input
              id="confirmPassword"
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
          {successMessage && <p className="login-success" role="status">{successMessage}</p>}

          <button type="submit" className="primary-button login-submit" aria-busy={loading}>
            {loading ? "กำลังบันทึกรหัสผ่าน..." : "บันทึกรหัสผ่านใหม่"}
            <span aria-hidden="true">→</span>
          </button>
        </fieldset>
      </form>
    </div>
  );
}
