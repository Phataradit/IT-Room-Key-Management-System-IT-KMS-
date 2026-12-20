import { randomBytes } from "node:crypto";
import { BookingStatus, BorrowStatus, Prisma, UserRole } from "@prisma/client";
import { ZodError } from "zod";
import { getApiUser } from "@/lib/auth/api-user";
import { auditRequest, unauthorizedResponse } from "@/lib/borrowings/http";
import { prisma } from "@/lib/db/prisma";
import { createRoomSchema } from "@/lib/rooms/schemas";

function forbidden(message = "ไม่มีสิทธิ์จัดการข้อมูลห้อง") {
  return Response.json({ success: false, message }, { status: 403 });
}

export async function GET() {
  try {
    const actor = await getApiUser();
    if (!actor) return unauthorizedResponse();
    if (actor.role !== UserRole.ADMIN && actor.role !== UserRole.TEACHER) {
      return forbidden("ไม่มีสิทธิ์ดูข้อมูลจัดการห้อง");
    }

    const rooms = await prisma.room.findMany({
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
    });

    return Response.json({ success: true, data: rooms });
  } catch (error) {
    console.error("GET /api/admin/rooms error:", error);
    return Response.json({ success: false, message: "ไม่สามารถโหลดข้อมูลห้องได้" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const actor = await getApiUser();
    if (!actor) return unauthorizedResponse();
    if (actor.role !== UserRole.ADMIN) return forbidden("เฉพาะผู้ดูแลระบบเท่านั้นที่เพิ่มห้องได้");

    const payload = createRoomSchema.parse(await request.json());
    const meta = auditRequest(request);
    const uniqueTeacherIds = Array.from(new Set(payload.teacherIds));

    if (uniqueTeacherIds.length > 0) {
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

    const now = new Date();
    const room = await prisma.$transaction(async (tx) => {
      const created = await tx.room.create({
        data: {
          roomCode: payload.roomCode,
          roomName: payload.roomName,
          building: payload.building,
          floor: payload.floor,
          roomType: payload.roomType,
          capacity: payload.capacity ?? null,
          description: payload.description || null,
          status: payload.status,
          qrToken: randomBytes(32).toString("base64url"),
          qrVersion: 1,
          qrGeneratedAt: now,
          teachers: uniqueTeacherIds.length
            ? {
                createMany: {
                  data: uniqueTeacherIds.map((teacherId) => ({ teacherId })),
                },
              }
            : undefined,
        },
        include: {
          keys: true,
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
          action: "ROOM_CREATE",
          entity: "ROOM",
          entityId: created.id,
          newValue: {
            roomCode: created.roomCode,
            roomName: created.roomName,
            building: created.building,
            floor: created.floor,
            roomType: created.roomType,
            status: created.status,
            teacherIds: uniqueTeacherIds,
          },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
      });

      return created;
    });

    return Response.json({ success: true, message: "เพิ่มห้องสำเร็จ", data: room }, { status: 201 });
  } catch (error) {
    if (error instanceof ZodError) {
      return Response.json(
        {
          success: false,
          message: error.issues[0]?.message ?? "ข้อมูลห้องไม่ถูกต้อง",
          errors: error.issues,
        },
        { status: 422 },
      );
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return Response.json({ success: false, message: "รหัสห้องนี้มีอยู่ในระบบแล้ว" }, { status: 409 });
    }
    console.error("POST /api/admin/rooms error:", error);
    return Response.json({ success: false, message: "ไม่สามารถเพิ่มห้องได้" }, { status: 500 });
  }
}
