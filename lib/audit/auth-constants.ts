export const AUTH_AUDIT_ACTIONS = {
  LOGIN_SUCCESS: "AUTH_LOGIN_SUCCESS",
  LOGIN_FAILED: "AUTH_LOGIN_FAILED",
  LOGOUT: "AUTH_LOGOUT",
  PASSWORD_CHANGED: "AUTH_PASSWORD_CHANGED",
  PASSWORD_RESET_BY_ADMIN: "AUTH_PASSWORD_RESET_BY_ADMIN",
  PASSWORD_RESET_REQUESTED: "AUTH_PASSWORD_RESET_REQUESTED",
  PASSWORD_RESET_COMPLETED: "AUTH_PASSWORD_RESET_COMPLETED",
} as const;

export type AuthAuditAction = (typeof AUTH_AUDIT_ACTIONS)[keyof typeof AUTH_AUDIT_ACTIONS];

export const ALL_AUTH_AUDIT_ACTIONS: readonly AuthAuditAction[] = Object.values(AUTH_AUDIT_ACTIONS);

export const AUTH_SUCCESS_AUDIT_ACTIONS: readonly AuthAuditAction[] = [
  AUTH_AUDIT_ACTIONS.LOGIN_SUCCESS,
  AUTH_AUDIT_ACTIONS.LOGOUT,
  AUTH_AUDIT_ACTIONS.PASSWORD_CHANGED,
  AUTH_AUDIT_ACTIONS.PASSWORD_RESET_BY_ADMIN,
  AUTH_AUDIT_ACTIONS.PASSWORD_RESET_REQUESTED,
  AUTH_AUDIT_ACTIONS.PASSWORD_RESET_COMPLETED,
];

export type AuthFailureReason =
  | "NOT_FOUND"
  | "INVALID_PASSWORD"
  | "SUSPENDED"
  | "INACTIVE"
  | "INVALID_INPUT"
  | "DATABASE_ERROR";

export const AUTH_ACTION_LABELS: Record<AuthAuditAction, string> = {
  AUTH_LOGIN_SUCCESS: "เข้าสู่ระบบสำเร็จ",
  AUTH_LOGIN_FAILED: "เข้าสู่ระบบไม่สำเร็จ",
  AUTH_LOGOUT: "ออกจากระบบ",
  AUTH_PASSWORD_CHANGED: "เปลี่ยนรหัสผ่าน",
  AUTH_PASSWORD_RESET_BY_ADMIN: "Admin รีเซ็ตรหัสผ่าน",
  AUTH_PASSWORD_RESET_REQUESTED: "ขอรีเซ็ตรหัสผ่าน",
  AUTH_PASSWORD_RESET_COMPLETED: "รีเซ็ตรหัสผ่านสำเร็จ",
};

export const AUTH_FAILURE_REASON_LABELS: Record<AuthFailureReason, string> = {
  NOT_FOUND: "ไม่พบบัญชีผู้ใช้",
  INVALID_PASSWORD: "รหัสผ่านไม่ถูกต้อง",
  SUSPENDED: "บัญชีถูกระงับ",
  INACTIVE: "บัญชีไม่ได้เปิดใช้งาน",
  INVALID_INPUT: "ข้อมูลที่กรอกไม่ถูกต้อง",
  DATABASE_ERROR: "เชื่อมต่อฐานข้อมูลไม่สำเร็จ",
};
