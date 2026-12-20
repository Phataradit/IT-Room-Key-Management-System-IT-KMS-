import Link from "next/link";
import { notFound } from "next/navigation";
import { BookingStatus, DayOfWeek } from "@prisma/client";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { ScannedRoomActions } from "@/components/qr/scanned-room-actions";
import { requireUser } from "@/lib/auth/guards";
import { prisma } from "@/lib/db/prisma";
import { getRoleLabel } from "@/lib/auth/roles";

export const instant = false;

const WEEKDAY_MAP: Record<string, DayOfWeek> = {
  Sun: DayOfWeek.SUNDAY,
  Mon: DayOfWeek.MONDAY,
  Tue: DayOfWeek.TUESDAY,
  Wed: DayOfWeek.WEDNESDAY,
  Thu: DayOfWeek.THURSDAY,
  Fri: DayOfWeek.FRIDAY,
  Sat: DayOfWeek.SATURDAY,
};

function currentBangkokScheduleContext(now: Date) {
  const weekday = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Bangkok",
    weekday: "short",
  }).format(now);
  const timeText = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Bangkok",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(now);
  return {
    dayOfWeek: WEEKDAY_MAP[weekday] ?? DayOfWeek.MONDAY,
    timeText,
  };
}

export default async function ScannedRoomPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const user = await requireUser(`/scan/${encodeURIComponent(token)}`);
  const now = new Date();
  const { dayOfWeek, timeText } = currentBangkokScheduleContext(now);

  const room = await prisma.room.findFirst({
    where: { qrToken: token, qrRevokedAt: null, deletedAt: null },
    select: {
      id: true,
      roomCode: true,
      roomName: true,
      status: true,
      building: true,
      floor: true,
      capacity: true,
      bookings: {
        where: {
          OR: [
            { status: BookingStatus.USING },
            {
              status: BookingStatus.APPROVED,
              userId: user.id,
              startsAt: { lte: now },
              endsAt: { gt: now },
            },
          ],
        },
        orderBy: { startsAt: "asc" },
        select: {
          id: true,
          bookingNo: true,
          userId: true,
          status: true,
          purpose: true,
          startsAt: true,
          endsAt: true,
          startedAt: true,
          user: {
            select: {
              firstName: true,
              lastName: true,
              studentId: true,
              employeeId: true,
            },
          },
        },
      },
      schedules: {
        where: {
          status: "ACTIVE",
          dayOfWeek,
          startTime: { lte: timeText },
          endTime: { gt: timeText },
        },
        take: 1,
        select: { startTime: true, endTime: true, subject: true, className: true },
      },
    },
  });

  if (!room) notFound();

  const isUnavailable = room.status === "DISABLED" || room.status === "MAINTENANCE";
  const usingBooking = room.bookings.find((item) => item.status === BookingStatus.USING) ?? null;
  const readyApproved = room.bookings.find((item) => item.status === BookingStatus.APPROVED) ?? null;
  const currentSchedule = room.schedules[0] ?? null;

  const statusLabel = isUnavailable
    ? "ไม่พร้อมให้บริการ"
    : usingBooking
      ? "กำลังใช้งาน"
      : "ว่างพร้อมใช้งาน";
  const statusClass = isUnavailable
    ? "status-maintenance"
    : usingBooking
      ? "status-borrowed"
      : "status-available";

  return (
    <DashboardShell userName={user.name ?? "ผู้ใช้งาน"} roleLabel={getRoleLabel(user.role)} userRole={user.role} active="scan">
      <div className="dashboard-content">
        <div className="welcome-row">
          <div>
            <p className="eyebrow">ผลการสแกน QR Code</p>
            <h1>ห้อง {room.roomCode}</h1>
            <p className="welcome-subtitle">{room.roomName} · อาคาร {room.building} ชั้น {room.floor}</p>
          </div>
          <span className={`status-pill ${statusClass}`}>
            <span />{statusLabel}
          </span>
        </div>

        <section className="room-detail-grid">
          <article className="detail-card">
            <h2>ข้อมูลห้อง</h2>
            <dl className="detail-list">
              <div><dt>รหัสห้อง</dt><dd>{room.roomCode}</dd></div>
              <div><dt>ชื่อห้อง</dt><dd>{room.roomName}</dd></div>
              <div><dt>อาคาร</dt><dd>{room.building}</dd></div>
              <div><dt>ชั้น</dt><dd>{room.floor}</dd></div>
              <div><dt>ความจุ</dt><dd>{room.capacity ? `${room.capacity} คน` : "ไม่ระบุ"}</dd></div>
            </dl>
          </article>

          <ScannedRoomActions
            token={token}
            room={{
              id: room.id,
              roomCode: room.roomCode,
              roomName: room.roomName,
              building: room.building,
              floor: room.floor,
              capacity: room.capacity,
              status: room.status,
            }}
            actorId={user.id}
            actorRole={user.role}
            activeBooking={
              usingBooking
                ? {
                    id: usingBooking.id,
                    bookingNo: usingBooking.bookingNo,
                    userId: usingBooking.userId,
                    borrowerName: `${usingBooking.user.firstName} ${usingBooking.user.lastName}`.trim(),
                    borrowerIdentifier: usingBooking.user.studentId ?? usingBooking.user.employeeId,
                    purpose: usingBooking.purpose,
                    startedAt: (usingBooking.startedAt ?? usingBooking.startsAt).toISOString(),
                    endsAt: usingBooking.endsAt.toISOString(),
                  }
                : null
            }
            readyApprovedBooking={
              readyApproved
                ? {
                    id: readyApproved.id,
                    bookingNo: readyApproved.bookingNo,
                    purpose: readyApproved.purpose,
                    startsAt: readyApproved.startsAt.toISOString(),
                    endsAt: readyApproved.endsAt.toISOString(),
                  }
                : null
            }
            currentScheduleSummary={
              currentSchedule
                ? `${currentSchedule.startTime}–${currentSchedule.endTime}${currentSchedule.subject ? ` · ${currentSchedule.subject}` : ""}${currentSchedule.className ? ` (${currentSchedule.className})` : ""}`
                : null
            }
          />
          <div style={{ marginTop: 12, textAlign: "center" }}>
            <Link
              className="outline-button"
              href={`/issues?roomId=${encodeURIComponent(room.id)}${usingBooking ? `&bookingId=${encodeURIComponent(usingBooking.id)}` : ""}`}
            >
              แจ้งปัญหาห้อง {room.roomCode} / อุปกรณ์ชำรุด
            </Link>
          </div>
        </section>
      </div>
    </DashboardShell>
  );
}
