import test from "node:test";
import assert from "node:assert/strict";
import {
  buildImportErrorCsv,
  normalizeImportRows,
  parseCsvText,
} from "../lib/users/import-parser.mjs";

test("parseCsvText handles UTF-8 BOM, quoted values, and Thai/English headers", () => {
  const csv =
    '\uFEFFรหัสนักศึกษา,คำนำหน้า,ชื่อ,นามสกุล,ห้องเรียน,แผนก,อีเมล\r\n' +
    '671001,นาย,กิตติ,"ใจดี, มาก",ปวช. 3/1,เทคโนโลยีสารสนเทศ,671001@panitthon.ac.th\r\n';

  const parsed = parseCsvText(csv);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].studentId, "671001");
  assert.equal(parsed[0].prefix, "นาย");
  assert.equal(parsed[0].firstName, "กิตติ");
  assert.equal(parsed[0].lastName, "ใจดี, มาก");
  assert.equal(parsed[0].classRoom, "ปวช. 3/1");
  assert.equal(parsed[0].email, "671001@panitthon.ac.th");
});

test("normalizeImportRows defaults username to studentId, flags placeholder email, and catches duplicates", () => {
  const rows = normalizeImportRows([
    {
      rowNumber: 2,
      studentId: "671001",
      firstName: "กานดา",
      lastName: "เรียนดี",
    },
    {
      rowNumber: 3,
      studentId: "671001",
      firstName: "ซ้ำ",
      lastName: "รหัส",
      email: "dup@panitthon.ac.th",
    },
    {
      rowNumber: 4,
      studentId: "671002",
      firstName: "",
      lastName: "ขาดชื่อ",
      email: "not-an-email",
    },
  ]);

  assert.equal(rows[0].valid, true);
  assert.equal(rows[0].username, "671001");
  assert.equal(rows[0].email, "671001@student.itkms.local");
  assert.equal(rows[0].emailIsPlaceholder, true);
  assert.equal(rows[0].warnings.length, 1);

  assert.equal(rows[1].valid, false);
  assert.ok(rows[1].errors.some((e) => e.includes("ซ้ำกับแถวที่ 2")));

  assert.equal(rows[2].valid, false);
  assert.ok(rows[2].errors.some((e) => e.includes("ชื่อจริง")));
  assert.ok(rows[2].errors.some((e) => e.includes("อีเมล")));
});

test("buildImportErrorCsv outputs UTF-8 BOM and escaped error rows", () => {
  const csv = buildImportErrorCsv([
    {
      rowNumber: 3,
      studentId: "671001",
      username: "671001",
      firstName: "ซ้ำ",
      lastName: "รหัส",
      email: "dup@panitthon.ac.th",
      errors: ["รหัสนักศึกษาซ้ำกับแถวที่ 2"],
    },
  ]);

  assert.ok(csv.startsWith("\uFEFF"));
  assert.ok(csv.includes("รหัสนักศึกษาซ้ำกับแถวที่ 2"));
});
