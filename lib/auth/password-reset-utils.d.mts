export const PASSWORD_RESET_TTL_MINUTES: number;
export const PASSWORD_RESET_TTL_MS: number;
export const MAX_RESET_REQUESTS_PER_USER_PER_HOUR: number;
export const MAX_RESET_REQUESTS_PER_IP_PER_HOUR: number;

export function hashResetToken(rawToken: string): string;
export function isEligibleResetEmail(email: unknown, allowedDomainsCsv?: string): boolean;
export function buildResetPasswordUrl(baseUrl: string, rawToken: string): string;
