import "server-only";
import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/db/prisma";

export async function ensureActiveRoomsHaveQrTokens() {
  const missing = await prisma.room.findMany({
    where: { deletedAt: null, qrToken: null },
    select: { id: true },
  });

  if (missing.length > 0) {
    const now = new Date();
    await prisma.$transaction(
      missing.map((room) =>
        prisma.room.update({
          where: { id: room.id },
          data: {
            qrToken: randomBytes(32).toString("base64url"),
            qrGeneratedAt: now,
            qrRevokedAt: null,
          },
        }),
      ),
    );
  }

  return prisma.room.findMany({
    where: { deletedAt: null },
    orderBy: [{ building: "asc" }, { floor: "asc" }, { roomCode: "asc" }],
    select: {
      id: true,
      roomCode: true,
      roomName: true,
      building: true,
      floor: true,
      roomType: true,
      status: true,
      qrToken: true,
      qrVersion: true,
      qrGeneratedAt: true,
      qrRevokedAt: true,
    },
  });
}
