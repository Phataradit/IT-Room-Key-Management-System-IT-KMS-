import "server-only";
import { prisma } from "@/lib/db/prisma";
import {
  LOGIN_ATTEMPT_RETENTION_DAYS,
  LOGIN_DELAY_WINDOW_MS,
  computeLoginDelayMs,
  countRecentConsecutiveFailures,
} from "./login-delay-math.mjs";

const ATTEMPT_LOOKBACK_LIMIT = 50;

export function sleep(ms: number): Promise<void> {
  if (!Number.isFinite(ms) || ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function getLoginDelayMs(
  identifier: string,
  ipAddress?: string,
): Promise<number> {
  try {
    const nowMs = Date.now();
    const windowStart = new Date(nowMs - LOGIN_DELAY_WINDOW_MS);

    const [identifierAttempts, ipAttempts] = await Promise.all([
      prisma.loginAttempt.findMany({
        where: {
          identifier,
          createdAt: { gte: windowStart },
        },
        orderBy: { createdAt: "desc" },
        take: ATTEMPT_LOOKBACK_LIMIT,
        select: { success: true, createdAt: true },
      }),
      ipAddress
        ? prisma.loginAttempt.findMany({
            where: {
              ipAddress,
              createdAt: { gte: windowStart },
            },
            orderBy: { createdAt: "desc" },
            take: ATTEMPT_LOOKBACK_LIMIT,
            select: { success: true, createdAt: true },
          })
        : Promise.resolve([]),
    ]);

    const identifierFailures = countRecentConsecutiveFailures(identifierAttempts, nowMs);
    const ipFailures = countRecentConsecutiveFailures(ipAttempts, nowMs);

    return computeLoginDelayMs({ identifierFailures, ipFailures });
  } catch (error) {
    console.error(
      "[auth] Failed to compute progressive login delay:",
      error instanceof Error ? error.message : String(error),
    );
    return 0;
  }
}

export async function recordLoginAttempt(input: {
  identifier: string;
  ipAddress?: string;
  success: boolean;
}): Promise<void> {
  try {
    await prisma.loginAttempt.create({
      data: {
        identifier: input.identifier,
        ipAddress: input.ipAddress ?? null,
        success: input.success,
      },
    });
  } catch (error) {
    console.error(
      "[auth] Failed to record login attempt:",
      error instanceof Error ? error.message : String(error),
    );
  }
}

export async function pruneOldLoginAttempts(
  retentionDays = LOGIN_ATTEMPT_RETENTION_DAYS,
) {
  const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
  const result = await prisma.loginAttempt.deleteMany({
    where: { createdAt: { lt: cutoff } },
  });

  return {
    deletedCount: result.count,
    cutoff: cutoff.toISOString(),
    retentionDays,
  };
}
