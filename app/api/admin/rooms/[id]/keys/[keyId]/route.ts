import { KeyStatus, UserRole } from "@prisma/client";
import { ZodError } from "zod";
import { getApiUser } from "@/lib/auth/api-user";
import { auditRequest, unauthorizedResponse } from "@/lib/borrowings/http";
import { prisma } from "@/lib/db/prisma";
import { updateRoomKeySchema } from "@/lib/rooms/schemas";

type RouteContext = { params: Promise<{ id: string; keyId: string }> };

function forbidden() {
  return Response.json({ success: false, message: "เฉพาะผู้ดูแลระบบเท่านั้นที่จัดการกุญแจได้" }, { status: 403 });
}

export async function PUT(request: Request, context: RouteContext) {
  try {
    const actor = await getApiUser();
    if (!actor) return unauthorizedResponse();
    if (actor.role !== UserRole.ADMIN) return forbidden();

    const { id: roomId, keyId } = await context.params;
    const payload = updateRoomKeySchema.parse(await request.json());
    const meta = auditRequest(request);

    const existing = await prisma.roomKey.findFirst({ where: { id: keyId, roomId } });
    if (!existing) {
      return Response.json({ success: false, message: "ไม่พบกุญแจที่ระบุ" }, { status: 404 });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const key = await tx.roomKey.update({
        where: { id: keyId },
        data: {
          ...(payload.keyName !== undefined ? { keyName: payload.keyName } : {}),
          ...(payload.status !== undefined ? { status: payload.status } : {}),
          ...(payload.condition !== undefined ? { condition: payload.condition } : {}),
        },
      });
      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: "ROOM_KEY_UPDATE",
          entity: "ROOM_KEY",
          entityId: keyId,
          oldValue: {
            keyName: existing.keyName,
            status: existing.status,
            condition: existing.condition,
          },
          newValue: {
            keyName: key.keyName,
            status: key.status,
            condition: key.condition,
          },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
      });
      return key;
    });

    return Response.json({ success: true, message: "อัปเดตข้อมูลกุญแจสำเร็จ", data: updated });
  } catch (error) {
    if (error instanceof ZodError) {
      return Response.json(
        { success: false, message: error.issues[0]?.message ?? "ข้อมูลกุญแจไม่ถูกต้อง", errors: error.issues },
        { status: 422 },
      );
    }
    console.error("PUT /api/admin/rooms/[id]/keys/[keyId] error:", error);
    return Response.json({ success: false, message: "ไม่สามารถอัปเดตข้อมูลกุญแจได้" }, { status: 500 });
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const actor = await getApiUser();
    if (!actor) return unauthorizedResponse();
    if (actor.role !== UserRole.ADMIN) return forbidden();

    const { id: roomId, keyId } = await context.params;
    const meta = auditRequest(request);

    const existing = await prisma.roomKey.findFirst({
      where: { id: keyId, roomId },
      include: { _count: { select: { borrowItems: true } } },
    });
    if (!existing) {
      return Response.json({ success: false, message: "ไม่พบกุญแจที่ระบุ" }, { status: 404 });
    }

    if (existing._count.borrowItems > 0) {
      const disabled = await prisma.$transaction(async (tx) => {
        const key = await tx.roomKey.update({
          where: { id: keyId },
          data: { status: KeyStatus.DISABLED },
        });
        await tx.auditLog.create({
          data: {
            userId: actor.id,
            action: "ROOM_KEY_DISABLE",
            entity: "ROOM_KEY",
            entityId: keyId,
            oldValue: { status: existing.status },
            newValue: { status: KeyStatus.DISABLED, reason: "referenced_by_borrow_items" },
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
          },
        });
        return key;
      });
      return Response.json({
        success: true,
        message: "กุญแจนี้มีประวัติการยืม ระบบจึงเปลี่ยนสถานะเป็นปิดใช้งานแทนการลบ",
        data: disabled,
      });
    }

    await prisma.$transaction(async (tx) => {
      await tx.roomKey.delete({ where: { id: keyId } });
      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: "ROOM_KEY_DELETE",
          entity: "ROOM_KEY",
          entityId: keyId,
          oldValue: { keyCode: existing.keyCode, keyName: existing.keyName, status: existing.status },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
      });
    });

    return Response.json({ success: true, message: "ลบกุญแจเรียบร้อยแล้ว" });
  } catch (error) {
    console.error("DELETE /api/admin/rooms/[id]/keys/[keyId] error:", error);
    return Response.json({ success: false, message: "ไม่สามารถลบกุญแจได้" }, { status: 500 });
  }
}
