import bcrypt from "bcryptjs";
import { Prisma, UserRole, UserStatus } from "@prisma/client";
import { getApiUser } from "@/lib/auth/api-user";
import {
  ADMIN_USER_AUDIT_ACTIONS,
  extractRequestMeta,
  recordAuthAuditEvent,
} from "@/lib/audit/auth-events";
import { validateNewPassword } from "@/lib/auth/password-policy.mjs";
import { generateTemporaryPassword } from "@/lib/auth/temp-password";
import { prisma } from "@/lib/db/prisma";
import {
  adminCreateUserSchema,
  adminUserListQuerySchema,
  mapPrismaUniqueConflict,
} from "@/lib/users/schemas";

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

export async function GET(request: Request) {
  const actor = await getApiUser();
  if (!actor) {
    return Response.json({ success: false, message: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
  }
  if (actor.role !== UserRole.ADMIN) {
    return Response.json({ success: false, message: "ไม่มีสิทธิ์จัดการผู้ใช้งาน" }, { status: 403 });
  }

  const rawParams = Object.fromEntries(new URL(request.url).searchParams);
  const parsed = adminUserListQuerySchema.safeParse(rawParams);
  if (!parsed.success) {
    return Response.json(
      { success: false, message: "ตัวกรองรายชื่อผู้ใช้ไม่ถูกต้อง" },
      { status: 422 },
    );
  }

  const { q, role, status, classRoom, department, page, pageSize } = parsed.data;

  const where: Prisma.UserWhereInput = {
    deletedAt: null,
  };

  if (role) where.role = role;
  if (status) where.status = status;
  if (classRoom) where.classRoom = classRoom;
  if (department) where.department = department;

  if (q) {
    where.OR = [
      { firstName: { contains: q, mode: "insensitive" } },
      { lastName: { contains: q, mode: "insensitive" } },
      { username: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
      { studentId: { contains: q, mode: "insensitive" } },
      { employeeId: { contains: q, mode: "insensitive" } },
    ];
  }

  try {
    const skip = (page - 1) * pageSize;
    const [total, items, classRoomsRaw, departmentsRaw] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        orderBy: [{ role: "asc" }, { firstName: "asc" }, { lastName: "asc" }],
        skip,
        take: pageSize,
        select: safeUserSelect,
      }),
      prisma.user.findMany({
        where: { deletedAt: null, classRoom: { not: null } },
        distinct: ["classRoom"],
        orderBy: { classRoom: "asc" },
        select: { classRoom: true },
      }),
      prisma.user.findMany({
        where: { deletedAt: null, department: { not: null } },
        distinct: ["department"],
        orderBy: { department: "asc" },
        select: { department: true },
      }),
    ]);

    return Response.json({
      success: true,
      data: {
        items,
        total,
        page,
        pageSize,
        filters: {
          classRooms: classRoomsRaw
            .map((row) => row.classRoom)
            .filter((value): value is string => Boolean(value)),
          departments: departmentsRaw
            .map((row) => row.department)
            .filter((value): value is string => Boolean(value)),
        },
      },
    });
  } catch (error) {
    console.error("Admin users list error:", error);
    return Response.json(
      { success: false, message: "ไม่สามารถโหลดรายชื่อผู้ใช้ได้" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const actor = await getApiUser();
  if (!actor) {
    return Response.json({ success: false, message: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
  }
  if (actor.role !== UserRole.ADMIN) {
    return Response.json({ success: false, message: "ไม่มีสิทธิ์สร้างผู้ใช้งาน" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ success: false, message: "รูปแบบข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }

  const parsed = adminCreateUserSchema.safeParse(body);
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

  const data = parsed.data;
  let generatedTempPassword: string | null = null;
  let rawPassword = data.password;

  if (rawPassword) {
    const policy = validateNewPassword(rawPassword, {
      username: data.username,
      studentId: data.studentId,
      employeeId: data.employeeId,
    });
    if (!policy.valid) {
      return Response.json(
        {
          success: false,
          message: policy.errors[0] ?? "รหัสผ่านไม่ผ่านเงื่อนไขความปลอดภัย",
          errors: [{ field: "password", message: policy.errors[0] }],
        },
        { status: 422 },
      );
    }
  } else {
    generatedTempPassword = generateTemporaryPassword(10);
    rawPassword = generatedTempPassword;
  }

  const passwordHash = await bcrypt.hash(rawPassword, 12);

  try {
    const created = await prisma.user.create({
      data: {
        username: data.username,
        email: data.email,
        passwordHash,
        prefix: data.prefix,
        firstName: data.firstName,
        lastName: data.lastName,
        studentId: data.studentId,
        employeeId: data.employeeId,
        phone: data.phone,
        role: data.role,
        department: data.department,
        classRoom: data.classRoom,
        status: UserStatus.ACTIVE,
        mustChangePassword: true,
      },
      select: safeUserSelect,
    });

    await recordAuthAuditEvent({
      action: ADMIN_USER_AUDIT_ACTIONS.USER_CREATED,
      userId: actor.id,
      entityId: created.id,
      newValue: {
        createdUsername: created.username,
        role: created.role,
        generatedTempPassword: Boolean(generatedTempPassword),
      },
      ...extractRequestMeta(request.headers),
    });

    return Response.json(
      {
        success: true,
        data: {
          user: created,
          temporaryPassword: generatedTempPassword,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    const conflict = mapPrismaUniqueConflict(error);
    if (conflict) {
      return Response.json(
        {
          success: false,
          message: conflict.message,
          errors: [conflict],
        },
        { status: 409 },
      );
    }

    console.error("Admin create user error:", error);
    return Response.json(
      { success: false, message: "ไม่สามารถสร้างบัญชีผู้ใช้ได้" },
      { status: 500 },
    );
  }
}
