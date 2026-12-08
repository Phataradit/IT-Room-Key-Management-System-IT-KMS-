export const LOGIN_DELAY_WINDOW_MS: number;
export const IDENTIFIER_GRACE_FAILURES: number;
export const IP_GRACE_FAILURES: number;
export const BASE_DELAY_MS: number;
export const MAX_DELAY_MS: number;
export const LOGIN_ATTEMPT_RETENTION_DAYS: number;

export type LoginAttemptSample = {
  success: boolean;
  createdAt: Date | string | number;
};

export function countRecentConsecutiveFailures(
  attempts: readonly LoginAttemptSample[],
  nowMs?: number,
  windowMs?: number,
): number;

export function calculateDelayForFailures(
  failureCount: number,
  graceThreshold: number,
  baseDelayMs?: number,
  maxDelayMs?: number,
): number;

export function computeLoginDelayMs(input: {
  identifierFailures: number;
  ipFailures: number;
}): number;
