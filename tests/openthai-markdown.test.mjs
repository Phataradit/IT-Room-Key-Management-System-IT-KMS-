import assert from "node:assert/strict";
import test from "node:test";
import { teacherFromOpenThaiMarkdown } from "../lib/room-timetable/openthai-markdown.mjs";

test("OpenThai table cells provide a teacher name for the matching course and group", () => {
  const markdown = '<table><tr><td>21910-1001 คธ.101 อาจารย์สมหญิง ใจดี</td></tr></table>';
  assert.equal(teacherFromOpenThaiMarkdown(markdown, "21910-1001", "คธ.101"), "อาจารย์สมหญิง ใจดี");
});

test("OpenThai teacher lookup accepts Thai digits and does not cross-match another course", () => {
  const markdown = '<table><tr><td>21910-1001 คธ.๑๐๑ อาจารย์สมหญิง ใจดี</td></tr><tr><td>21910-1002 คธ.๑๐๑ อาจารย์มานะ ตัวอย่าง</td></tr></table>';
  assert.equal(teacherFromOpenThaiMarkdown(markdown, "21910-1001", "คธ.101"), "อาจารย์สมหญิง ใจดี");
  assert.equal(teacherFromOpenThaiMarkdown(markdown, "21910-9999", "คธ.101"), null);
});

test("OpenThai can read a teacher in a course cell that has no class code", () => {
  const markdown = '<table><tr><td>31910-0001 รวีวรรณ</td></tr></table>';
  assert.equal(teacherFromOpenThaiMarkdown(markdown, "31910-0001", null), "อาจารย์รวีวรรณ");
});

test("OpenThai can recover a class-group OCR typo from the matching course cell", () => {
  const markdown = '<table><tr><td>21910-1002 คธ.201 รวีวรรณ</td></tr></table>';
  assert.equal(teacherFromOpenThaiMarkdown(markdown, "21910-1002", "คช.201"), "รวีวรรณ");
});

test("Course catalogue text in a neighboring cell is not mistaken for a teacher", () => {
  const markdown = '<table><tr><td>31910-0001</td><td>ระบบปฏิบัติการและบำรุงรักษาคอมพิวเตอร์</td></tr></table>';
  assert.equal(teacherFromOpenThaiMarkdown(markdown, "31910-0001", null), null);
});
