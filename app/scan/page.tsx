import { DashboardShell } from "@/components/layout/dashboard-shell";
import { QrScanner } from "@/components/qr/qr-scanner";
import { QrScannerWithUpload } from "@/components/qr/qr-scanner-with-upload";
import { requireUser } from "@/lib/auth/guards";
import { canUploadQrImage, getRoleLabel } from "@/lib/auth/roles";

export const instant = false;

export default async function ScanPage() {
  const user = await requireUser("/scan");
  const allowQrImageUpload = canUploadQrImage(user.role);

  return (
    <DashboardShell userName={user.name ?? "ผู้ใช้งาน"} roleLabel={getRoleLabel(user.role)} userRole={user.role} active="scan">
      <div className="dashboard-content">
        <div className="welcome-row">
          <div>
            <p className="eyebrow">สแกนเพื่อดูข้อมูลห้อง</p>
            <h1>สแกน QR Code</h1>
            <p className="welcome-subtitle">
              {allowQrImageUpload
                ? "สแกน QR Code ของห้อง หรือถ่ายภาพ QR เพื่อเปิดจากมือถือ"
                : "สแกน QR Code ของห้องด้วยกล้องแบบเรียลไทม์"}
            </p>
          </div>
        </div>
        {allowQrImageUpload ? <QrScannerWithUpload /> : <QrScanner />}
      </div>
    </DashboardShell>
  );
}
