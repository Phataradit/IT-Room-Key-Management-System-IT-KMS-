import { IssueStatus, NotificationType, RoomStatus, UserRole } from "@prisma/client";
import { ZodError } from "zod";
import { getApiUser } from "@/lib/auth/api-user";
import { auditRequest, getRouteId, unauthorizedResponse } from "@/lib/borrowings/http";
import { prisma } from "@/lib/db/prisma";
import { updateIssueSchema } from "@/lib/issues/schemas";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    const actor = await getApiUser();
    if (!actor) return unauthorizedResponse();

    const id = await getRouteId(context);
    const issue = await prisma.roomIssue.findUnique({
      where: { id },
      include: {
        room: { select: { id: true, roomCode: true, roomName: true, status: true } },
        reportedBy: { select: { id: true, firstName: true, lastName: true, role: true } },
        assignedTo: { select: { id: true, firstName: true, lastName: true } },
        booking: { select: { id: true, bookingNo: true } },
      },
    });
    if (!issue) {
      return Response.json({ success: false, message: "ไม่พบรายการแจ้งปัญหา" }, { status: 404 });
    }
    if (
      actor.role === UserRole.STUDENT
      && issue.reportedById !== actor.id
    ) {
      return Response.json({ success: false, message: "ไม่มีสิทธิ์ดูรายการนี้" }, { status: 403 });
    }
    return Response.json({ success: true, data: issue });
  } catch (error) {
    console.error("GET /api/issues/[id] error:", error);
    return Response.json({ success: false, message: "ไม่สามารถโหลดข้อมูลได้" }, { status: 500 });
  }
}

export async function PUT(request: Request, context: RouteContext) {
  try {
    const actor = await getApiUser();
    if (!actor) return unauthorizedResponse();
    if (actor.role !== UserRole.ADMIN && actor.role !== UserRole.TEACHER) {
      return Response.json({ success: false, message: "เฉพาะครูหรือผู้ดูแลระบบเท่านั้นที่อัปเดตสถานะได้" }, { status: 403 });
    }

    const id = await getRouteId(context);
    const payload = updateIssueSchema.parse(await request.json());
    const meta = auditRequest(request);

    const existing = await prisma.roomIssue.findUnique({
      where: { id },
      include: { room: { select: { id: true, roomCode: true, status: true } } },
    });
    if (!existing) {
      return Response.json({ success: false, message: "ไม่พบรายการแจ้งปัญหา" }, { status: 404 });
    }

    const nextStatus = payload.status ?? existing.status;
    const isResolving =
      (nextStatus === IssueStatus.RESOLVED || nextStatus === IssueStatus.CLOSED)
      && existing.status !== IssueStatus.RESOLVED
      && existing.status !== IssueStatus.CLOSED;

    const updated = await prisma.$transaction(async (tx) => {
      const issue = await tx.roomIssue.update({
        where: { id },
        data: {
          ...(payload.status !== undefined ? { status: payload.status } : {}),
          ...(payload.severity !== undefined ? { severity: payload.severity } : {}),
          ...(payload.assignedToId !== undefined ? { assignedToId: payload.assignedToId } : {}),
          ...(payload.resolutionNote !== undefined ? { resolutionNote: payload.resolutionNote || null } : {}),
          ...(isResolving ? { resolvedAt: new Date() } : {}),
          ...(nextStatus === IssueStatus.OPEN || nextStatus === IssueStatus.IN_PROGRESS ? { resolvedAt: null } : {}),
        },
        include: {
          room: { select: { id: true, roomCode: true, roomName: true, status: true } },
          reportedBy: { select: { id: true, firstName: true, lastName: true, role: true } },
          assignedTo: { select: { id: true, firstName: true, lastName: true } },
          booking: { select: { id: true, bookingNo: true } },
        },
      });

      if (
        payload.restoreRoomAvailable
        && (nextStatus === IssueStatus.RESOLVED || nextStatus === IssueStatus.CLOSED)
        && existing.room.status === RoomStatus.MAINTENANCE
      ) {
        const remainingOpen = await tx.roomIssue.count({
          where: {
            roomId: existing.roomId,
            id: { not: id },
            status: { in: [IssueStatus.OPEN, IssueStatus.IN_PROGRESS] },
          },
        });
        if (remainingOpen === 0) {
          await tx.room.update({
            where: { id: existing.roomId },
            data: { status: RoomStatus.AVAILABLE },
          });
          issue.room.status = RoomStatus.AVAILABLE;
        }
      }

      if (payload.status && payload.status !== existing.status) {
        await tx.notification.create({
          data: {
            userId: existing.reportedById,
            type: NotificationType.SYSTEM,
            title: `อัปเดตสถานะปัญหาห้อง ${existing.room.roomCode}`,
            message: `${existing.issueNo} เปลี่ยนสถานะเป็น ${payload.status}${payload.resolutionNote ? ` · ${payload.resolutionNote}` : ""}`,
            referenceId: issue.id,
            actionUrl: "/issues",
          },
        });
      }

      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: "ROOM_ISSUE_UPDATE",
          entity: "ROOM_ISSUE",
          entityId: id,
          oldValue: { status: existing.status, severity: existing.severity },
          newValue: {
            status: issue.status,
            severity: issue.severity,
            resolutionNote: issue.resolutionNote,
            roomStatus: issue.room.status,
          },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
      });

      return issue;
    });

    return Response.json({ success: true, message: "อัปเดตรายการปัญหาสำเร็จ", data: updated });
  } catch (error) {
    if (error instanceof ZodError) {
      return Response.json({ success: false, message: error.issues[0]?.message ?? "ข้อมูลไม่ถูกต้อง" }, { status: 422 });
    }
    console.error("PUT /api/issues/[id] error:", error);
    return Response.json({ success: false, message: "ไม่สามารถอัปเดตรายการได้" }, { status: 500 });
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const actor = await getApiUser();
    if (!actor) return unauthorizedResponse();
    if (actor.role !== UserRole.ADMIN) {
      return Response.json({ success: false, message: "เฉพาะผู้ดูแลระบบเท่านั้นที่ลบรายการได้" }, { status: 403 });
    }

    const id = await getRouteId(context);
    const meta = auditRequest(request);
    const existing = await prisma.roomIssue.findUnique({ where: { id }, select: { id: true, issueNo: true, title: true } });
    if (!existing) {
      return Response.json({ success: false, message: "ไม่พบรายการแจ้งปัญหา" }, { status: 404 });
    }

    await prisma.$transaction(async (tx) => {
      await tx.roomIssue.delete({ where: { id } });
      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: "ROOM_ISSUE_DELETE",
          entity: "ROOM_ISSUE",
          entityId: id,
          oldValue: existing,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
      });
    });

    return Response.json({ success: true, message: "ลบรายการแจ้งปัญหาแล้ว" });
  } catch (error) {
    console.error("DELETE /api/issues/[id] error:", error);
    return Response.json({ success: false, message: "ไม่สามารถลบรายการได้" }, { status: 500 });
  }
}
