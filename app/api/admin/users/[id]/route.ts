import { Prisma, UserRole, UserStatus } from "@prisma/client";
import { getApiUser } from "@/lib/auth/api-user";
import {
  ADMIN_USER_AUDIT_ACTIONS,
  extractRequestMeta,
  recordAuthAuditEvent,
} from "@/lib/audit/auth-events";
import { prisma } from "@/lib/db/prisma";
import { adminUpdateUserSchema, mapPrismaUniqueConflict } from "@/lib/users/schemas";

const safeUserSelect = {
  id: true,
  username: true,
  email: true,
  prefix: true,
  firstName: true,
  lastName: true,
  studentId: true,
  employeeId: true,
  phone: true,
  role: true,
  department: true,
  classRoom: true,
  status: true,
  mustChangePassword: true,
  passwordChangedAt: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

class AdminUserError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const actor = await getApiUser();
  if (!actor) {
    return Response.json({ success: false, message: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
  }
  if (actor.role !== UserRole.ADMIN) {
    return Response.json({ success: false, message: "ไม่มีสิทธิ์ดูข้อมูลผู้ใช้" }, { status: 403 });
  }

  const { id } = await context.params;
  const user = await prisma.user.findFirst({
    where: { id, deletedAt: null },
    select: safeUserSelect,
  });

  if (!user) {
    return Response.json({ success: false, message: "ไม่พบบัญชีผู้ใช้" }, { status: 404 });
  }

  return Response.json({ success: true, data: user });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const actor = await getApiUser();
  if (!actor) {
    return Response.json({ success: false, message: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
  }
  if (actor.role !== UserRole.ADMIN) {
    return Response.json({ success: false, message: "ไม่มีสิทธิ์แก้ไขข้อมูลผู้ใช้" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ success: false, message: "รูปแบบข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }

  const parsed = adminUpdateUserSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      {
        success: false,
        message: parsed.error.issues[0]?.message ?? "ข้อมูลผู้ใช้ไม่ถูกต้อง",
        errors: parsed.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      },
      { status: 422 },
    );
  }

  const { id } = await context.params;
  const updates = parsed.data;

  try {
    const { updatedUser, previousStatus, previousRole } = await prisma.$transaction(
      async (tx) => {
        const target = await tx.user.findFirst({
          where: { id, deletedAt: null },
          select: { id: true, role: true, status: true, username: true },
        });
        if (!target) {
          throw new AdminUserError("ไม่พบบัญชีผู้ใช้", 404);
        }

        const nextRole = updates.role ?? target.role;
        const nextStatus = updates.status ?? target.status;

        if (target.id === actor.id) {
          if (nextStatus !== UserStatus.ACTIVE) {
            throw new AdminUserError("ไม่สามารถระงับหรือปิดใช้งานบัญชีของตนเองได้", 400);
          }
          if (nextRole !== UserRole.ADMIN) {
            throw new AdminUserError("ไม่สามารถลดสิทธิ์ผู้ดูแลระบบของตนเองได้", 400);
          }
        }

        const wasActiveAdmin =
          target.role === UserRole.ADMIN && target.status === UserStatus.ACTIVE;
        const staysActiveAdmin =
          nextRole === UserRole.ADMIN && nextStatus === UserStatus.ACTIVE;

        if (wasActiveAdmin && !staysActiveAdmin) {
          const activeAdminCount = await tx.user.count({
            where: {
              role: UserRole.ADMIN,
              status: UserStatus.ACTIVE,
              deletedAt: null,
            },
          });
          if (activeAdminCount <= 1) {
            throw new AdminUserError(
              "ไม่สามารถระงับหรือลดสิทธิ์ผู้ดูแลระบบคนสุดท้ายได้",
              409,
            );
          }
        }

        const saved = await tx.user.update({
          where: { id: target.id },
          data: updates,
          select: safeUserSelect,
        });

        const shouldRevokeSessions =
          nextStatus !== UserStatus.ACTIVE || nextRole !== target.role;
        if (shouldRevokeSessions) {
          await tx.authSession.updateMany({
            where: { userId: target.id, revokedAt: null },
            data: { revokedAt: new Date() },
          });
        }

        return {
          updatedUser: saved,
          previousStatus: target.status,
          previousRole: target.role,
        };
      },
    );

    const statusChanged = updatedUser.status !== previousStatus;
    await recordAuthAuditEvent({
      action: statusChanged
        ? ADMIN_USER_AUDIT_ACTIONS.USER_STATUS_CHANGED
        : ADMIN_USER_AUDIT_ACTIONS.USER_UPDATED,
      userId: actor.id,
      entityId: updatedUser.id,
      newValue: {
        targetUsername: updatedUser.username,
        previousStatus,
        nextStatus: updatedUser.status,
        previousRole,
        nextRole: updatedUser.role,
      },
      ...extractRequestMeta(request.headers),
    });

    return Response.json({ success: true, data: updatedUser });
  } catch (error) {
    if (error instanceof AdminUserError) {
      return Response.json({ success: false, message: error.message }, { status: error.status });
    }
    const conflict = mapPrismaUniqueConflict(error);
    if (conflict) {
      return Response.json(
        { success: false, message: conflict.message, errors: [conflict] },
        { status: 409 },
      );
    }

    console.error("Admin update user error:", error);
    return Response.json(
      { success: false, message: "ไม่สามารถแก้ไขข้อมูลผู้ใช้ได้" },
      { status: 500 },
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const actor = await getApiUser();
  if (!actor) {
    return Response.json({ success: false, message: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
  }
  if (actor.role !== UserRole.ADMIN) {
    return Response.json({ success: false, message: "ไม่มีสิทธิ์ลบบัญชีผู้ใช้" }, { status: 403 });
  }

  const { id } = await context.params;

  try {
    const deletedTarget = await prisma.$transaction(async (tx) => {
      const target = await tx.user.findFirst({
        where: { id, deletedAt: null },
        select: { id: true, role: true, status: true, username: true },
      });
      if (!target) {
        throw new AdminUserError("ไม่พบบัญชีผู้ใช้", 404);
      }

      if (target.id === actor.id) {
        throw new AdminUserError("ไม่สามารถลบบัญชีของตนเองได้", 400);
      }

      if (target.role === UserRole.ADMIN && target.status === UserStatus.ACTIVE) {
        const activeAdminCount = await tx.user.count({
          where: {
            role: UserRole.ADMIN,
            status: UserStatus.ACTIVE,
            deletedAt: null,
          },
        });
        if (activeAdminCount <= 1) {
          throw new AdminUserError("ไม่สามารถลบผู้ดูแลระบบคนสุดท้ายได้", 409);
        }
      }

      await tx.user.update({
        where: { id: target.id },
        data: {
          deletedAt: new Date(),
          status: UserStatus.INACTIVE,
        },
      });

      await tx.authSession.updateMany({
        where: { userId: target.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      return target;
    });

    await recordAuthAuditEvent({
      action: ADMIN_USER_AUDIT_ACTIONS.USER_DELETED,
      userId: actor.id,
      entityId: deletedTarget.id,
      newValue: { deletedUsername: deletedTarget.username },
      ...extractRequestMeta(request.headers),
    });

    return Response.json({ success: true });
  } catch (error) {
    if (error instanceof AdminUserError) {
      return Response.json({ success: false, message: error.message }, { status: error.status });
    }
    console.error("Admin delete user error:", error);
    return Response.json(
      { success: false, message: "ไม่สามารถลบบัญชีผู้ใช้ได้" },
      { status: 500 },
    );
  }
}
