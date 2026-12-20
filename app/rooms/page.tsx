import { BookingStatus, BorrowStatus } from "@prisma/client";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { RoomsBrowser, type RoomAvailabilityStatus } from "@/components/rooms/rooms-browser";
import { requireUser } from "@/lib/auth/guards";
import { prisma } from "@/lib/db/prisma";
import { getRoleLabel } from "@/lib/auth/roles";

export const instant = false;

export default async function RoomsPage() {
  const user = await requireUser();
  const canManageQr = user.role === "ADMIN" || user.role === "TEACHER";
  const isAdmin = user.role === "ADMIN";
  const rooms = await prisma.room.findMany({
    where: { deletedAt: null },
    orderBy: { roomCode: "asc" },
    include: {
      _count: { select: { keys: true } },
      borrows: {
        where: {
          status: { in: [BorrowStatus.PENDING, BorrowStatus.BORROWED, BorrowStatus.OVERDUE] },
          returnedAt: null,
        },
        select: { id: true },
        take: 1,
      },
      bookings: {
        where: { status: BookingStatus.USING },
        select: { id: true },
        take: 1,
      },
    },
  });

  const serializedRooms = rooms.map((room) => {
    const isActiveUse = room.borrows.length > 0 || room.bookings.length > 0;
    const availabilityStatus: RoomAvailabilityStatus =
      room.status === "MAINTENANCE"
        ? "MAINTENANCE"
        : room.status === "DISABLED"
          ? "DISABLED"
          : isActiveUse
            ? "BORROWED"
            : "AVAILABLE";
    return {
      id: room.id,
      roomCode: room.roomCode,
      roomName: room.roomName,
      building: room.building,
      floor: room.floor,
      roomType: room.roomType,
      capacity: room.capacity,
      description: room.description,
      keyCount: room._count.keys,
      availabilityStatus,
    };
  });

  return (
    <DashboardShell userName={user.name ?? "ผู้ใช้งาน"} roleLabel={getRoleLabel(user.role)} userRole={user.role} active="rooms">
      <RoomsBrowser rooms={serializedRooms} canManageQr={canManageQr} isAdmin={isAdmin} />
    </DashboardShell>
  );
}
