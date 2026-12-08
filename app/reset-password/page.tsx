import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { AccessibilityControls } from "@/components/layout/accessibility-controls";
import { inspectResetToken } from "@/lib/auth/password-reset";

export const instant = false;

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const query = await searchParams;
  const rawToken = Array.isArray(query.token) ? query.token[0] : query.token;
  const inspected = rawToken ? await inspectResetToken(rawToken) : { valid: false as const };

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
          <span className="eyebrow">ตั้งรหัสผ่านใหม่</span>
          <h1>รีเซ็ตรหัสผ่าน</h1>
          <p>
            {inspected.valid
              ? "ตั้งรหัสผ่านใหม่สำหรับเข้าใช้งานระบบ IT-KMS"
              : "ลิงก์รีเซ็ตรหัสผ่านไม่ถูกต้อง หมดอายุ หรือถูกใช้งานไปแล้ว"}
          </p>
        </div>

        {inspected.valid && rawToken ? (
          <ResetPasswordForm
            token={rawToken}
            username={inspected.username}
            studentId={inspected.studentId}
            employeeId={inspected.employeeId}
          />
        ) : (
          <div>
            <p className="login-error" role="alert">
              ลิงก์รีเซ็ตรหัสผ่านนี้ไม่สามารถใช้งานได้แล้ว กรุณาขอลิงก์ใหม่
            </p>
            <Link
              href="/forgot-password"
              className="primary-button login-submit"
              style={{ textDecoration: "none", marginTop: 12 }}
            >
              ขอลิงก์รีเซ็ตรหัสผ่านใหม่
              <span aria-hidden="true">→</span>
            </Link>
            <div className="auth-back-link-wrap">
              <Link href="/login" className="login-forgot-link">
                ← กลับไปหน้าเข้าสู่ระบบ
              </Link>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
