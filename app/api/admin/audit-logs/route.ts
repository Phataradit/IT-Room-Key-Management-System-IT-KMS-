import { Prisma, UserRole } from "@prisma/client";
import { z } from "zod";
import { getApiUser } from "@/lib/auth/api-user";
import {
  ALL_AUTH_AUDIT_ACTIONS,
  AUTH_AUDIT_ACTIONS,
  AUTH_SUCCESS_AUDIT_ACTIONS,
  type AuthAuditAction,
} from "@/lib/audit/auth-constants";
import { prisma } from "@/lib/db/prisma";

const datePattern = /^\d{4}-\d{2}-\d{2}$/;

const querySchema = z.object({
  from: z.string().regex(datePattern).optional().or(z.literal("")),
  to: z.string().regex(datePattern).optional().or(z.literal("")),
  q: z.string().trim().max(100).optional(),
  action: z
    .enum(ALL_AUTH_AUDIT_ACTIONS as [AuthAuditAction, ...AuthAuditAction[]])
    .optional()
    .or(z.literal("")),
  outcome: z.enum(["success", "failed"]).optional().or(z.literal("")),
  ip: z.string().trim().max(64).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

function parseBangkokDateBound(dateStr: string, boundary: "start" | "end") {
  const timePart = boundary === "start" ? "00:00:00.000+07:00" : "23:59:59.999+07:00";
  const parsed = new Date(`${dateStr}T${timePart}`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export async function GET(request: Request) {
  const actor = await getApiUser();
  if (!actor) {
    return Response.json({ success: false, message: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
  }
  if (actor.role !== UserRole.ADMIN) {
    return Response.json(
      { success: false, message: "ไม่มีสิทธิ์ดูประวัติการเข้าสู่ระบบ" },
      { status: 403 },
    );
  }

  const rawParams = Object.fromEntries(new URL(request.url).searchParams);
  const parsed = querySchema.safeParse(rawParams);
  if (!parsed.success) {
    return Response.json(
      { success: false, message: "ตัวกรองประวัติการเข้าสู่ระบบไม่ถูกต้อง" },
      { status: 422 },
    );
  }

  const { from, to, q, action, outcome, ip, page, pageSize } = parsed.data;
  const fromDate = from ? parseBangkokDateBound(from, "start") : null;
  const toDate = to ? parseBangkokDateBound(to, "end") : null;

  if ((from && !fromDate) || (to && !toDate) || (fromDate && toDate && fromDate > toDate)) {
    return Response.json(
      { success: false, message: "ช่วงวันที่ไม่ถูกต้อง" },
      { status: 422 },
    );
  }

  const where: Prisma.AuditLogWhereInput = {};

  if (action) {
    if (outcome === "failed" && action !== AUTH_AUDIT_ACTIONS.LOGIN_FAILED) {
      return Response.json({
        success: true,
        data: { items: [], total: 0, page, pageSize },
      });
    }
    if (outcome === "success" && action === AUTH_AUDIT_ACTIONS.LOGIN_FAILED) {
      return Response.json({
        success: true,
        data: { items: [], total: 0, page, pageSize },
      });
    }
    where.action = action;
  } else if (outcome === "failed") {
    where.action = AUTH_AUDIT_ACTIONS.LOGIN_FAILED;
  } else if (outcome === "success") {
    where.action = { in: [...AUTH_SUCCESS_AUDIT_ACTIONS] };
  } else {
    where.action = { in: [...ALL_AUTH_AUDIT_ACTIONS] };
  }

  if (fromDate || toDate) {
    where.createdAt = {
      ...(fromDate ? { gte: fromDate } : {}),
      ...(toDate ? { lte: toDate } : {}),
    };
  }

  if (ip) {
    where.ipAddress = { contains: ip, mode: "insensitive" };
  }

  if (q) {
    where.OR = [
      {
        user: {
          is: {
            OR: [
              { firstName: { contains: q, mode: "insensitive" } },
              { lastName: { contains: q, mode: "insensitive" } },
              { username: { contains: q, mode: "insensitive" } },
              { email: { contains: q, mode: "insensitive" } },
              { studentId: { contains: q, mode: "insensitive" } },
              { employeeId: { contains: q, mode: "insensitive" } },
            ],
          },
        },
      },
      {
        newValue: {
          path: ["identifier"],
          string_contains: q.toLowerCase(),
        },
      },
    ];
  }

  try {
    const skip = (page - 1) * pageSize;
    const [total, items] = await Promise.all([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: pageSize,
        include: {
          user: {
            select: {
              id: true,
              username: true,
              firstName: true,
              lastName: true,
              role: true,
              email: true,
            },
          },
        },
      }),
    ]);

    return Response.json({
      success: true,
      data: { items, total, page, pageSize },
    });
  } catch (error) {
    console.error("Admin audit logs query error:", error);
    return Response.json(
      { success: false, message: "ไม่สามารถโหลดประวัติการเข้าสู่ระบบได้" },
      { status: 500 },
    );
  }
}
