import { Prisma, UserRole, UserStatus } from "@prisma/client";
import { z } from "zod";
import { PASSWORD_MAX_LENGTH } from "@/lib/auth/password-policy.mjs";

const optionalTrimmedString = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((value) => (value && value.length > 0 ? value : null));

export const adminUserListQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  role: z.nativeEnum(UserRole).optional().or(z.literal("")),
  status: z.nativeEnum(UserStatus).optional().or(z.literal("")),
  classRoom: z.string().trim().max(100).optional(),
  department: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const adminCreateUserSchema = z.object({
  username: z
    .string()
    .trim()
    .min(2, "ชื่อผู้ใช้ต้องมีอย่างน้อย 2 ตัวอักษร")
    .max(100, "ชื่อผู้ใช้ยาวเกินไป")
    .regex(/^[A-Za-z0-9._@-]+$/, "ชื่อผู้ใช้ใช้ได้เฉพาะตัวอักษรภาษาอังกฤษ ตัวเลข . _ @ -")
    .transform((value) => value.toLowerCase()),
  email: z
    .string()
    .trim()
    .email("รูปแบบอีเมลไม่ถูกต้อง")
    .max(254)
    .transform((value) => value.toLowerCase()),
  prefix: optionalTrimmedString(30),
  firstName: z.string().trim().min(1, "กรุณากรอกชื่อจริง").max(100),
  lastName: z.string().trim().min(1, "กรุณากรอกนามสกุล").max(100),
  studentId: optionalTrimmedString(50),
  employeeId: optionalTrimmedString(50),
  phone: optionalTrimmedString(30),
  role: z.nativeEnum(UserRole).default(UserRole.STUDENT),
  department: optionalTrimmedString(100),
  classRoom: optionalTrimmedString(100),
  password: z
    .string()
    .max(PASSWORD_MAX_LENGTH)
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined)),
});

export const adminUpdateUserSchema = z
  .object({
    email: z
      .string()
      .trim()
      .email("รูปแบบอีเมลไม่ถูกต้อง")
      .max(254)
      .transform((value) => value.toLowerCase())
      .optional(),
    prefix: optionalTrimmedString(30),
    firstName: z.string().trim().min(1, "กรุณากรอกชื่อจริง").max(100).optional(),
    lastName: z.string().trim().min(1, "กรุณากรอกนามสกุล").max(100).optional(),
    studentId: optionalTrimmedString(50),
    employeeId: optionalTrimmedString(50),
    phone: optionalTrimmedString(30),
    role: z.nativeEnum(UserRole).optional(),
    status: z.nativeEnum(UserStatus).optional(),
    department: optionalTrimmedString(100),
    classRoom: optionalTrimmedString(100),
  })
  .strict();

export function mapPrismaUniqueConflict(error: unknown): { field: string; message: string } | null {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") {
    return null;
  }

  const target = Array.isArray(error.meta?.target)
    ? error.meta.target.map(String)
    : typeof error.meta?.target === "string"
      ? [error.meta.target]
      : [];

  if (target.includes("username")) {
    return { field: "username", message: "ชื่อผู้ใช้นี้มีอยู่ในระบบแล้ว" };
  }
  if (target.includes("email")) {
    return { field: "email", message: "อีเมลนี้ถูกใช้งานในระบบแล้ว" };
  }
  if (target.includes("studentId")) {
    return { field: "studentId", message: "รหัสนักศึกษานี้มีอยู่ในระบบแล้ว" };
  }
  if (target.includes("employeeId")) {
    return { field: "employeeId", message: "รหัสบุคลากรนี้มีอยู่ในระบบแล้ว" };
  }

  return { field: "unknown", message: "ข้อมูลบางส่วนซ้ำกับผู้ใช้งานที่มีอยู่แล้ว" };
}
