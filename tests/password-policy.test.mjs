import test from "node:test";
import assert from "node:assert/strict";
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  evaluatePasswordStrength,
  validateNewPassword,
} from "../lib/auth/password-policy.mjs";

test("password policy enforces min/max length and letter + digit requirements", () => {
  assert.equal(PASSWORD_MIN_LENGTH, 8);
  assert.equal(PASSWORD_MAX_LENGTH, 128);

  const tooShort = validateNewPassword("Abc1234");
  assert.equal(tooShort.valid, false);
  assert.ok(tooShort.errors.some((e) => e.includes("8")));

  const noDigit = validateNewPassword("Abcdefgh");
  assert.equal(noDigit.valid, false);
  assert.ok(noDigit.errors.some((e) => e.includes("ตัวเลข")));

  const noLetter = validateNewPassword("12345678");
  assert.equal(noLetter.valid, false);
  assert.ok(noLetter.errors.some((e) => e.includes("ตัวอักษร")));

  const tooLong = validateNewPassword(`A1${"x".repeat(127)}`);
  assert.equal(tooLong.valid, false);
  assert.ok(tooLong.errors.some((e) => e.includes("128")));

  const exactMin = validateNewPassword("Abc12345");
  assert.equal(exactMin.valid, true);
  assert.equal(exactMin.errors.length, 0);
});

test("password policy rejects passwords matching username, studentId, employeeId, or currentPassword", () => {
  const ctx = {
    username: "Student01",
    studentId: "67123456A",
    employeeId: "EMP9988",
    currentPassword: "TempPass99",
  };

  assert.equal(validateNewPassword("student01", ctx).valid, false);
  assert.equal(validateNewPassword("67123456a", ctx).valid, false);
  assert.equal(validateNewPassword("emp9988", ctx).valid, false);
  assert.equal(validateNewPassword("temppass99", ctx).valid, false);

  const ok = validateNewPassword("Panitthon2026!", ctx);
  assert.equal(ok.valid, true);
});

test("evaluatePasswordStrength classifies weak, medium, and strong tiers", () => {
  assert.equal(evaluatePasswordStrength("short1").level, "weak");
  assert.equal(evaluatePasswordStrength("abc12345").level, "weak");
  assert.equal(evaluatePasswordStrength("Abc12345").level, "medium");
  assert.equal(evaluatePasswordStrength("Panitthon2026!").level, "strong");
});
