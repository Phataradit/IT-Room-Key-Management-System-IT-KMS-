import "server-only";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { AUTH_AUDIT_ACTIONS, recordAuthAuditEvent } from "@/lib/audit/auth-events";
import { validateNewPassword } from "@/lib/auth/password-policy.mjs";
import { prisma } from "@/lib/db/prisma";
import {
  buildPasswordChangedEmail,
  buildPasswordResetEmail,
} from "@/lib/mail/templates/password-reset";
import { sendMail } from "@/lib/mail/transport";
import {
  MAX_RESET_REQUESTS_PER_IP_PER_HOUR,
  MAX_RESET_REQUESTS_PER_USER_PER_HOUR,
  PASSWORD_RESET_TTL_MINUTES,
  PASSWORD_RESET_TTL_MS,
  buildResetPasswordUrl,
  hashResetToken,
  isEligibleResetEmail,
} from "./password-reset-utils.mjs";

export class PasswordResetError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function requestPasswordReset(input: {
  identifier: string;
  ipAddress?: string;
  userAgent?: string;
}): Promise<{ status: "sent" | "ignored" | "rate_limited" }> {
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);

  if (input.ipAddress) {
    const ipCount = await prisma.passwordResetToken.count({
      where: {
        requestedIp: input.ipAddress,
        createdAt: { gte: oneHourAgo },
      },
    });
    if (ipCount >= MAX_RESET_REQUESTS_PER_IP_PER_HOUR) {
      return { status: "rate_limited" };
    }
  }

  const normalized = input.identifier.trim().toLowerCase();
  if (!normalized) {
    return { status: "ignored" };
  }

  const user = await prisma.user.findFirst({
    where: {
      deletedAt: null,
      status: "ACTIVE",
      OR: [{ username: normalized }, { email: normalized }],
    },
    select: {
      id: true,
      username: true,
      email: true,
      firstName: true,
      lastName: true,
    },
  });

  if (!user || !isEligibleResetEmail(user.email, process.env.MAIL_ALLOWED_DOMAINS)) {
    return { status: "ignored" };
  }

  const userRecentCount = await prisma.passwordResetToken.count({
    where: {
      userId: user.id,
      createdAt: { gte: oneHourAgo },
    },
  });
  if (userRecentCount >= MAX_RESET_REQUESTS_PER_USER_PER_HOUR) {
    return { status: "ignored" };
  }

  const rawToken = randomBytes(32).toString("base64url");
  const tokenHash = hashResetToken(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + PASSWORD_RESET_TTL_MS);

  await prisma.$transaction(async (tx) => {
    await tx.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: now },
    });

    await tx.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
        requestedIp: input.ipAddress ?? null,
      },
    });
  });

  const baseUrl = process.env.NEXTAUTH_URL?.trim() || "http://localhost:3000";
  const resetUrl = buildResetPasswordUrl(baseUrl, rawToken);
  const recipientName = `${user.firstName} ${user.lastName}`.trim() || user.username;
  const emailContent = buildPasswordResetEmail({
    recipientName,
    resetUrl,
    expiresMinutes: PASSWORD_RESET_TTL_MINUTES,
  });

  await sendMail({
    to: user.email,
    ...emailContent,
  });

  await recordAuthAuditEvent({
    action: AUTH_AUDIT_ACTIONS.PASSWORD_RESET_REQUESTED,
    userId: user.id,
    entityId: user.id,
    newValue: { email: user.email },
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
  });

  return { status: "sent" };
}

export async function inspectResetToken(rawToken: string): Promise<
  | { valid: false }
  | {
      valid: true;
      username: string;
      studentId: string | null;
      employeeId: string | null;
    }
> {
  const cleaned = rawToken.trim();
  if (!cleaned) return { valid: false };

  const token = await prisma.passwordResetToken.findUnique({
    where: { tokenHash: hashResetToken(cleaned) },
    select: {
      usedAt: true,
      expiresAt: true,
      user: {
        select: {
          username: true,
          studentId: true,
          employeeId: true,
          status: true,
          deletedAt: true,
        },
      },
    },
  });

  if (
    !token ||
    token.usedAt !== null ||
    token.expiresAt <= new Date() ||
    token.user.deletedAt !== null ||
    token.user.status !== "ACTIVE"
  ) {
    return { valid: false };
  }

  return {
    valid: true,
    username: token.user.username,
    studentId: token.user.studentId,
    employeeId: token.user.employeeId,
  };
}

export async function completePasswordReset(input: {
  rawToken: string;
  newPassword: string;
  ipAddress?: string;
  userAgent?: string;
}): Promise<{ username: string }> {
  const cleanedToken = input.rawToken.trim();
  if (!cleanedToken) {
    throw new PasswordResetError("ลิงก์รีเซ็ตรหัสผ่านไม่ถูกต้องหรือหมดอายุ", 400);
  }

  const tokenRecord = await prisma.passwordResetToken.findUnique({
    where: { tokenHash: hashResetToken(cleanedToken) },
    select: {
      id: true,
      userId: true,
      usedAt: true,
      expiresAt: true,
      user: {
        select: {
          id: true,
          username: true,
          email: true,
          firstName: true,
          lastName: true,
          studentId: true,
          employeeId: true,
          status: true,
          deletedAt: true,
        },
      },
    },
  });

  const now = new Date();
  if (
    !tokenRecord ||
    tokenRecord.usedAt !== null ||
    tokenRecord.expiresAt <= now ||
    tokenRecord.user.deletedAt !== null ||
    tokenRecord.user.status !== "ACTIVE"
  ) {
    throw new PasswordResetError(
      "ลิงก์รีเซ็ตรหัสผ่านไม่ถูกต้อง หมดอายุ หรือถูกใช้งานไปแล้ว",
      400,
    );
  }

  const policy = validateNewPassword(input.newPassword, {
    username: tokenRecord.user.username,
    studentId: tokenRecord.user.studentId,
    employeeId: tokenRecord.user.employeeId,
  });
  if (!policy.valid) {
    throw new PasswordResetError(
      policy.errors[0] ?? "รหัสผ่านใหม่ไม่ผ่านเงื่อนไขความปลอดภัย",
      422,
    );
  }

  const passwordHash = await bcrypt.hash(input.newPassword, 12);

  await prisma.$transaction(async (tx) => {
    const consumed = await tx.passwordResetToken.updateMany({
      where: {
        id: tokenRecord.id,
        usedAt: null,
        expiresAt: { gt: now },
      },
      data: { usedAt: now },
    });

    if (consumed.count !== 1) {
      throw new PasswordResetError(
        "ลิงก์รีเซ็ตรหัสผ่านหมดอายุหรือถูกใช้งานไปแล้ว",
        400,
      );
    }

    await tx.user.update({
      where: { id: tokenRecord.user.id },
      data: {
        passwordHash,
        mustChangePassword: false,
        passwordChangedAt: now,
      },
    });

    await tx.authSession.updateMany({
      where: { userId: tokenRecord.user.id, revokedAt: null },
      data: { revokedAt: now },
    });
  });

  await recordAuthAuditEvent({
    action: AUTH_AUDIT_ACTIONS.PASSWORD_RESET_COMPLETED,
    userId: tokenRecord.user.id,
    entityId: tokenRecord.user.id,
    newValue: { username: tokenRecord.user.username },
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
  });

  if (isEligibleResetEmail(tokenRecord.user.email, process.env.MAIL_ALLOWED_DOMAINS)) {
    try {
      const recipientName =
        `${tokenRecord.user.firstName} ${tokenRecord.user.lastName}`.trim() ||
        tokenRecord.user.username;
      const changedAtLabel = new Intl.DateTimeFormat("th-TH", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Bangkok",
      }).format(now);
      const confirmationEmail = buildPasswordChangedEmail({
        recipientName,
        changedAtLabel,
        ipAddress: input.ipAddress,
      });
      await sendMail({
        to: tokenRecord.user.email,
        ...confirmationEmail,
      });
    } catch (mailError) {
      console.error(
        "[mail] Failed to send password reset confirmation email:",
        mailError instanceof Error ? mailError.message : String(mailError),
      );
    }
  }

  return { username: tokenRecord.user.username };
}

export async function pruneExpiredPasswordResetTokens(retentionDays = 7) {
  const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
  const result = await prisma.passwordResetToken.deleteMany({
    where: {
      OR: [{ expiresAt: { lt: cutoff } }, { usedAt: { lt: cutoff } }],
    },
  });

  return {
    deletedCount: result.count,
    cutoff: cutoff.toISOString(),
    retentionDays,
  };
}
