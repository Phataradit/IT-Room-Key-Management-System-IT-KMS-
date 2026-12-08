import bcrypt from "bcryptjs";
import { getServerSession } from "next-auth";
import { z } from "zod";
import { AUTH_AUDIT_ACTIONS, extractRequestMeta, recordAuthAuditEvent } from "@/lib/audit/auth-events";
import { getApiUser } from "@/lib/auth/api-user";
import { authOptions } from "@/lib/auth/options";
import { PASSWORD_MAX_LENGTH, validateNewPassword } from "@/lib/auth/password-policy.mjs";
import { prisma } from "@/lib/db/prisma";

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "กรุณากรอกรหัสผ่านปัจจุบัน").max(PASSWORD_MAX_LENGTH),
    newPassword: z.string().min(1, "กรุณากรอกรหัสผ่านใหม่").max(PASSWORD_MAX_LENGTH),
    confirmPassword: z.string().min(1, "กรุณายืนยันรหัสผ่านใหม่").max(PASSWORD_MAX_LENGTH),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "ยืนยันรหัสผ่านใหม่ไม่ตรงกัน",
  });

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  const actor = await getApiUser({ allowPasswordChangeRequired: true });
  if (!actor) {
    return Response.json({ success: false, message: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ success: false, message: "รูปแบบข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }

  const parsed = changePasswordSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? "ข้อมูลที่ส่งมาไม่ถูกต้อง";
    return Response.json(
      {
        success: false,
        message: firstIssue,
        errors: parsed.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      },
      { status: 422 },
    );
  }

  const { currentPassword, newPassword } = parsed.data;

  const dbUser = await prisma.user.findFirst({
    where: { id: actor.id, status: "ACTIVE", deletedAt: null },
    select: {
      id: true,
      passwordHash: true,
      username: true,
      studentId: true,
      employeeId: true,
      mustChangePassword: true,
      role: true,
    },
  });

  if (!dbUser) {
    return Response.json({ success: false, message: "ไม่พบบัญชีผู้ใช้" }, { status: 404 });
  }

  const matches = await bcrypt.compare(currentPassword, dbUser.passwordHash);
  if (!matches) {
    return Response.json(
      { success: false, message: "รหัสผ่านปัจจุบันไม่ถูกต้อง" },
      { status: 400 },
    );
  }

  const policyCheck = validateNewPassword(newPassword, {
    username: dbUser.username,
    studentId: dbUser.studentId,
    employeeId: dbUser.employeeId,
    currentPassword,
  });

  if (!policyCheck.valid) {
    return Response.json(
      {
        success: false,
        message: policyCheck.errors[0] ?? "รหัสผ่านใหม่ไม่ผ่านเงื่อนไขความปลอดภัย",
        errors: policyCheck.errors,
      },
      { status: 422 },
    );
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);
  const currentSessionId = session?.user?.sessionId;

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: dbUser.id },
      data: {
        passwordHash,
        mustChangePassword: false,
        passwordChangedAt: new Date(),
      },
    });

    await tx.authSession.updateMany({
      where: {
        userId: dbUser.id,
        revokedAt: null,
        ...(currentSessionId ? { id: { not: currentSessionId } } : {}),
      },
      data: { revokedAt: new Date() },
    });
  });

  await recordAuthAuditEvent({
    action: AUTH_AUDIT_ACTIONS.PASSWORD_CHANGED,
    userId: dbUser.id,
    entityId: dbUser.id,
    newValue: { forced: dbUser.mustChangePassword },
    ...extractRequestMeta(request.headers),
  });

  return Response.json({
    success: true,
    data: {
      redirectTo: dbUser.role === "ADMIN" ? "/admin/dashboard" : "/dashboard",
    },
  });
}
