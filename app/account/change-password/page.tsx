import Image from "next/image";
import { ChangePasswordForm } from "@/components/account/change-password-form";
import { AccessibilityControls } from "@/components/layout/accessibility-controls";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { SignOutButton } from "@/components/layout/sign-out-button";
import { requireUser } from "@/lib/auth/guards";
import { getRoleLabel } from "@/lib/auth/roles";

export const instant = false;

export default async function ChangePasswordPage() {
  const user = await requireUser("/account/change-password", {
    allowPasswordChangeRequired: true,
  });

  if (user.mustChangePassword) {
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
              IT-KMS <span>•</span> {user.name}
            </span>
          </div>
          <div className="forced-change-actions">
            <AccessibilityControls variant="login" />
            <SignOutButton />
          </div>
        </div>
        <section className="forced-change-container">
          <div className="login-heading">
            <span className="eyebrow">ตั้งค่าความปลอดภัยบัญชี</span>
            <h1>เปลี่ยนรหัสผ่าน</h1>
            <p>บัญชีของคุณ ({user.username}) ต้องตั้งรหัสผ่านใหม่ก่อนเข้าใช้งานระบบ</p>
          </div>
          <ChangePasswordForm
            forced
            username={user.username}
            studentId={user.studentId}
            employeeId={user.employeeId}
          />
        </section>
      </main>
    );
  }

  return (
    <DashboardShell
      userName={user.name}
      roleLabel={getRoleLabel(user.role)}
      userRole={user.role}
      active="change-password"
    >
      <div className="dashboard-content">
        <div className="welcome-row">
          <div>
            <p className="eyebrow">บัญชีผู้ใช้ของฉัน</p>
            <h1>เปลี่ยนรหัสผ่าน</h1>
            <p className="welcome-subtitle">
              อัปเดตรหัสผ่านของคุณ ({user.username}) และออกจากระบบในอุปกรณ์อื่นโดยอัตโนมัติ
            </p>
          </div>
        </div>
        <div className="change-password-panel">
          <ChangePasswordForm
            forced={false}
            username={user.username}
            studentId={user.studentId}
            employeeId={user.employeeId}
          />
        </div>
      </div>
    </DashboardShell>
  );
}
