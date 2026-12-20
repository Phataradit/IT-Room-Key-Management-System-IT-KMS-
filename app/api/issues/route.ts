import { randomBytes } from "node:crypto";
import {
  IssueSeverity,
  IssueStatus,
  NotificationPriority,
  NotificationType,
  RoomStatus,
  UserRole,
  type Prisma,
} from "@prisma/client";
import { ZodError } from "zod";
import { getApiUser } from "@/lib/auth/api-user";
import { auditRequest, unauthorizedResponse } from "@/lib/borrowings/http";
import { prisma } from "@/lib/db/prisma";
import { createIssueSchema } from "@/lib/issues/schemas";
import { dispatchExternalNotification } from "@/lib/notifications/dispatcher";
import { bangkokDateStamp } from "@/lib/room-timetable/time.mjs";

export async function GET(request: Request) {
  try {
    const actor = await getApiUser();
    if (!actor) return unauthorizedResponse();

    const params = new URL(request.url).searchParams;
    const status = params.get("status");
    const severity = params.get("severity");
    const roomId = params.get("roomId");
    const isStaff = actor.role === UserRole.ADMIN || actor.role === UserRole.TEACHER;

    const where: Prisma.RoomIssueWhereInput = {
      ...(isStaff ? {} : { reportedById: actor.id }),
      ...(roomId ? { roomId } : {}),
      ...(status && Object.values(IssueStatus).includes(status as IssueStatus)
        ? { status: status as IssueStatus }
        : {}),
      ...(severity && Object.values(IssueSeverity).includes(severity as IssueSeverity)
        ? { severity: severity as IssueSeverity }
        : {}),
    };

    const issues = await prisma.roomIssue.findMany({
      where,
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      take: 300,
      include: {
        room: { select: { id: true, roomCode: true, roomName: true, status: true } },
        reportedBy: { select: { id: true, firstName: true, lastName: true, role: true } },
        assignedTo: { select: { id: true, firstName: true, lastName: true } },
        booking: { select: { id: true, bookingNo: true } },
      },
    });

    return Response.json({ success: true, data: issues });
  } catch (error) {
    console.error("GET /api/issues error:", error);
    return Response.json({ success: false, message: "ไม่สามารถโหลดรายการแจ้งปัญหาได้" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const actor = await getApiUser();
    if (!actor) return unauthorizedResponse();

    const payload = createIssueSchema.parse(await request.json());
    const meta = auditRequest(request);
    const isStaff = actor.role === UserRole.ADMIN || actor.role === UserRole.TEACHER;
    const shouldSetMaintenance = Boolean(payload.setRoomMaintenance && isStaff);

    const result = await prisma.$transaction(async (tx) => {
      const room = await tx.room.findFirst({
        where: { id: payload.roomId, deletedAt: null },
        select: { id: true, roomCode: true, roomName: true, status: true },
      });
      if (!room) {
        return { error: Response.json({ success: false, message: "ไม่พบห้องที่ระบุ" }, { status: 404 }) };
      }

      if (payload.bookingId) {
        const booking = await tx.roomBooking.findUnique({
          where: { id: payload.bookingId },
          select: { id: true, roomId: true },
        });
        if (!booking || booking.roomId !== room.id) {
          return {
            error: Response.json({ success: false, message: "รายการจองไม่ตรงกับห้องที่ระบุ" }, { status: 422 }),
          };
        }
      }

      const issueNo = `ISS-${bangkokDateStamp(new Date())}-${randomBytes(2).toString("hex").toUpperCase()}`;
      const issue = await tx.roomIssue.create({
        data: {
          issueNo,
          roomId: room.id,
          bookingId: payload.bookingId ?? null,
          reportedById: actor.id,
          title: payload.title,
          description: payload.description,
          category: payload.category,
          severity: payload.severity,
          status: IssueStatus.OPEN,
        },
        include: {
          room: { select: { id: true, roomCode: true, roomName: true, status: true } },
          reportedBy: { select: { id: true, firstName: true, lastName: true, role: true } },
          assignedTo: { select: { id: true, firstName: true, lastName: true } },
          booking: { select: { id: true, bookingNo: true } },
        },
      });

      if (shouldSetMaintenance && room.status === RoomStatus.AVAILABLE) {
        await tx.room.update({
          where: { id: room.id },
          data: { status: RoomStatus.MAINTENANCE },
        });
        issue.room.status = RoomStatus.MAINTENANCE;
      }

      const admins = await tx.user.findMany({
        where: { role: UserRole.ADMIN, status: "ACTIVE", deletedAt: null },
        select: { id: true },
      });
      const priority =
        payload.severity === IssueSeverity.CRITICAL
          ? NotificationPriority.CRITICAL
          : payload.severity === IssueSeverity.HIGH
            ? NotificationPriority.WARNING
            : NotificationPriority.NORMAL;

      if (admins.length > 0) {
        await tx.notification.createMany({
          data: admins.map((admin) => ({
            userId: admin.id,
            type: NotificationType.SYSTEM,
            priority,
            title: `แจ้งปัญหาห้อง ${room.roomCode}: ${payload.title}`,
            message: `${issueNo} · ${payload.description.slice(0, 140)}`,
            referenceId: issue.id,
            actionUrl: "/issues",
          })),
        });
      }

      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: "ROOM_ISSUE_CREATE",
          entity: "ROOM_ISSUE",
          entityId: issue.id,
          newValue: {
            issueNo,
            roomCode: room.roomCode,
            title: payload.title,
            category: payload.category,
            severity: payload.severity,
            setRoomMaintenance: shouldSetMaintenance,
          },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
      });

      return { issue, adminIds: admins.map((a) => a.id), roomCode: room.roomCode };
    });

    if ("error" in result) return result.error;

    void dispatchExternalNotification({
      title: `แจ้งปัญหาห้อง ${result.roomCode}: ${payload.title}`,
      message: `${result.issue.issueNo} (${payload.severity}) โดย ${result.issue.reportedBy.firstName} ${result.issue.reportedBy.lastName}\n${payload.description.slice(0, 300)}`,
      priority:
        payload.severity === IssueSeverity.CRITICAL
          ? "CRITICAL"
          : payload.severity === IssueSeverity.HIGH
            ? "WARNING"
            : "NORMAL",
      actionUrl: "/issues",
      userIds: result.adminIds,
    });

    return Response.json({ success: true, message: "ส่งรายงานปัญหาเรียบร้อยแล้ว", data: result.issue }, { status: 201 });
  } catch (error) {
    if (error instanceof ZodError) {
      return Response.json(
        { success: false, message: error.issues[0]?.message ?? "ข้อมูลการแจ้งปัญหาไม่ถูกต้อง", errors: error.issues },
        { status: 422 },
      );
    }
    console.error("POST /api/issues error:", error);
    return Response.json({ success: false, message: "ไม่สามารถส่งรายงานปัญหาได้" }, { status: 500 });
  }
}
