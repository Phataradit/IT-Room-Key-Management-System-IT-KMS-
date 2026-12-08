import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";

export {
  ADMIN_USER_AUDIT_ACTIONS,
  ALL_AUTH_AUDIT_ACTIONS,
  AUTH_ACTION_LABELS,
  AUTH_AUDIT_ACTIONS,
  AUTH_FAILURE_REASON_LABELS,
  AUTH_SUCCESS_AUDIT_ACTIONS,
  type AuthAuditAction,
  type AuthFailureReason,
} from "./auth-constants";

type HeaderSource = Headers | Record<string, unknown> | null | undefined;

function readHeader(headers: HeaderSource, key: string): string | undefined {
  if (!headers) return undefined;
  if (headers instanceof Headers) {
    return headers.get(key) ?? undefined;
  }
  const lowerKey = key.toLowerCase();
  for (const [entryKey, entryValue] of Object.entries(headers)) {
    if (entryKey.toLowerCase() !== lowerKey) continue;
    if (typeof entryValue === "string") return entryValue;
    if (Array.isArray(entryValue) && typeof entryValue[0] === "string") {
      return entryValue[0];
    }
  }
  return undefined;
}

export function extractRequestMeta(headers?: HeaderSource) {
  const forwardedFor = readHeader(headers, "x-forwarded-for");
  const realIp = readHeader(headers, "x-real-ip");
  const rawIp = forwardedFor?.split(",")[0]?.trim() || realIp?.trim();
  const rawAgent = readHeader(headers, "user-agent")?.trim();

  return {
    ipAddress: rawIp ? rawIp.slice(0, 64) : undefined,
    userAgent: rawAgent ? rawAgent.slice(0, 512) : undefined,
  };
}

export type RecordAuthAuditInput = {
  action: string;
  userId?: string | null;
  entityId?: string | null;
  newValue?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
};

export async function recordAuthAuditEvent(input: RecordAuthAuditInput): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        userId: input.userId ?? null,
        action: input.action,
        entity: "User",
        entityId: input.entityId ?? input.userId ?? null,
        newValue: input.newValue as Prisma.InputJsonValue | undefined,
        ipAddress: input.ipAddress ?? null,
        userAgent: input.userAgent ?? null,
      },
    });
  } catch (error) {
    console.error(
      "[audit] Failed to record auth event:",
      error instanceof Error ? error.message : String(error),
    );
  }
}
