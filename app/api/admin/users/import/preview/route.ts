import { UserRole } from "@prisma/client";
import { getApiUser } from "@/lib/auth/api-user";
import { prisma } from "@/lib/db/prisma";
import { normalizeImportRows } from "@/lib/users/import-parser.mjs";
import { parseStudentImportFile } from "@/lib/users/import-xlsx";

const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
const MAX_IMPORT_ROWS = 1000;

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

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return Response.json(
      { success: false, message: "ไม่สามารถอ่านไฟล์ที่อัปโหลดได้" },
      { status: 400 },
    );
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return Response.json({ success: false, message: "กรุณาเลือกไฟล์ .csv หรือ .xlsx" }, { status: 400 });
  }

  const fileName = file.name.slice(0, 200);
  const lower = fileName.toLowerCase();
  if (!lower.endsWith(".csv") && !lower.endsWith(".xlsx")) {
    return Response.json(
      { success: false, message: "รองรับเฉพาะไฟล์ .csv และ .xlsx เท่านั้น" },
      { status: 415 },
    );
  }

  if (file.size === 0) {
    return Response.json({ success: false, message: "ไฟล์ที่เลือกไม่มีข้อมูล" }, { status: 400 });
  }
  if (file.size > MAX_IMPORT_BYTES) {
    return Response.json({ success: false, message: "ไฟล์มีขนาดเกิน 5 MB" }, { status: 413 });
  }

  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const rawRecords = await parseStudentImportFile(fileName, bytes);

    if (rawRecords.length === 0) {
      return Response.json(
        { success: false, message: "ไม่พบแถวข้อมูลนักศึกษาในไฟล์" },
        { status: 422 },
      );
    }
    if (rawRecords.length > MAX_IMPORT_ROWS) {
      return Response.json(
        {
          success: false,
          message: `จำนวนแถวเกินกำหนด (สูงสุด ${MAX_IMPORT_ROWS} แถวต่อครั้ง)`,
        },
        { status: 422 },
      );
    }

    const normalized = normalizeImportRows(rawRecords);

    const candidateUsernames = Array.from(
      new Set(normalized.map((r) => r.username).filter(Boolean)),
    );
    const candidateStudentIds = Array.from(
      new Set(normalized.map((r) => r.studentId).filter(Boolean)),
    );
    const candidateEmails = Array.from(
      new Set(normalized.map((r) => r.email).filter(Boolean)),
    );

    const existingUsers = await prisma.user.findMany({
      where: {
        OR: [
          ...(candidateUsernames.length ? [{ username: { in: candidateUsernames } }] : []),
          ...(candidateStudentIds.length ? [{ studentId: { in: candidateStudentIds } }] : []),
          ...(candidateEmails.length ? [{ email: { in: candidateEmails } }] : []),
        ],
      },
      select: {
        username: true,
        studentId: true,
        email: true,
        deletedAt: true,
      },
    });

    const existingUsernameSet = new Set(existingUsers.map((u) => u.username.toLowerCase()));
    const existingStudentIdSet = new Set(
      existingUsers.map((u) => u.studentId?.toLowerCase()).filter(Boolean),
    );
    const existingEmailSet = new Set(existingUsers.map((u) => u.email.toLowerCase()));

    const rows = normalized.map((row) => {
      const dbErrors = [...row.errors];
      if (row.username && existingUsernameSet.has(row.username.toLowerCase())) {
        dbErrors.push("ชื่อผู้ใช้นี้มีอยู่ในฐานข้อมูลแล้ว");
      }
      if (row.studentId && existingStudentIdSet.has(row.studentId.toLowerCase())) {
        dbErrors.push("รหัสนักศึกษานี้มีอยู่ในฐานข้อมูลแล้ว");
      }
      if (row.email && existingEmailSet.has(row.email.toLowerCase())) {
        dbErrors.push("อีเมลนี้มีอยู่ในฐานข้อมูลแล้ว");
      }

      return {
        ...row,
        errors: dbErrors,
        valid: dbErrors.length === 0,
      };
    });

    const validCount = rows.filter((r) => r.valid).length;
    const invalidCount = rows.length - validCount;
    const warningCount = rows.filter((r) => r.valid && r.emailIsPlaceholder).length;

    return Response.json({
      success: true,
      data: {
        fileName,
        totalRows: rows.length,
        validCount,
        invalidCount,
        warningCount,
        rows,
      },
    });
  } catch (error) {
    console.error("Student import preview error:", error);
    return Response.json(
      {
        success: false,
        message: error instanceof Error ? error.message : "ไม่สามารถอ่านข้อมูลไฟล์นำเข้าได้",
      },
      { status: 422 },
    );
  }
}
