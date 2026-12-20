import test from "node:test";
import assert from "node:assert/strict";
import {
  buildLinePushPayload,
  buildWebhookPayload,
  isValidHttpUrl,
  shouldDispatchChannel,
} from "../lib/notifications/channels.mjs";

test("isValidHttpUrl accepts only http/https URLs", () => {
  assert.equal(isValidHttpUrl("https://example.com/hook"), true);
  assert.equal(isValidHttpUrl("http://localhost:3000/hook"), true);
  assert.equal(isValidHttpUrl("javascript:alert(1)"), false);
  assert.equal(isValidHttpUrl("file:///etc/passwd"), false);
  assert.equal(isValidHttpUrl(""), false);
  assert.equal(isValidHttpUrl(null), false);
});

test("buildLinePushPayload formats Thai priority prefix and truncates safely", () => {
  assert.equal(buildLinePushPayload({ to: "", title: "x", message: "y" }), null);

  const payload = buildLinePushPayload({
    to: "U123456",
    title: "ห้อง 251 เกินเวลา",
    message: "กรุณาคืนกุญแจ",
    priority: "CRITICAL",
    actionUrl: "https://it-kms.example/borrowings",
  });
  assert.equal(payload.to, "U123456");
  assert.equal(payload.messages[0].type, "text");
  assert.ok(payload.messages[0].text.includes("ด่วนมาก"));
  assert.ok(payload.messages[0].text.includes("https://it-kms.example/borrowings"));

  const long = buildLinePushPayload({
    to: "U123",
    title: "T",
    message: "x".repeat(6000),
  });
  assert.ok(long.messages[0].text.length <= 4900);
});

test("buildWebhookPayload returns compatible text/content fields", () => {
  const payload = buildWebhookPayload({
    title: "แจ้งปัญหาห้อง 252",
    message: "แอร์ไม่เย็น",
    priority: "WARNING",
    actionUrl: "/issues",
    timestamp: "2026-12-20T00:00:00.000Z",
  });
  assert.equal(payload.source, "it-kms");
  assert.equal(payload.priority, "WARNING");
  assert.equal(payload.timestamp, "2026-12-20T00:00:00.000Z");
  assert.ok(payload.text.includes("แจ้งปัญหาห้อง 252"));
  assert.equal(payload.text, payload.content);
});

test("shouldDispatchChannel handles disabled or missing targets gracefully", () => {
  assert.equal(shouldDispatchChannel({ enabled: false, target: "https://example.com" }), false);
  assert.equal(shouldDispatchChannel({ enabled: true, target: "   " }), false);
  assert.equal(shouldDispatchChannel({ enabled: true, target: null }), false);
  assert.equal(shouldDispatchChannel({ enabled: true, target: "U12345" }), true);
});
