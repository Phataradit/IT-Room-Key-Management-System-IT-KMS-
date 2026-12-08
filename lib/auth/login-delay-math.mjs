export const LOGIN_DELAY_WINDOW_MS = 15 * 60 * 1000;
export const IDENTIFIER_GRACE_FAILURES = 3;
export const IP_GRACE_FAILURES = 20;
export const BASE_DELAY_MS = 250;
export const MAX_DELAY_MS = 5000;
export const LOGIN_ATTEMPT_RETENTION_DAYS = 30;

function toTimestampMs(value) {
  if (typeof value === "number") return value;
  if (value instanceof Date) return value.getTime();
  if (typeof value === "string") return Date.parse(value);
  return Number.NaN;
}

/**
 * Counts consecutive failed attempts within the rolling window starting from
 * the newest attempt and stopping at the most recent successful login.
 */
export function countRecentConsecutiveFailures(
  attempts,
  nowMs = Date.now(),
  windowMs = LOGIN_DELAY_WINDOW_MS,
) {
  if (!Array.isArray(attempts) || attempts.length === 0) return 0;

  const cutoffMs = nowMs - windowMs;
  const recent = [];

  for (const attempt of attempts) {
    if (!attempt || typeof attempt.success !== "boolean") continue;
    const ts = toTimestampMs(attempt.createdAt);
    if (!Number.isFinite(ts) || ts < cutoffMs || ts > nowMs + 60_000) continue;
    recent.push({ success: attempt.success, ts });
  }

  recent.sort((a, b) => b.ts - a.ts);

  let failures = 0;
  for (const item of recent) {
    if (item.success) break;
    failures += 1;
  }
  return failures;
}

/**
 * Computes progressive exponential backoff after the grace threshold.
 */
export function calculateDelayForFailures(
  failureCount,
  graceThreshold,
  baseDelayMs = BASE_DELAY_MS,
  maxDelayMs = MAX_DELAY_MS,
) {
  if (!Number.isFinite(failureCount) || failureCount < graceThreshold) {
    return 0;
  }

  const exponent = failureCount - graceThreshold;
  const raw = baseDelayMs * 2 ** exponent;
  if (!Number.isFinite(raw)) return maxDelayMs;
  return Math.min(maxDelayMs, raw);
}

/**
 * Combines identifier-level and IP-level failure counts, applying the larger
 * progressive delay so shared campus IPs have a higher grace threshold.
 */
export function computeLoginDelayMs({ identifierFailures, ipFailures }) {
  const identifierDelay = calculateDelayForFailures(
    identifierFailures,
    IDENTIFIER_GRACE_FAILURES,
  );
  const ipDelay = calculateDelayForFailures(ipFailures, IP_GRACE_FAILURES);
  return Math.max(identifierDelay, ipDelay);
}
