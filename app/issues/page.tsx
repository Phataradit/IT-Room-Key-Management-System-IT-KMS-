import { UserRole } from "@prisma/client";
import { IssuesManager } from "@/components/issues/issues-manager";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { requireUser } from "@/lib/auth/guards";
import { getRoleLabel } from "@/lib/auth/roles";
import { prisma } from "@/lib/db/prisma";

export const instant = false;

export default async function IssuesPage({
  searchParams,
}: {
  searchParams: Promise<{ roomId?: string; bookingId?: string }>;
}) {
  const [user, query] = await Promise.all([requireUser("/issues"), searchParams]);
  const isStaff = user.role === UserRole.ADMIN || user.role === UserRole.TEACHER;
  const isAdmin = user.role === UserRole.ADMIN;

  const [issues, rooms] = await Promise.all([
    prisma.roomIssue.findMany({
      where: isStaff ? {} : { reportedById: user.id },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      take: 300,
      include: {
        room: { select: { id: true, roomCode: true, roomName: true, status: true } },
        reportedBy: { select: { id: true, firstName: true, lastName: true, role: true } },
        assignedTo: { select: { id: true, firstName: true, lastName: true } },
        booking: { select: { id: true, bookingNo: true } },
      },
    }),
    prisma.room.findMany({
      where: { deletedAt: null },
      orderBy: { roomCode: "asc" },
      select: { id: true, roomCode: true, roomName: true, status: true },
    }),
  ]);

  const initialIssues = issues.map((item) => ({
    id: item.id,
    issueNo: item.issueNo,
    title: item.title,
    description: item.description,
    category: item.category,
    severity: item.severity,
    status: item.status,
    resolutionNote: item.resolutionNote,
    createdAt: item.createdAt.toISOString(),
    resolvedAt: item.resolvedAt ? item.resolvedAt.toISOString() : null,
    room: item.room,
    reportedBy: item.reportedBy,
    assignedTo: item.assignedTo,
    booking: item.booking,
  }));

  return (
    <DashboardShell userName={user.name ?? "ผู้ใช้งาน"} roleLabel={getRoleLabel(user.role)} userRole={user.role} active="issues">
      <IssuesManager
        initialIssues={initialIssues}
        rooms={rooms}
        isStaff={isStaff}
        isAdmin={isAdmin}
        defaultRoomId={query.roomId}
        defaultBookingId={query.bookingId}
      />
    </DashboardShell>
  );
}
