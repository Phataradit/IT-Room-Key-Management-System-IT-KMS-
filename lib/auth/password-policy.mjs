export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export function evaluatePasswordStrength(password) {
  if (typeof password !== "string" || password.length === 0) {
    return { score: 0, level: "weak", label: "อ่อน" };
  }

  const hasLength = password.length >= PASSWORD_MIN_LENGTH;
  const hasLongLength = password.length >= 12;
  const hasLower = /[a-z]/.test(password);
  const hasUpper = /[A-Z]/.test(password);
  const hasLetter = /\p{L}/u.test(password);
  const hasDigit = /[0-9]/.test(password);
  const hasSymbol = /[^A-Za-z0-9\s]/.test(password);

  if (!hasLength || !hasLetter || !hasDigit) {
    return { score: 0, level: "weak", label: "อ่อน" };
  }

  let points = 1;
  if (hasLongLength) points += 1;
  if ((hasLower && hasUpper) || hasSymbol) points += 1;
  if (hasLower && hasUpper && hasSymbol && hasLongLength) points += 1;

  if (points >= 3) {
    return { score: 3, level: "strong", label: "แข็งแรง" };
  }
  if (points >= 2) {
    return { score: 2, level: "medium", label: "ปานกลาง" };
  }
  return { score: 1, level: "weak", label: "อ่อน" };
}

function normalizeComparable(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

export function validateNewPassword(password, context = {}) {
  const errors = [];
  const raw = typeof password === "string" ? password : "";

  if (raw.length < PASSWORD_MIN_LENGTH) {
    errors.push(`รหัสผ่านต้องมีความยาวอย่างน้อย ${PASSWORD_MIN_LENGTH} ตัวอักษร`);
  }
  if (raw.length > PASSWORD_MAX_LENGTH) {
    errors.push(`รหัสผ่านต้องมีความยาวไม่เกิน ${PASSWORD_MAX_LENGTH} ตัวอักษร`);
  }
  if (!/\p{L}/u.test(raw)) {
    errors.push("รหัสผ่านต้องมีตัวอักษรอย่างน้อย 1 ตัว");
  }
  if (!/[0-9]/.test(raw)) {
    errors.push("รหัสผ่านต้องมีตัวเลขอย่างน้อย 1 ตัว");
  }

  const normalizedPassword = normalizeComparable(raw);
  if (normalizedPassword) {
    const forbiddenMatches = [
      { value: context.username, label: "ชื่อผู้ใช้" },
      { value: context.studentId, label: "รหัสนักศึกษา" },
      { value: context.employeeId, label: "รหัสบุคลากร" },
      { value: context.currentPassword, label: "รหัสผ่านปัจจุบันหรือรหัสผ่านชั่วคราว" },
    ];

    for (const item of forbiddenMatches) {
      const candidate = normalizeComparable(item.value);
      if (candidate && normalizedPassword === candidate) {
        errors.push(`รหัสผ่านใหม่ต้องไม่ซ้ำกับ${item.label}`);
      }
    }
  }

  const strength = evaluatePasswordStrength(raw);
  return {
    valid: errors.length === 0,
    errors,
    strength,
  };
}
