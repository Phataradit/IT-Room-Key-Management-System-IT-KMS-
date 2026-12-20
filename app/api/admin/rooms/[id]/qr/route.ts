import { randomBytes } from "node:crypto";
import { UserRole } from "@prisma/client";
import { z, ZodError } from "zod";
import { getApiUser } from "@/lib/auth/api-user";
import { auditRequest, getRouteId, unauthorizedResponse } from "@/lib/borrowings/http";
import { prisma } from "@/lib/db/prisma";

type RouteContext = { params: Promise<{ id: string }> };

const qrActionSchema = z.object({
  action: z.enum(["regenerate", "revoke"]),
});

export async function POST(request: Request, context: RouteContext) {
  try {
    const actor = await getApiUser();
    if (!actor) return unauthorizedResponse();
    if (actor.role !== UserRole.ADMIN && actor.role !== UserRole.TEACHER) {
      return Response.json(
        { success: false, message: "เฉพาะครูหรือผู้ดูแลระบบเท่านั้นที่จัดการ QR Code ได้" },
        { status: 403 },
      );
    }

    const roomId = await getRouteId(context);
    const { action } = qrActionSchema.parse(await request.json());
    const meta = auditRequest(request);

    const existing = await prisma.room.findFirst({
      where: { id: roomId, deletedAt: null },
      select: { id: true, roomCode: true, qrVersion: true, qrRevokedAt: true },
    });
    if (!existing) {
      return Response.json({ success: false, message: "ไม่พบห้องที่ระบุ" }, { status: 404 });
    }

    const now = new Date();
    const updated = await prisma.$transaction(async (tx) => {
      const room = await tx.room.update({
        where: { id: roomId },
        data:
          action === "regenerate"
            ? {
                qrToken: randomBytes(32).toString("base64url"),
                qrVersion: { increment: 1 },
                qrGeneratedAt: now,
                qrRevokedAt: null,
              }
            : {
                qrRevokedAt: now,
              },
        select: {
          id: true,
          roomCode: true,
          qrToken: true,
          qrVersion: true,
          qrGeneratedAt: true,
          qrRevokedAt: true,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: action === "regenerate" ? "ROOM_QR_REGENERATE" : "ROOM_QR_REVOKE",
          entity: "ROOM",
          entityId: roomId,
          oldValue: {
            qrVersion: existing.qrVersion,
            qrRevokedAt: existing.qrRevokedAt?.toISOString() ?? null,
          },
          newValue: {
            qrVersion: room.qrVersion,
            qrGeneratedAt: room.qrGeneratedAt?.toISOString() ?? null,
            qrRevokedAt: room.qrRevokedAt?.toISOString() ?? null,
          },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
      });

      return room;
    });

    return Response.json({
      success: true,
      message: action === "regenerate" ? "ออก QR Code ใหม่เรียบร้อยแล้ว" : "เพิกถอน QR Code เรียบร้อยแล้ว",
      data: {
        ...updated,
        qrGeneratedAt: updated.qrGeneratedAt ? updated.qrGeneratedAt.toISOString() : null,
        qrRevokedAt: updated.qrRevokedAt ? updated.qrRevokedAt.toISOString() : null,
      },
    });
  } catch (error) {
    if (error instanceof ZodError) {
      return Response.json({ success: false, message: "คำสั่ง QR Code ไม่ถูกต้อง" }, { status: 422 });
    }
    console.error("POST /api/admin/rooms/[id]/qr error:", error);
    return Response.json({ success: false, message: "ไม่สามารถดำเนินการกับ QR Code ได้" }, { status: 500 });
  }
}
