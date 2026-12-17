import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  QR_IMAGE_UPLOAD_ALLOWED_ROLES,
  canUploadQrImage,
} from "../lib/auth/qr-upload-policy.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");

function readProjectFile(relativePath) {
  return readFileSync(path.join(projectRoot, relativePath), "utf8");
}

test("QR_IMAGE_UPLOAD_ALLOWED_ROLES is frozen and allows only TEACHER and ADMIN", () => {
  assert.equal(Object.isFrozen(QR_IMAGE_UPLOAD_ALLOWED_ROLES), true);
  assert.deepEqual([...QR_IMAGE_UPLOAD_ALLOWED_ROLES], ["TEACHER", "ADMIN"]);
});

test("canUploadQrImage allows only TEACHER and ADMIN (fail-closed)", () => {
  assert.equal(canUploadQrImage("TEACHER"), true);
  assert.equal(canUploadQrImage("ADMIN"), true);

  assert.equal(canUploadQrImage("STUDENT"), false);
  assert.equal(canUploadQrImage("student"), false);
  assert.equal(canUploadQrImage("teacher"), false);
  assert.equal(canUploadQrImage("admin"), false);
  assert.equal(canUploadQrImage("STAFF"), false);
  assert.equal(canUploadQrImage(""), false);
  assert.equal(canUploadQrImage(null), false);
  assert.equal(canUploadQrImage(undefined), false);
});

test("camera-only QrScanner contains no file upload input or image decoding fallback", () => {
  const scannerSource = readProjectFile("components/qr/qr-scanner.tsx");
  assert.equal(scannerSource.includes('type="file"'), false);
  assert.equal(scannerSource.includes("decodeFromImageElement"), false);
  assert.equal(scannerSource.includes("createObjectURL"), false);
  assert.equal(scannerSource.includes("scanner-capture-button"), false);
});

test("/scan page gates QrScannerWithUpload behind canUploadQrImage(user.role)", () => {
  const scanPageSource = readProjectFile("app/scan/page.tsx");
  assert.match(scanPageSource, /requireUser\("\/scan"\)/);
  assert.match(scanPageSource, /canUploadQrImage\(user\.role\)/);
  assert.match(scanPageSource, /allowQrImageUpload\s*\?\s*<QrScannerWithUpload\s*\/>\s*:\s*<QrScanner\s*\/>/);
});

test("/rooms/qr awaits requireRole before ensureActiveRoomsHaveQrTokens", () => {
  const roomsQrSource = readProjectFile("app/rooms/qr/page.tsx");
  const requireRoleIndex = roomsQrSource.indexOf("await requireRole(");
  const ensureTokensIndex = roomsQrSource.indexOf("ensureActiveRoomsHaveQrTokens()");
  assert.ok(requireRoleIndex !== -1, "Expected await requireRole(...) in app/rooms/qr/page.tsx");
  assert.ok(ensureTokensIndex !== -1, "Expected ensureActiveRoomsHaveQrTokens() in app/rooms/qr/page.tsx");
  assert.ok(requireRoleIndex < ensureTokensIndex, "Expected requireRole to be awaited before ensureActiveRoomsHaveQrTokens()");
});
