import bcrypt from "bcryptjs";
import { UserRole, UserStatus } from "@prisma/client";
import { z } from "zod";
import { getApiUser } from "@/lib/auth/api-user";
import {
  ADMIN_USER_AUDIT_ACTIONS,
  extractRequestMeta,
  recordAuthAuditEvent,
} from "@/lib/audit/auth-events";
import { prisma } from "@/lib/db/prisma";
import { normalizeImportRows } from "@/lib/users/import-parser.mjs";
import { mapPrismaUniqueConflict } from "@/lib/users/schemas";

export const maxDuration = 300;

const importRowInputSchema = z.object({
  rowNumber: z.number().int().min(1).max(10000),
  studentId: z.string().trim().min(1).max(50),
  username: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  prefix: z.string().trim().max(30).nullable().optional(),
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  classRoom: z.string().trim().max(100).nullable().optional(),
  department: z.string().trim().max(100).nullable().optional(),
});

const importCommitSchema = z.object({
  fileName: z.string().trim().min(1).max(200).optional(),
  rows: z.array(importRowInputSchema).min(1).max(1000),
});

type FailedImportRow = {
  rowNumber: number;
  studentId: string;
  username: string;
  firstName: string;
  lastName: string;
  email: string;
  errors: string[];
};

const BCRYPT_BATCH_SIZE = 8;

async function hashPasswordsInBatches(
  rows: ReturnType<typeof normalizeImportRows>,
): Promise<Array<{ row: (typeof rows)[number]; passwordHash: string }>> {
  const results: Array<{ row: (typeof rows)[number]; passwordHash: string }> = [];

  for (let i = 0; i < rows.length; i += BCRYPT_BATCH_SIZE) {
    const batch = rows.slice(i, i + BCRYPT_BATCH_SIZE);
    const hashed = await Promise.all(
      batch.map(async (row) => ({
        row,
        passwordHash: await bcrypt.hash(row.studentId, 12),
      })),
    );
    results.push(...hashed);
  }

  return results;
}

export async function POST(request: Request) {
  const actor = await getApiUser();
  if (!actor) {
    return Response.json({ success: false, message: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
  }
  if (actor.role !== UserRole.ADMIN) {
    return Response.json(
      { success: false, message: "ไม่มีสิทธิ์นำเข้าบัญชีนักศึกษา" },
      { status: 403 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ success: false, message: "รูปแบบข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }

  const parsed = importCommitSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      {
        success: false,
        message: parsed.error.issues[0]?.message ?? "ข้อมูลสำหรับนำเข้าไม่ถูกต้อง",
      },
      { status: 422 },
    );
  }

  const normalized = normalizeImportRows(
    parsed.data.rows.map((r) => ({
      rowNumber: r.rowNumber,
      studentId: r.studentId,
      username: r.username,
      email: r.email,
      prefix: r.prefix ?? undefined,
      firstName: r.firstName,
      lastName: r.lastName,
      classRoom: r.classRoom ?? undefined,
      department: r.department ?? undefined,
    })),
  );

  const failedRows: FailedImportRow[] = [];
  const structurallyValid: typeof normalized = [];
  for (const row of normalized) {
    if (!row.valid) {
      failedRows.push({
        rowNumber: row.rowNumber,
        studentId: row.studentId,
        username: row.username,
        firstName: row.firstName,
        lastName: row.lastName,
        email: row.email,
        errors: row.errors,
      });
    } else {
      structurallyValid.push(row);
    }
  }

  const candidateUsernames = structurallyValid.map((r) => r.username);
  const candidateStudentIds = structurallyValid.map((r) => r.studentId);
  const candidateEmails = structurallyValid.map((r) => r.email);

  const existingUsers = structurallyValid.length
    ? await prisma.user.findMany({
        where: {
          OR: [
            { username: { in: candidateUsernames } },
            { studentId: { in: candidateStudentIds } },
            { email: { in: candidateEmails } },
          ],
        },
        select: { username: true, studentId: true, email: true },
      })
    : [];

  const existingUsernameSet = new Set(existingUsers.map((u) => u.username.toLowerCase()));
  const existingStudentIdSet = new Set(
    existingUsers.map((u) => u.studentId?.toLowerCase()).filter(Boolean),
  );
  const existingEmailSet = new Set(existingUsers.map((u) => u.email.toLowerCase()));

  const readyRows: typeof normalized = [];
  for (const row of structurallyValid) {
    const conflicts: string[] = [];
    if (existingUsernameSet.has(row.username.toLowerCase())) {
      conflicts.push("ชื่อผู้ใช้นี้มีอยู่ในฐานข้อมูลแล้ว");
    }
    if (existingStudentIdSet.has(row.studentId.toLowerCase())) {
      conflicts.push("รหัสนักศึกษานี้มีอยู่ในฐานข้อมูลแล้ว");
    }
    if (existingEmailSet.has(row.email.toLowerCase())) {
      conflicts.push("อีเมลนี้มีอยู่ในฐานข้อมูลแล้ว");
    }

    if (conflicts.length > 0) {
      failedRows.push({
        rowNumber: row.rowNumber,
        studentId: row.studentId,
        username: row.username,
        firstName: row.firstName,
        lastName: row.lastName,
        email: row.email,
        errors: conflicts,
      });
    } else {
      readyRows.push(row);
    }
  }

  const hashedRows = await hashPasswordsInBatches(readyRows);
  let createdCount = 0;

  for (const { row, passwordHash } of hashedRows) {
    try {
      await prisma.user.create({
        data: {
          username: row.username,
          email: row.email,
          passwordHash,
          prefix: row.prefix,
          firstName: row.firstName,
          lastName: row.lastName,
          studentId: row.studentId,
          classRoom: row.classRoom,
          department: row.department,
          role: UserRole.STUDENT,
          status: UserStatus.ACTIVE,
          mustChangePassword: true,
        },
      });
      createdCount += 1;
    } catch (error) {
      const conflict = mapPrismaUniqueConflict(error);
      failedRows.push({
        rowNumber: row.rowNumber,
        studentId: row.studentId,
        username: row.username,
        firstName: row.firstName,
        lastName: row.lastName,
        email: row.email,
        errors: [conflict?.message ?? "ไม่สามารถบันทึกข้อมูลแถวนี้ได้"],
      });
    }
  }

  failedRows.sort((a, b) => a.rowNumber - b.rowNumber);

  await recordAuthAuditEvent({
    action: ADMIN_USER_AUDIT_ACTIONS.USERS_IMPORTED,
    userId: actor.id,
    entityId: actor.id,
    newValue: {
      fileName: parsed.data.fileName ?? null,
      createdCount,
      skippedCount: failedRows.length,
    },
    ...extractRequestMeta(request.headers),
  });

  return Response.json({
    success: true,
    data: {
      createdCount,
      skippedCount: failedRows.length,
      failedRows,
    },
  });
}
