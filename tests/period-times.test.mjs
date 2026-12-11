import test from "node:test";
import assert from "node:assert/strict";
import { extractPeriodTimes } from "../lib/room-timetable/period-times.mjs";

function makeGrid(columns = 13) {
  const startX = 160;
  const colWidth = 60;
  const xBoundaries = Array.from({ length: columns + 1 }, (_, index) => startX + index * colWidth);
  return {
    xBoundaries,
    yBoundaries: [430, 490, 550, 610, 670, 730, 790, 850],
    width: 1000,
    height: 1000,
  };
}

function makeExpected13() {
  return Array.from({ length: 13 }, (_, index) => ({
    startTime: `${String(8 + index).padStart(2, "0")}:00`,
    endTime: `${String(9 + index).padStart(2, "0")}:00`,
  }));
}

test("extractPeriodTimes parses inline OpenThai OCR tokens across all 13 periods", () => {
  const grid = makeGrid(13);
  const words = [
    // Assembly column before xBoundaries[0] must not pollute period 1
    { text: "07:30-08:00", x0: 102, y0: 365, x1: 158, y1: 382 },
    ...Array.from({ length: 13 }, (_, index) => {
      const left = grid.xBoundaries[index];
      const start = `${String(8 + index).padStart(2, "0")}:00`;
      const end = `${String(9 + index).padStart(2, "0")}:00`;
      return {
        text: `${start}-${end}`,
        x0: left + 4,
        y0: 365,
        x1: left + 56,
        y1: 382,
      };
    }),
  ];

  assert.deepEqual(extractPeriodTimes(words, grid), makeExpected13());
});

test("extractPeriodTimes supports spaced ranges, dot separators, and Thai digits", () => {
  const grid = makeGrid(4);
  const words = [
    { text: "08:00 - 09:00", x0: 164, y0: 365, x1: 216, y1: 382 },
    { text: "09.00-10.00", x0: 224, y0: 365, x1: 276, y1: 382 },
    { text: "๑๐:๐๐ - ๑๑:๐๐", x0: 284, y0: 365, x1: 336, y1: 382 },
    { text: "1100-1200", x0: 344, y0: 365, x1: 396, y1: 382 },
  ];

  assert.deepEqual(extractPeriodTimes(words, grid), [
    { startTime: "08:00", endTime: "09:00" },
    { startTime: "09:00", endTime: "10:00" },
    { startTime: "10:00", endTime: "11:00" },
    { startTime: "11:00", endTime: "12:00" },
  ]);
});

test("extractPeriodTimes remains backward-compatible with split tokens and standalone dashes", () => {
  const grid = makeGrid(2);
  const words = [
    { text: "08:00", x0: 164, y0: 365, x1: 184, y1: 382 },
    { text: "-", x0: 188, y0: 365, x1: 192, y1: 382 },
    { text: "09:00", x0: 196, y0: 365, x1: 216, y1: 382 },
    { text: "09:00", x0: 224, y0: 365, x1: 244, y1: 382 },
    { text: "10:00", x0: 256, y0: 365, x1: 276, y1: 382 },
  ];

  assert.deepEqual(extractPeriodTimes(words, grid), [
    { startTime: "08:00", endTime: "09:00" },
    { startTime: "09:00", endTime: "10:00" },
  ]);
});

test("extractPeriodTimes splits merged multi-column OpenThai OCR lines proportionally", () => {
  const grid = makeGrid(3);
  const words = [
    { text: "08:00-09:00 09:00-10:00 10:00-11:00", x0: 162, y0: 365, x1: 338, y1: 382 },
  ];

  assert.deepEqual(extractPeriodTimes(words, grid), [
    { startTime: "08:00", endTime: "09:00" },
    { startTime: "09:00", endTime: "10:00" },
    { startTime: "10:00", endTime: "11:00" },
  ]);
});

test("extractPeriodTimes interpolates unreadable columns from adjacent 60-minute periods", () => {
  const grid = makeGrid(5);
  const words = [
    { text: "08:00-09:00", x0: 164, y0: 365, x1: 216, y1: 382 },
    { text: "10:00-11:00", x0: 284, y0: 365, x1: 336, y1: 382 },
  ];

  assert.deepEqual(extractPeriodTimes(words, grid), [
    { startTime: "08:00", endTime: "09:00" },
    { startTime: "09:00", endTime: "10:00" },
    { startTime: "10:00", endTime: "11:00" },
    { startTime: "11:00", endTime: "12:00" },
    { startTime: "12:00", endTime: "13:00" },
  ]);
});

test("extractPeriodTimes falls back to standard 13 college periods when header text is missing", () => {
  const grid = makeGrid(13);
  assert.deepEqual(extractPeriodTimes([], grid), makeExpected13());
});
