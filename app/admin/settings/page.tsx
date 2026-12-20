import { UserRole } from "@prisma/client";
import { SystemSettingsForm } from "@/components/admin/system-settings-form";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { requireRole } from "@/lib/auth/guards";
import { getRoleLabel } from "@/lib/auth/roles";
import { getSystemSettings } from "@/lib/settings/system-settings";

export const instant = false;

export default async function AdminSettingsPage() {
  const user = await requireRole([UserRole.ADMIN], "/admin/settings");
  const initialSettings = await getSystemSettings();

  return (
    <DashboardShell userName={user.name ?? "ผู้ดูแลระบบ"} roleLabel={getRoleLabel(user.role)} userRole={user.role} active="settings">
      <SystemSettingsForm
        initialSettings={initialSettings}
        lineAccessTokenPresent={Boolean(process.env.LINE_CHANNEL_ACCESS_TOKEN)}
        vapidConfigured={Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY)}
      />
    </DashboardShell>
  );
}
