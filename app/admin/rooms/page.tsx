import { BookingStatus, BorrowStatus, UserRole } from "@prisma/client";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { AdminRoomsManager } from "@/components/rooms/admin-rooms-manager";
import { requireRole } from "@/lib/auth/guards";
import { getRoleLabel } from "@/lib/auth/roles";
import { prisma } from "@/lib/db/prisma";

export const instant = false;

export default async function AdminRoomsPage() {
  const user = await requireRole([UserRole.ADMIN], "/admin/rooms");
  const [rooms, teachers] = await Promise.all([
    prisma.room.findMany({
      where: { deletedAt: null },
      orderBy: [{ building: "asc" }, { floor: "asc" }, { roomCode: "asc" }],
      include: {
        keys: { orderBy: { keyCode: "asc" } },
        teachers: {
          include: {
            teacher: {
              select: { id: true, firstName: true, lastName: true, username: true, employeeId: true },
            },
          },
        },
        _count: {
          select: {
            bookings: {
              where: { status: { in: [BookingStatus.PENDING, BookingStatus.APPROVED, BookingStatus.USING] } },
            },
            borrows: {
              where: { status: { in: [BorrowStatus.PENDING, BorrowStatus.BORROWED, BorrowStatus.OVERDUE] }, returnedAt: null },
            },
          },
        },
      },
    }),
    prisma.user.findMany({
      where: {
        deletedAt: null,
        status: "ACTIVE",
        role: { in: [UserRole.TEACHER, UserRole.ADMIN] },
      },
      orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
      select: { id: true, firstName: true, lastName: true, username: true, employeeId: true },
    }),
  ]);

  const initialRooms = rooms.map((r) => ({
    id: r.id,
    roomCode: r.roomCode,
    roomName: r.roomName,
    building: r.building,
    floor: r.floor,
    roomType: r.roomType,
    capacity: r.capacity,
    description: r.description,
    status: r.status,
    keys: r.keys.map((k) => ({
      id: k.id,
      keyCode: k.keyCode,
      keyName: k.keyName,
      status: k.status,
      condition: k.condition,
    })),
    teachers: r.teachers,
    activeCount: r._count.bookings + r._count.borrows,
  }));

  return (
    <DashboardShell userName={user.name ?? "ผู้ดูแลระบบ"} roleLabel={getRoleLabel(user.role)} userRole={user.role} active="admin-rooms">
      <AdminRoomsManager initialRooms={initialRooms} teachers={teachers} />
    </DashboardShell>
  );
}
