import test from "node:test";
import assert from "node:assert/strict";
import {
  buildResetPasswordUrl,
  hashResetToken,
  isEligibleResetEmail,
} from "../lib/auth/password-reset-utils.mjs";

test("hashResetToken produces deterministic 64-char sha256 hex digest", () => {
  const digestA = hashResetToken("sample-token-123");
  const digestB = hashResetToken("sample-token-123");
  const digestC = hashResetToken("different-token");

  assert.equal(digestA.length, 64);
  assert.equal(digestA, digestB);
  assert.notEqual(digestA, digestC);
});

test("isEligibleResetEmail blocks placeholder domains and enforces allowed domains when set", () => {
  assert.equal(isEligibleResetEmail("admin@itkms.local", "panitthon.ac.th"), false);
  assert.equal(isEligibleResetEmail("671001@student.itkms.local", ""), false);
  assert.equal(isEligibleResetEmail("user@localhost", ""), false);
  assert.equal(isEligibleResetEmail("invalid-email", "panitthon.ac.th"), false);

  assert.equal(isEligibleResetEmail("student01@panitthon.ac.th", "panitthon.ac.th"), true);
  assert.equal(isEligibleResetEmail("Student01@PANITTHON.AC.TH", "panitthon.ac.th"), true);
  assert.equal(isEligibleResetEmail("personal@gmail.com", "panitthon.ac.th"), false);
  assert.equal(isEligibleResetEmail("personal@gmail.com", ""), true);
});

test("buildResetPasswordUrl trims trailing slashes and encodes token safely", () => {
  assert.equal(
    buildResetPasswordUrl("https://it-kms.vercel.app/", "abc+123/="),
    "https://it-kms.vercel.app/reset-password?token=abc%2B123%2F%3D",
  );
});
