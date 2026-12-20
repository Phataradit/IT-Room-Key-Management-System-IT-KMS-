import { BookingStatus, IssueStatus, UserRole, type Prisma } from "@prisma/client";
import { getApiUser } from "@/lib/auth/api-user";
import { unauthorizedResponse } from "@/lib/borrowings/http";
import { getDashboardStatistics } from "@/lib/dashboard/statistics-service";
import {
  getBangkokCurrentDate,
  getBangkokCurrentMonth,
  getBangkokCurrentYear,
} from "@/lib/dashboard/statistics.mjs";
import { prisma } from "@/lib/db/prisma";
import { buildCsvDocument, formatBangkokCsvDateTime } from "@/lib/export/csv.mjs";

function parseDateBound(raw: string | null, endOfDay: boolean): Date | undefined {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return undefined;
  return new Date(`${raw}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}+07:00`);
}

function csvResponse(content: string, filename: string) {
  return new Response(content, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

export async function GET(request: Request) {
  const actor = await getApiUser();
  if (!actor) return unauthorizedResponse();
  if (actor.role !== UserRole.ADMIN && actor.role !== UserRole.TEACHER) {
    return Response.json({ success: false, message: "ไม่มีสิทธิ์ส่งออกรายงาน" }, { status: 403 });
  }

  try {
    const params = new URL(request.url).searchParams;
    const type = params.get("type") ?? "bookings";
    const stamp = getBangkokCurrentDate();

    if (type === "bookings") {
      const dateFrom = parseDateBound(params.get("dateFrom"), false);
      const dateTo = parseDateBound(params.get("dateTo"), true);
      const roomId = params.get("roomId")?.trim() || undefined;
      const statusParam = params.get("status")?.trim() || undefined;
      const where: Prisma.RoomBookingWhereInput = {
        ...(roomId ? { roomId } : {}),
        ...(statusParam && Object.values(BookingStatus).includes(statusParam as BookingStatus)
          ? { status: statusParam as BookingStatus }
          : {}),
        ...(dateFrom || dateTo
          ? {
              startsAt: {
                ...(dateFrom ? { gte: dateFrom } : {}),
                ...(dateTo ? { lte: dateTo } : {}),
              },
            }
          : {}),
      };

      const rows = await prisma.roomBooking.findMany({
        where,
        orderBy: { startsAt: "desc" },
        take: 5000,
        include: {
          room: { select: { roomCode: true, roomName: true } },
          user: { select: { firstName: true, lastName: true, studentId: true, employeeId: true, role: true } },
          approvedBy: { select: { firstName: true, lastName: true } },
          returnedBy: { select: { firstName: true, lastName: true } },
        },
      });

      const csv = buildCsvDocument(
        [
          "เลขที่รายการ",
          "รหัสห้อง",
          "ชื่อห้อง",
          "ผู้ยืม",
          "รหัสนักเรียน/บุคลากร",
          "บทบาท",
          "สถานะ",
          "เวลาเริ่ม",
          "เวลาสิ้นสุด",
          "วัตถุประสงค์",
          "จำนวนคน",
          "ผู้อนุมัติ",
          "เวลาคืน",
          "ผู้ยืนยันคืน",
          "หมายเหตุการคืน",
        ],
        rows.map((r) => [
          r.bookingNo,
          r.room.roomCode,
          r.room.roomName,
          `${r.user.firstName} ${r.user.lastName}`,
          r.user.studentId ?? r.user.employeeId ?? "",
          r.user.role,
          r.status,
          formatBangkokCsvDateTime(r.startsAt),
          formatBangkokCsvDateTime(r.endsAt),
          r.purpose,
          r.attendeeCount,
          r.approvedBy ? `${r.approvedBy.firstName} ${r.approvedBy.lastName}` : "",
          formatBangkokCsvDateTime(r.returnedAt),
          r.returnedBy ? `${r.returnedBy.firstName} ${r.returnedBy.lastName}` : "",
          r.returnNote ?? "",
        ]),
      );
      return csvResponse(csv, `it-kms-bookings-${stamp}.csv`);
    }

    if (type === "statistics") {
      const periodRaw = params.get("period");
      const period =
        periodRaw === "day" || periodRaw === "month" || periodRaw === "semester" || periodRaw === "year"
          ? periodRaw
          : "month";
      const stats = await getDashboardStatistics({
        period,
        date: params.get("date") ?? getBangkokCurrentDate(),
        month: params.get("month") ?? getBangkokCurrentMonth(),
        year: params.get("year") ?? String(getBangkokCurrentYear()),
        term: params.get("term") ?? undefined,
      });

      const csv = buildCsvDocument(
        ["ช่วงรายงาน", "รหัสห้อง", "ชื่อห้อง", "จำนวนทั้งหมด", "สำเร็จ/คืนแล้ว", "กำลังดำเนินการ", "ยกเลิก/ปฏิเสธ"],
        stats.rooms.map((room) => [
          stats.range.label,
          room.roomCode,
          room.roomName,
          room.total,
          room.successful,
          room.inProgress,
          room.cancelled,
        ]),
      );
      return csvResponse(csv, `it-kms-statistics-${period}-${stamp}.csv`);
    }

    if (type === "issues") {
      const statusParam = params.get("status")?.trim() || undefined;
      const roomId = params.get("roomId")?.trim() || undefined;
      const issues = await prisma.roomIssue.findMany({
        where: {
          ...(roomId ? { roomId } : {}),
          ...(statusParam && Object.values(IssueStatus).includes(statusParam as IssueStatus)
            ? { status: statusParam as IssueStatus }
            : {}),
        },
        orderBy: { createdAt: "desc" },
        take: 5000,
        include: {
          room: { select: { roomCode: true, roomName: true } },
          reportedBy: { select: { firstName: true, lastName: true } },
          assignedTo: { select: { firstName: true, lastName: true } },
        },
      });

      const csv = buildCsvDocument(
        [
          "เลขที่แจ้งซ่อม",
          "รหัสห้อง",
          "ชื่อห้อง",
          "หัวข้อ",
          "หมวดหมู่",
          "ความรุนแรง",
          "สถานะ",
          "ผู้แจ้ง",
          "ผู้รับผิดชอบ",
          "วันที่แจ้ง",
          "วันที่แก้ไขเสร็จ",
          "หมายเหตุการแก้ไข",
        ],
        issues.map((i) => [
          i.issueNo,
          i.room.roomCode,
          i.room.roomName,
          i.title,
          i.category,
          i.severity,
          i.status,
          `${i.reportedBy.firstName} ${i.reportedBy.lastName}`,
          i.assignedTo ? `${i.assignedTo.firstName} ${i.assignedTo.lastName}` : "",
          formatBangkokCsvDateTime(i.createdAt),
          formatBangkokCsvDateTime(i.resolvedAt),
          i.resolutionNote ?? "",
        ]),
      );
      return csvResponse(csv, `it-kms-issues-${stamp}.csv`);
    }

    if (type === "audit") {
      if (actor.role !== UserRole.ADMIN) {
        return Response.json(
          { success: false, message: "เฉพาะผู้ดูแลระบบเท่านั้นที่ส่งออก Audit Log ได้" },
          { status: 403 },
        );
      }
      const dateFrom = parseDateBound(params.get("from"), false);
      const dateTo = parseDateBound(params.get("to"), true);
      const logs = await prisma.auditLog.findMany({
        where: {
          ...(dateFrom || dateTo
            ? {
                createdAt: {
                  ...(dateFrom ? { gte: dateFrom } : {}),
                  ...(dateTo ? { lte: dateTo } : {}),
                },
              }
            : {}),
        },
        orderBy: { createdAt: "desc" },
        take: 5000,
        include: {
          user: { select: { username: true, firstName: true, lastName: true } },
        },
      });

      const csv = buildCsvDocument(
        ["เวลา", "ผู้ใช้งาน", "Action", "Entity", "Entity ID", "IP Address", "User-Agent"],
        logs.map((l) => [
          formatBangkokCsvDateTime(l.createdAt),
          l.user ? `${l.user.firstName} ${l.user.lastName} (${l.user.username})` : "SYSTEM",
          l.action,
          l.entity,
          l.entityId ?? "",
          l.ipAddress ?? "",
          l.userAgent ?? "",
        ]),
      );
      return csvResponse(csv, `it-kms-audit-${stamp}.csv`);
    }

    return Response.json({ success: false, message: "ไม่รองรับประเภทรายงานที่ระบุ" }, { status: 400 });
  } catch (error) {
    console.error("GET /api/reports/export error:", error);
    return Response.json({ success: false, message: "ส่งออกรายงานไม่สำเร็จ" }, { status: 500 });
  }
}
