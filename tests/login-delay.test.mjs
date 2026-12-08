import test from "node:test";
import assert from "node:assert/strict";
import {
  IDENTIFIER_GRACE_FAILURES,
  IP_GRACE_FAILURES,
  LOGIN_DELAY_WINDOW_MS,
  calculateDelayForFailures,
  computeLoginDelayMs,
  countRecentConsecutiveFailures,
} from "../lib/auth/login-delay-math.mjs";

test("progressive delay has zero delay within identifier grace window and scales up to 5000ms", () => {
  assert.equal(IDENTIFIER_GRACE_FAILURES, 3);
  assert.equal(calculateDelayForFailures(0, IDENTIFIER_GRACE_FAILURES), 0);
  assert.equal(calculateDelayForFailures(1, IDENTIFIER_GRACE_FAILURES), 0);
  assert.equal(calculateDelayForFailures(2, IDENTIFIER_GRACE_FAILURES), 0);
  assert.equal(calculateDelayForFailures(3, IDENTIFIER_GRACE_FAILURES), 250);
  assert.equal(calculateDelayForFailures(4, IDENTIFIER_GRACE_FAILURES), 500);
  assert.equal(calculateDelayForFailures(5, IDENTIFIER_GRACE_FAILURES), 1000);
  assert.equal(calculateDelayForFailures(6, IDENTIFIER_GRACE_FAILURES), 2000);
  assert.equal(calculateDelayForFailures(7, IDENTIFIER_GRACE_FAILURES), 4000);
  assert.equal(calculateDelayForFailures(8, IDENTIFIER_GRACE_FAILURES), 5000);
  assert.equal(calculateDelayForFailures(20, IDENTIFIER_GRACE_FAILURES), 5000);
});

test("IP delay uses higher grace threshold and computeLoginDelayMs picks the larger delay", () => {
  assert.equal(IP_GRACE_FAILURES, 20);
  assert.equal(computeLoginDelayMs({ identifierFailures: 1, ipFailures: 19 }), 0);
  assert.equal(computeLoginDelayMs({ identifierFailures: 1, ipFailures: 20 }), 250);
  assert.equal(computeLoginDelayMs({ identifierFailures: 5, ipFailures: 20 }), 1000);
  assert.equal(computeLoginDelayMs({ identifierFailures: 3, ipFailures: 25 }), 5000);
});

test("countRecentConsecutiveFailures ignores failures older than 15 minutes", () => {
  const now = Date.parse("2026-12-08T09:30:00+07:00");
  const attempts = [
    { success: false, createdAt: new Date(now - LOGIN_DELAY_WINDOW_MS - 1000) },
    { success: false, createdAt: new Date(now - LOGIN_DELAY_WINDOW_MS - 60_000) },
    { success: false, createdAt: new Date(now - 5 * 60_000) },
    { success: false, createdAt: new Date(now - 2 * 60_000) },
  ];

  assert.equal(countRecentConsecutiveFailures(attempts, now), 2);
});

test("countRecentConsecutiveFailures resets streak on most recent success regardless of input order", () => {
  const now = Date.parse("2026-12-08T09:30:00+07:00");
  const attempts = [
    { success: false, createdAt: new Date(now - 10 * 60_000) },
    { success: false, createdAt: new Date(now - 1 * 60_000) },
    { success: true, createdAt: new Date(now - 3 * 60_000) },
    { success: false, createdAt: new Date(now - 8 * 60_000) },
  ];

  // Newest is -1m (false), followed by -3m (true) which stops the streak.
  assert.equal(countRecentConsecutiveFailures(attempts, now), 1);

  const endedWithSuccess = [
    { success: false, createdAt: new Date(now - 5 * 60_000) },
    { success: true, createdAt: new Date(now - 10_000) },
  ];
  assert.equal(countRecentConsecutiveFailures(endedWithSuccess, now), 0);
});
