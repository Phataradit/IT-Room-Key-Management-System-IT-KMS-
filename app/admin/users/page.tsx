import { UserManagement } from "@/components/admin/user-management";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { requireRole } from "@/lib/auth/guards";
import { getRoleLabel } from "@/lib/auth/roles";

export const instant = false;

export default async function AdminUsersPage() {
  const user = await requireRole(["ADMIN"]);
  return (
    <DashboardShell
      userName={user.name ?? "ผู้ดูแลระบบ"}
      roleLabel={getRoleLabel(user.role)}
      userRole={user.role}
      active="users"
    >
      <UserManagement currentAdminId={user.id} />
    </DashboardShell>
  );
}
