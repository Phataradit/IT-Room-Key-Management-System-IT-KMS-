import test from "node:test";
import assert from "node:assert/strict";
import {
  buildCsvDocument,
  formatBangkokCsvDateTime,
  sanitizeCsvCell,
} from "../lib/export/csv.mjs";

test("sanitizeCsvCell handles null, escaping, quotes, and formula injection", () => {
  assert.equal(sanitizeCsvCell(null), "");
  assert.equal(sanitizeCsvCell(undefined), "");
  assert.equal(sanitizeCsvCell("ห้อง 251"), "ห้อง 251");
  assert.equal(sanitizeCsvCell('a, "b"'), '"a, ""b"""');
  assert.equal(sanitizeCsvCell("=SUM(A1:A2)"), "'=SUM(A1:A2)");
  assert.equal(sanitizeCsvCell("+cmd|' /C calc'!A0"), "'+cmd|' /C calc'!A0");
  assert.equal(sanitizeCsvCell("@RISK"), "'@RISK");
  assert.equal(sanitizeCsvCell("-100"), "'-100");
});

test("buildCsvDocument prepends UTF-8 BOM and joins rows with CRLF", () => {
  const csv = buildCsvDocument(
    ["รหัสห้อง", "ชื่อห้อง"],
    [
      ["251", "ห้องปฏิบัติการ, คอมพิวเตอร์ 1"],
      ["252", "=MALICIOUS()"],
    ],
  );
  assert.ok(csv.startsWith("\uFEFF"));
  const lines = csv.slice(1).split("\r\n");
  assert.equal(lines[0], "รหัสห้อง,ชื่อห้อง");
  assert.equal(lines[1], '251,"ห้องปฏิบัติการ, คอมพิวเตอร์ 1"');
  assert.equal(lines[2], "252,'=MALICIOUS()");
});

test("formatBangkokCsvDateTime formats dates in Asia/Bangkok and handles invalid values", () => {
  assert.equal(formatBangkokCsvDateTime(null), "");
  assert.equal(formatBangkokCsvDateTime("not-a-date"), "");
  const formatted = formatBangkokCsvDateTime(new Date("2026-12-20T01:30:00.000Z"));
  assert.ok(formatted.includes("08:30:00"));
});
