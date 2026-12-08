import { UserRole } from "@prisma/client";
import { getApiUser } from "@/lib/auth/api-user";
import {
  ADMIN_USER_AUDIT_ACTIONS,
  extractRequestMeta,
  recordAuthAuditEvent,
} from "@/lib/audit/auth-events";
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
      { success: false, message: "ไม่มีสิทธิ์สั่งออกจากระบบ" },
      { status: 403 },
    );
  }

  const { id } = await context.params;
  const target = await prisma.user.findFirst({
    where: { id, deletedAt: null },
    select: { id: true, username: true },
  });

  if (!target) {
    return Response.json({ success: false, message: "ไม่พบบัญชีผู้ใช้" }, { status: 404 });
  }

  const result = await prisma.authSession.updateMany({
    where: { userId: target.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });

  await recordAuthAuditEvent({
    action: ADMIN_USER_AUDIT_ACTIONS.USER_SESSIONS_REVOKED,
    userId: actor.id,
    entityId: target.id,
    newValue: {
      targetUsername: target.username,
      revokedCount: result.count,
    },
    ...extractRequestMeta(request.headers),
  });

  return Response.json({
    success: true,
    data: { revokedCount: result.count },
  });
}
