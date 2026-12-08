import bcrypt from "bcryptjs";
import { UserRole } from "@prisma/client";
import { getApiUser } from "@/lib/auth/api-user";
import {
  AUTH_AUDIT_ACTIONS,
  extractRequestMeta,
  recordAuthAuditEvent,
} from "@/lib/audit/auth-events";
import { generateTemporaryPassword } from "@/lib/auth/temp-password";
import { prisma } from "@/lib/db/prisma";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const actor = await getApiUser();
  if (!actor) {
    return Response.json({ success: false, message: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
  }
  if (actor.role !== UserRole.ADMIN) {
    return Response.json(
      { success: false, message: "ไม่มีสิทธิ์รีเซ็ตรหัสผ่านผู้ใช้" },
      { status: 403 },
    );
  }

  const { id } = await context.params;
  const target = await prisma.user.findFirst({
    where: { id, deletedAt: null },
    select: { id: true, username: true, firstName: true, lastName: true },
  });

  if (!target) {
    return Response.json({ success: false, message: "ไม่พบบัญชีผู้ใช้" }, { status: 404 });
  }

  const temporaryPassword = generateTemporaryPassword(10);
  const passwordHash = await bcrypt.hash(temporaryPassword, 12);

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: target.id },
      data: {
        passwordHash,
        mustChangePassword: true,
      },
    });

    await tx.authSession.updateMany({
      where: { userId: target.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  });

  await recordAuthAuditEvent({
    action: AUTH_AUDIT_ACTIONS.PASSWORD_RESET_BY_ADMIN,
    userId: target.id,
    entityId: target.id,
    newValue: {
      resetById: actor.id,
      resetByUsername: actor.username,
    },
    ...extractRequestMeta(request.headers),
  });

  return Response.json({
    success: true,
    data: {
      userId: target.id,
      username: target.username,
      fullName: `${target.firstName} ${target.lastName}`,
      temporaryPassword,
    },
  });
}
