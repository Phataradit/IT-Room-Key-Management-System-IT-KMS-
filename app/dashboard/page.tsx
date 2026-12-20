import { BookingStatus, BorrowStatus } from "@prisma/client";
import { requireUser } from "@/lib/auth/guards";
import { prisma } from "@/lib/db/prisma";
import { DashboardView } from "@/components/dashboard/dashboard-view";
import { getRoleLabel } from "@/lib/auth/roles";
import { AdminDashboardHome } from "@/components/dashboard/admin-dashboard-home";

export const instant = false;

export default async function DashboardPage() {
  const user = await requireUser();
  if (user.role === "ADMIN") {
    return <AdminDashboardHome userName={user.name ?? "ผู้ดูแลระบบ"} />;
  }

  const [bookings, activeBorrow, pendingApprovalCount, rawRooms] = await Promise.all([
    prisma.roomBooking.findMany({
      where: {
        userId: user.id,
        status: { in: [BookingStatus.PENDING, BookingStatus.APPROVED, BookingStatus.USING] },
      },
      orderBy: { startsAt: "asc" },
      take: 5,
      select: {
        id: true,
        bookingNo: true,
        status: true,
        startsAt: true,
        endsAt: true,
        purpose: true,
        room: { select: { roomCode: true, roomName: true, building: true, floor: true } },
      },
    }),
    prisma.borrowTransaction.findFirst({
      where: {
        userId: user.id,
        status: { in: [BorrowStatus.PENDING, BorrowStatus.BORROWED, BorrowStatus.OVERDUE] },
        returnedAt: null,
      },
      orderBy: { borrowedAt: "desc" },
      select: {
        id: true,
        transactionNo: true,
        status: true,
        borrowedAt: true,
        expectedReturnAt: true,
        purpose: true,
        room: { select: { roomCode: true, roomName: true } },
      },
    }),
    user.role === "TEACHER"
      ? prisma.roomBooking.count({ where: { status: BookingStatus.PENDING } })
      : Promise.resolve(0),
    prisma.room.findMany({
      where: { deletedAt: null },
      orderBy: { roomCode: "asc" },
      take: 6,
      include: {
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
    }),
  ]);

  const activeBookings = bookings.map((b) => ({
    id: b.id,
    bookingNo: b.bookingNo,
    status: b.status,
    startsAt: b.startsAt.toISOString(),
    endsAt: b.endsAt.toISOString(),
    purpose: b.purpose,
    roomCode: b.room.roomCode,
    roomName: b.room.roomName,
  }));

  const serializedBorrow = activeBorrow
    ? {
        id: activeBorrow.id,
        transactionNo: activeBorrow.transactionNo,
        status: activeBorrow.status,
        borrowedAt: activeBorrow.borrowedAt.toISOString(),
        expectedReturnAt: activeBorrow.expectedReturnAt.toISOString(),
        purpose: activeBorrow.purpose,
        roomCode: activeBorrow.room.roomCode,
        roomName: activeBorrow.room.roomName,
      }
    : null;

  const rooms = rawRooms.map((room) => {
    const isActiveUse = room.borrows.length > 0 || room.bookings.length > 0;
    const status: "available" | "borrowed" | "maintenance" | "disabled" =
      room.status === "MAINTENANCE"
        ? "maintenance"
        : room.status === "DISABLED"
          ? "disabled"
          : isActiveUse
            ? "borrowed"
            : "available";
    const text =
      room.status === "MAINTENANCE"
        ? "ปิดปรับปรุง"
        : room.status === "DISABLED"
          ? "ปิดใช้งาน"
          : isActiveUse
            ? "กำลังใช้งาน"
            : "ว่าง";
    return {
      code: room.roomCode,
      name: room.roomName,
      place: `อาคาร ${room.building} · ชั้น ${room.floor}`,
      status,
      text,
    };
  });

  return (
    <DashboardView
      userName={user.name ?? "ผู้ใช้งาน"}
      roleLabel={getRoleLabel(user.role)}
      userRole={user.role}
      activeBookings={activeBookings}
      activeBorrow={serializedBorrow}
      pendingApprovalCount={pendingApprovalCount}
      rooms={rooms}
    />
  );
}
