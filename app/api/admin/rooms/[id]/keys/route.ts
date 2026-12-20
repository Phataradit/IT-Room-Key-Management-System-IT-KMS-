import { Prisma, UserRole } from "@prisma/client";
import { ZodError } from "zod";
import { getApiUser } from "@/lib/auth/api-user";
import { auditRequest, getRouteId, unauthorizedResponse } from "@/lib/borrowings/http";
import { prisma } from "@/lib/db/prisma";
import { createRoomKeySchema } from "@/lib/rooms/schemas";

type RouteContext = { params: Promise<{ id: string }> };

function forbidden(message = "เฉพาะผู้ดูแลระบบเท่านั้นที่จัดการกุญแจได้") {
  return Response.json({ success: false, message }, { status: 403 });
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const actor = await getApiUser();
    if (!actor) return unauthorizedResponse();
    if (actor.role !== UserRole.ADMIN && actor.role !== UserRole.TEACHER) {
      return forbidden("ไม่มีสิทธิ์ดูรายการกุญแจ");
    }

    const roomId = await getRouteId(context);
    const room = await prisma.room.findFirst({ where: { id: roomId, deletedAt: null }, select: { id: true } });
    if (!room) {
      return Response.json({ success: false, message: "ไม่พบห้องที่ระบุ" }, { status: 404 });
    }

    const keys = await prisma.roomKey.findMany({
      where: { roomId },
      orderBy: { keyCode: "asc" },
      include: { _count: { select: { borrowItems: true } } },
    });

    return Response.json({ success: true, data: keys });
  } catch (error) {
    console.error("GET /api/admin/rooms/[id]/keys error:", error);
    return Response.json({ success: false, message: "ไม่สามารถโหลดรายการกุญแจได้" }, { status: 500 });
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const actor = await getApiUser();
    if (!actor) return unauthorizedResponse();
    if (actor.role !== UserRole.ADMIN) return forbidden();

    const roomId = await getRouteId(context);
    const room = await prisma.room.findFirst({ where: { id: roomId, deletedAt: null }, select: { id: true, roomCode: true } });
    if (!room) {
      return Response.json({ success: false, message: "ไม่พบห้องที่ระบุ" }, { status: 404 });
    }

    const payload = createRoomKeySchema.parse(await request.json());
    const meta = auditRequest(request);

    const key = await prisma.$transaction(async (tx) => {
      const created = await tx.roomKey.create({
        data: {
          roomId,
          keyCode: payload.keyCode,
          keyName: payload.keyName,
          status: payload.status,
          condition: payload.condition,
        },
      });
      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: "ROOM_KEY_CREATE",
          entity: "ROOM_KEY",
          entityId: created.id,
          newValue: {
            roomCode: room.roomCode,
            keyCode: created.keyCode,
            keyName: created.keyName,
            status: created.status,
            condition: created.condition,
          },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
      });
      return created;
    });

    return Response.json({ success: true, message: "เพิ่มกุญแจสำเร็จ", data: key }, { status: 201 });
  } catch (error) {
    if (error instanceof ZodError) {
      return Response.json(
        { success: false, message: error.issues[0]?.message ?? "ข้อมูลกุญแจไม่ถูกต้อง", errors: error.issues },
        { status: 422 },
      );
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return Response.json({ success: false, message: "รหัสกุญแจนี้มีอยู่ในระบบแล้ว" }, { status: 409 });
    }
    console.error("POST /api/admin/rooms/[id]/keys error:", error);
    return Response.json({ success: false, message: "ไม่สามารถเพิ่มกุญแจได้" }, { status: 500 });
  }
}
