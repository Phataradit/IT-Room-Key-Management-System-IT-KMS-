import { BookingStatus, BorrowStatus, Prisma, UserRole } from "@prisma/client";
import { ZodError } from "zod";
import { getApiUser } from "@/lib/auth/api-user";
import { auditRequest, getRouteId, unauthorizedResponse } from "@/lib/borrowings/http";
import { prisma } from "@/lib/db/prisma";
import { updateRoomSchema } from "@/lib/rooms/schemas";

type RouteContext = { params: Promise<{ id: string }> };

function forbidden(message = "เฉพาะผู้ดูแลระบบเท่านั้นที่แก้ไขข้อมูลห้องได้") {
  return Response.json({ success: false, message }, { status: 403 });
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const actor = await getApiUser();
    if (!actor) return unauthorizedResponse();
    if (actor.role !== UserRole.ADMIN && actor.role !== UserRole.TEACHER) {
      return forbidden("ไม่มีสิทธิ์ดูข้อมูลห้องนี้");
    }

    const id = await getRouteId(context);
    const room = await prisma.room.findFirst({
      where: { id, deletedAt: null },
      include: {
        keys: { orderBy: { keyCode: "asc" } },
        teachers: {
          include: {
            teacher: {
              select: { id: true, firstName: true, lastName: true, username: true, employeeId: true },
            },
          },
        },
      },
    });
    if (!room) {
      return Response.json({ success: false, message: "ไม่พบห้องที่ระบุ" }, { status: 404 });
    }

    return Response.json({ success: true, data: room });
  } catch (error) {
    console.error("GET /api/admin/rooms/[id] error:", error);
    return Response.json({ success: false, message: "ไม่สามารถโหลดข้อมูลห้องได้" }, { status: 500 });
  }
}

export async function PUT(request: Request, context: RouteContext) {
  try {
    const actor = await getApiUser();
    if (!actor) return unauthorizedResponse();
    if (actor.role !== UserRole.ADMIN) return forbidden();

    const id = await getRouteId(context);
    const payload = updateRoomSchema.parse(await request.json());
    const meta = auditRequest(request);

    const existing = await prisma.room.findFirst({
      where: { id, deletedAt: null },
      include: { teachers: { select: { teacherId: true } } },
    });
    if (!existing) {
      return Response.json({ success: false, message: "ไม่พบห้องที่ระบุ" }, { status: 404 });
    }

    const uniqueTeacherIds = payload.teacherIds ? Array.from(new Set(payload.teacherIds)) : undefined;
    if (uniqueTeacherIds && uniqueTeacherIds.length > 0) {
      const validTeachers = await prisma.user.count({
        where: {
          id: { in: uniqueTeacherIds },
          role: { in: [UserRole.TEACHER, UserRole.ADMIN] },
          deletedAt: null,
        },
      });
      if (validTeachers !== uniqueTeacherIds.length) {
        return Response.json({ success: false, message: "พบรายชื่อครูผู้รับผิดชอบที่ไม่ถูกต้อง" }, { status: 422 });
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (uniqueTeacherIds !== undefined) {
        await tx.roomTeacher.deleteMany({ where: { roomId: id } });
        if (uniqueTeacherIds.length > 0) {
          await tx.roomTeacher.createMany({
            data: uniqueTeacherIds.map((teacherId) => ({ roomId: id, teacherId })),
          });
        }
      }

      const room = await tx.room.update({
        where: { id },
        data: {
          ...(payload.roomCode !== undefined ? { roomCode: payload.roomCode } : {}),
          ...(payload.roomName !== undefined ? { roomName: payload.roomName } : {}),
          ...(payload.building !== undefined ? { building: payload.building } : {}),
          ...(payload.floor !== undefined ? { floor: payload.floor } : {}),
          ...(payload.roomType !== undefined ? { roomType: payload.roomType } : {}),
          ...(payload.capacity !== undefined ? { capacity: payload.capacity } : {}),
          ...(payload.description !== undefined ? { description: payload.description || null } : {}),
          ...(payload.status !== undefined ? { status: payload.status } : {}),
        },
        include: {
          keys: { orderBy: { keyCode: "asc" } },
          teachers: {
            include: {
              teacher: {
                select: { id: true, firstName: true, lastName: true, username: true, employeeId: true },
              },
            },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: "ROOM_UPDATE",
          entity: "ROOM",
          entityId: room.id,
          oldValue: {
            roomCode: existing.roomCode,
            roomName: existing.roomName,
            building: existing.building,
            floor: existing.floor,
            roomType: existing.roomType,
            capacity: existing.capacity,
            description: existing.description,
            status: existing.status,
            teacherIds: existing.teachers.map((t) => t.teacherId),
          },
          newValue: {
            roomCode: room.roomCode,
            roomName: room.roomName,
            building: room.building,
            floor: room.floor,
            roomType: room.roomType,
            capacity: room.capacity,
            description: room.description,
            status: room.status,
            teacherIds: uniqueTeacherIds ?? existing.teachers.map((t) => t.teacherId),
          },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
      });

      return room;
    });

    return Response.json({ success: true, message: "อัปเดตข้อมูลห้องสำเร็จ", data: updated });
  } catch (error) {
    if (error instanceof ZodError) {
      return Response.json(
        { success: false, message: error.issues[0]?.message ?? "ข้อมูลไม่ถูกต้อง", errors: error.issues },
        { status: 422 },
      );
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return Response.json({ success: false, message: "รหัสห้องนี้มีอยู่ในระบบแล้ว" }, { status: 409 });
    }
    console.error("PUT /api/admin/rooms/[id] error:", error);
    return Response.json({ success: false, message: "ไม่สามารถอัปเดตข้อมูลห้องได้" }, { status: 500 });
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const actor = await getApiUser();
    if (!actor) return unauthorizedResponse();
    if (actor.role !== UserRole.ADMIN) return forbidden("เฉพาะผู้ดูแลระบบเท่านั้นที่ลบห้องได้");

    const id = await getRouteId(context);
    const meta = auditRequest(request);

    const existing = await prisma.room.findFirst({
      where: { id, deletedAt: null },
      select: {
        id: true,
        roomCode: true,
        roomName: true,
        status: true,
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
    });
    if (!existing) {
      return Response.json({ success: false, message: "ไม่พบห้องที่ระบุ" }, { status: 404 });
    }

    if (existing._count.bookings > 0 || existing._count.borrows > 0) {
      return Response.json(
        { success: false, message: "ไม่สามารถลบห้องที่มีรายการจองหรือการยืมที่ยังไม่เสร็จสิ้นได้" },
        { status: 409 },
      );
    }

    const now = new Date();
    await prisma.$transaction(async (tx) => {
      await tx.room.update({
        where: { id },
        data: { deletedAt: now, status: "DISABLED", qrRevokedAt: now },
      });
      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: "ROOM_DELETE",
          entity: "ROOM",
          entityId: id,
          oldValue: { roomCode: existing.roomCode, roomName: existing.roomName, status: existing.status },
          newValue: { deletedAt: now.toISOString(), status: "DISABLED" },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
      });
    });

    return Response.json({ success: true, message: "ลบห้องเรียบร้อยแล้ว" });
  } catch (error) {
    console.error("DELETE /api/admin/rooms/[id] error:", error);
    return Response.json({ success: false, message: "ไม่สามารถลบห้องได้" }, { status: 500 });
  }
}
