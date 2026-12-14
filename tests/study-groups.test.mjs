import assert from "node:assert/strict";
import test from "node:test";
import {
  extractStudyGroupFromLines,
  isCourseCodeLikeLine,
  isValidStudyGroup,
  knownStudyGroups,
  normalizeStudyGroup,
} from "../lib/room-timetable/study-groups.mjs";
import { getImportBlockingProblems } from "../lib/room-timetable/import-readiness.mjs";

const EXPECTED_CANONICAL_GROUPS = [
  "คธ.101",
  "คธ.102",
  "คธ.201",
  "คธ.202",
  "คธ.302",
  "ทธด.101",
  "ทธด.102",
  "ทธด.201",
  "กบ.101",
  "กบ.102",
  "กต.101",
  "กต.102 ทวิภาคี แผน 2",
  "กฟ.101",
  "กลจ.101",
  "ตปท.201",
  "ตล.101",
  "ตล.102",
  "ตล.103 (ทวิภาคี) แผน 2",
  "บช.101",
];

test("knownStudyGroups includes all 19 canonical groups and each validates and normalizes cleanly", () => {
  assert.equal(knownStudyGroups.length, 19);
  assert.deepEqual(knownStudyGroups, EXPECTED_CANONICAL_GROUPS);

  for (const group of EXPECTED_CANONICAL_GROUPS) {
    assert.equal(isValidStudyGroup(group), true, `Expected ${group} to be valid`);
    assert.equal(normalizeStudyGroup(group), group, `Expected ${group} to normalize to itself`);
    assert.deepEqual(extractStudyGroupFromLines(["21910-1002", group, "ครูผู้สอน"]), {
      className: group,
      lineIndex: 1,
    });
  }
});

test("000 and course-code-like lines are never extracted or validated as study groups", () => {
  const courseLikeInputs = [
    "00000-0000",
    "00000 0000",
    "000000000",
    "0000-0000",
    "OOOOO-0000",
    "OOOOO-OOOO",
    "00000-0000 HomeRoom",
    "HomeRoom",
    "โฮมรูม",
    "2l91O-1002",
    "21910-102",
  ];

  for (const line of courseLikeInputs) {
    assert.equal(isCourseCodeLikeLine(line), true, `Expected ${line} to be course-code-like`);
    assert.equal(isValidStudyGroup(line), false, `Expected ${line} to be invalid study group`);
    assert.equal(normalizeStudyGroup(line), null, `Expected ${line} to normalize to null`);
  }

  for (const invalid of ["000", "101", "คธ.000", "00000-0000\nรวีวรรณ,อนพิช", "000, คธ.202", ""]) {
    assert.equal(isValidStudyGroup(invalid), false, `Expected ${invalid} to be invalid`);
  }

  assert.equal(normalizeStudyGroup("000"), null);
  assert.equal(normalizeStudyGroup("00000-0000\nรวีวรรณ,อนพิช"), null);
  assert.deepEqual(extractStudyGroupFromLines(["00000-0000", "รวีวรรณ,อนพิช"]), {
    className: null,
    lineIndex: -1,
  });
  assert.deepEqual(extractStudyGroupFromLines(["00000-0000", "HomeRoom", "คธ.202", "รวีวรรณ,อนพิช"]), {
    className: "คธ.202",
    lineIndex: 2,
  });
});

test("deduplication and truncation restoration work for comma-separated and dual-track groups", () => {
  assert.equal(normalizeStudyGroup("คธ.202,คธ.202"), "คธ.202");
  assert.equal(normalizeStudyGroup("ทธด.101,ทธด.101"), "ทธด.101");
  assert.equal(normalizeStudyGroup("คธ.101,คธ.101"), "คธ.101");

  assert.equal(normalizeStudyGroup("ทธด.102,ทธด.10.."), "ทธด.102");
  assert.equal(normalizeStudyGroup("ทธด.101,ทธด.10.."), "ทธด.101");
  assert.equal(normalizeStudyGroup("ตล.103 (ทวิภาค.."), "ตล.103 (ทวิภาคี) แผน 2");
  assert.equal(normalizeStudyGroup("กต.102 ทวิภาค.."), "กต.102 ทวิภาคี แผน 2");
  assert.equal(normalizeStudyGroup("คธ.101, คธ.102"), "คธ.101, คธ.102");
});

test("OCR lookalike characters, missing dots, Thai digits, and minor prefix typos recover cleanly", () => {
  assert.equal(normalizeStudyGroup("คธ202"), "คธ.202");
  assert.equal(normalizeStudyGroup("คธ.2O2"), "คธ.202");
  assert.equal(normalizeStudyGroup("กฟ.1O1"), "กฟ.101");
  assert.equal(normalizeStudyGroup("คธ.๒๐๒"), "คธ.202");
  assert.equal(normalizeStudyGroup("คซ.202"), "คธ.202");
});

test("evening classes with no study group return className null while preserving teacher line detection", () => {
  const lines = "31910-0001\nรวีวรรณ".split(/\r?\n/);
  const extracted = extractStudyGroupFromLines(lines);
  assert.deepEqual(extracted, { className: null, lineIndex: -1 });
  assert.equal(normalizeStudyGroup("31910-0001\nรวีวรรณ"), null);

  const teacherCandidate =
    lines
      .slice(extracted.lineIndex >= 0 ? extracted.lineIndex + 1 : 0)
      .map((line) => line.trim())
      .find((line) => !isCourseCodeLikeLine(line) && /[\u0E00-\u0E7F]/u.test(line) && !/\p{N}/u.test(line)) ?? null;
  assert.equal(teacherCandidate, "รวีวรรณ");
});

test("future valid groups are accepted and normalized without colliding with existing groups", () => {
  assert.equal(normalizeStudyGroup("บช.201"), "บช.201");
  assert.equal(normalizeStudyGroup("คธ.301"), "คธ.301");
  assert.equal(normalizeStudyGroup("บช201"), "บช.201");

  assert.equal(isValidStudyGroup("บช.201"), true);
  assert.equal(isValidStudyGroup("คธ.301"), true);
  assert.equal(isValidStudyGroup("บช201"), true);
});

test("getImportBlockingProblems blocks invalid className 000 while allowing null and คธ.202", () => {
  const baseRow = {
    roomId: "room-243",
    courseCode: "00000-0000",
    subject: "กิจกรรมโฮมรูม",
    dayOfWeek: "WEDNESDAY",
    startTime: "13:00",
    endTime: "14:00",
    effectiveFrom: null,
    effectiveTo: null,
  };

  assert.equal(getImportBlockingProblems({ ...baseRow, className: "000" }).includes("ตรวจกลุ่มเรียน"), true);
  assert.deepEqual(getImportBlockingProblems({ ...baseRow, className: null }), []);
  assert.deepEqual(getImportBlockingProblems({ ...baseRow, className: "คธ.202" }), []);
});
