export const PASSWORD_MIN_LENGTH: number;
export const PASSWORD_MAX_LENGTH: number;

export type PasswordStrength = {
  score: 0 | 1 | 2 | 3;
  level: "weak" | "medium" | "strong";
  label: "อ่อน" | "ปานกลาง" | "แข็งแรง";
};

export type PasswordValidationContext = {
  username?: string | null;
  studentId?: string | null;
  employeeId?: string | null;
  currentPassword?: string | null;
};

export type PasswordValidationResult = {
  valid: boolean;
  errors: string[];
  strength: PasswordStrength;
};

export function evaluatePasswordStrength(password: string): PasswordStrength;

export function validateNewPassword(
  password: string,
  context?: PasswordValidationContext,
): PasswordValidationResult;
