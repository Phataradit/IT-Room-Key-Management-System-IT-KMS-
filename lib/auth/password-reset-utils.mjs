import { createHash } from "node:crypto";

export const PASSWORD_RESET_TTL_MINUTES = 30;
export const PASSWORD_RESET_TTL_MS = PASSWORD_RESET_TTL_MINUTES * 60 * 1000;
export const MAX_RESET_REQUESTS_PER_USER_PER_HOUR = 3;
export const MAX_RESET_REQUESTS_PER_IP_PER_HOUR = 15;

const SIMPLE_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function hashResetToken(rawToken) {
  return createHash("sha256").update(String(rawToken ?? "")).digest("hex");
}

export function isEligibleResetEmail(email, allowedDomainsCsv = "") {
  if (typeof email !== "string") return false;
  const normalized = email.trim().toLowerCase();
  if (!SIMPLE_EMAIL_REGEX.test(normalized)) return false;

  const atIndex = normalized.lastIndexOf("@");
  const domain = normalized.slice(atIndex + 1);
  if (!domain || domain === "localhost" || domain.endsWith(".local")) {
    return false;
  }

  const allowedList = String(allowedDomainsCsv ?? "")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);

  if (allowedList.length === 0) {
    return true;
  }

  return allowedList.some(
    (allowed) => domain === allowed || domain.endsWith(`.${allowed}`),
  );
}

export function buildResetPasswordUrl(baseUrl, rawToken) {
  const cleanBase = String(baseUrl || "http://localhost:3000").replace(/\/+$/, "");
  return `${cleanBase}/reset-password?token=${encodeURIComponent(rawToken)}`;
}
