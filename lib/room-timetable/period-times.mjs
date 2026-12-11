import { timeToMinutes } from "./time.mjs";
import { getTimetablePeriods } from "./timetable-layout.mjs";

const THAI_DIGITS = "๐๑๒๓๔๕๖๗๘๙";

function normalizeDigits(text) {
  return String(text ?? "")
    .replace(/[๐-๙]/g, (digit) => String(THAI_DIGITS.indexOf(digit)))
    .replace(/：/g, ":");
}

function formatValidTime(hourText, minuteText) {
  const hour = Number(hourText);
  const minute = Number(minuteText);
  if (!Number.isInteger(hour) || !Number.isInteger(minute)) return null;
  if (hour < 0 || hour >= 24 || minute < 0 || minute >= 60 || minute % 15 !== 0) return null;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

function minutesToTime(totalMinutes) {
  const hour = Math.floor(totalMinutes / 60);
  const minute = totalMinutes % 60;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

function matchTimeRanges(normalizedText) {
  const matches = [];
  const colonOrDotRange = /(\d{1,2})[:.](\d{2})\s*[-–—]\s*(\d{1,2})[:.](\d{2})/g;
  for (const match of normalizedText.matchAll(colonOrDotRange)) {
    const startTime = formatValidTime(match[1], match[2]);
    const endTime = formatValidTime(match[3], match[4]);
    if (!startTime || !endTime || startTime >= endTime) continue;
    matches.push({
      startTime,
      endTime,
      index: match.index ?? 0,
      length: match[0].length,
    });
  }
  if (matches.length) return matches;

  const compactRange = /(?<!\d)(\d{3,4})\s*[-–—]\s*(\d{3,4})(?!\d)/g;
  for (const match of normalizedText.matchAll(compactRange)) {
    const startTime = formatValidTime(match[1].slice(0, -2), match[1].slice(-2));
    const endTime = formatValidTime(match[2].slice(0, -2), match[2].slice(-2));
    if (!startTime || !endTime || startTime >= endTime) continue;
    matches.push({
      startTime,
      endTime,
      index: match.index ?? 0,
      length: match[0].length,
    });
  }
  return matches;
}

function extractTimeMarks(normalizedText) {
  const marks = [];
  const pattern = /(?:^|[^\d])(\d{1,2})[:.](\d{2})(?!\d)|(?<!\d)(\d{1,2})(\d{2})\3\4(?!\d)|(?<!\d)(\d{3,4})(?!\d)/g;
  for (const match of normalizedText.matchAll(pattern)) {
    const compactTime = match[5];
    const hour = match[3] ?? (compactTime ? compactTime.slice(0, -2) : match[1]);
    const minute = match[4] ?? (compactTime ? compactTime.slice(-2) : match[2]);
    const time = formatValidTime(hour, minute);
    if (!time) continue;
    marks.push({
      time,
      index: match.index ?? 0,
      length: match[0].length,
    });
  }
  return marks;
}

function findColumnIndex(x, xBoundaries) {
  return xBoundaries.findIndex(
    (left, index) => index < xBoundaries.length - 1 && x >= left && x <= xBoundaries[index + 1],
  );
}

/**
 * Extract period start/end times from timetable header words and column grid lines.
 * Supports inline OpenThai OCR ranges ("08:00-09:00"), per-column split tokens,
 * consecutive 60-minute interpolation, and the standard 13-period college layout.
 */
export function extractPeriodTimes(words, grid) {
  const columnCount = Math.max(0, grid.xBoundaries.length - 1);
  const periods = Array(columnCount).fill(null);
  if (!columnCount) return periods;

  const headerWords = words.filter((word) => {
    const y = (word.y0 + word.y1) / 2;
    return y >= grid.height * 0.33 && y < grid.yBoundaries[0];
  });

  // Pass 1A: Inline time ranges within individual words/lines (e.g. "08:00-09:00").
  for (const word of headerWords) {
    const normalized = normalizeDigits(word.text);
    if (!normalized.length) continue;
    for (const range of matchTimeRanges(normalized)) {
      const x = word.x0 + ((range.index + range.length / 2) / normalized.length) * (word.x1 - word.x0);
      const periodIndex = findColumnIndex(x, grid.xBoundaries);
      if (periodIndex >= 0 && periodIndex < columnCount && !periods[periodIndex]) {
        periods[periodIndex] = { startTime: range.startTime, endTime: range.endTime };
      }
    }
  }

  // Pass 1B: Per-column reconstructed header text for split tokens without standalone dashes.
  for (let index = 0; index < columnCount; index += 1) {
    if (periods[index]) continue;
    const left = grid.xBoundaries[index];
    const right = grid.xBoundaries[index + 1];
    const columnWords = headerWords
      .filter((word) => {
        const centerX = (word.x0 + word.x1) / 2;
        return centerX >= left && centerX <= right;
      })
      .sort((first, second) => first.x0 - second.x0);
    if (!columnWords.length) continue;
    const columnText = normalizeDigits(columnWords.map((word) => word.text).join(" "));
    const ranges = matchTimeRanges(columnText);
    if (ranges.length) {
      periods[index] = { startTime: ranges[0].startTime, endTime: ranges[0].endTime };
      continue;
    }
    const marks = extractTimeMarks(columnText);
    if (marks.length >= 2) {
      const first = marks[0].time;
      const second = marks.find((mark) => mark.time > first)?.time;
      if (second) {
        periods[index] = { startTime: first, endTime: second };
      }
    }
  }

  // Pass 1C: Legacy standalone dash separator matching.
  if (periods.some((period) => period === null)) {
    const timeMarks = headerWords.flatMap((word) => {
      const normalized = normalizeDigits(word.text);
      if (!normalized.length) return [];
      return extractTimeMarks(normalized).map((mark) => ({
        time: mark.time,
        x: word.x0 + ((mark.index + mark.length / 2) / normalized.length) * (word.x1 - word.x0),
      }));
    });
    const separators = headerWords
      .filter((word) => /^[-–—]+$/.test(word.text.trim()))
      .map((word) => ({ x: (word.x0 + word.x1) / 2 }));

    for (const separator of separators) {
      const periodIndex = findColumnIndex(separator.x, grid.xBoundaries);
      if (periodIndex < 0 || periodIndex >= columnCount || periods[periodIndex]) continue;
      const beforeCandidates = timeMarks
        .filter((mark) => mark.x < separator.x)
        .sort((first, second) => second.x - first.x);
      const afterCandidates = timeMarks
        .filter((mark) => mark.x > separator.x)
        .sort((first, second) => first.x - second.x);
      const before = beforeCandidates.find((candidate) =>
        afterCandidates.some((after) => candidate.time < after.time));
      const after = before
        ? afterCandidates.find((candidate) => before.time < candidate.time)
        : undefined;
      if (!before || !after || before.time >= after.time) continue;
      periods[periodIndex] = { startTime: before.time, endTime: after.time };
    }
  }

  // Pass 2: Interpolate missing 60-minute columns from majority-consistent anchors.
  if (periods.some((period) => period === null)) {
    const anchors = periods.flatMap((period, index) => {
      if (!period) return [];
      const start = timeToMinutes(period.startTime);
      const end = timeToMinutes(period.endTime);
      if (end - start !== 60) return [];
      return [{ index, start, origin: start - index * 60 }];
    });
    if (anchors.length) {
      const originCounts = new Map();
      for (const anchor of anchors) {
        originCounts.set(anchor.origin, (originCounts.get(anchor.origin) ?? 0) + 1);
      }
      const bestAnchor = anchors.reduce((best, candidate) => {
        const candidateCount = originCounts.get(candidate.origin) ?? 0;
        const bestCount = originCounts.get(best.origin) ?? 0;
        return candidateCount > bestCount ? candidate : best;
      });
      for (let index = 0; index < columnCount; index += 1) {
        if (periods[index]) continue;
        const start = bestAnchor.start + (index - bestAnchor.index) * 60;
        const end = start + 60;
        if (start >= 0 && end < 24 * 60) {
          periods[index] = {
            startTime: minutesToTime(start),
            endTime: minutesToTime(end),
          };
        }
      }
    }
  }

  // Pass 3: Fallback to standard 13 college periods (08:00-21:00) when grid has 13 columns.
  if (columnCount === 13 && periods.some((period) => period === null)) {
    const standardPeriods = getTimetablePeriods();
    for (let index = 0; index < 13; index += 1) {
      if (!periods[index]) {
        periods[index] = {
          startTime: minutesToTime(standardPeriods[index].start),
          endTime: minutesToTime(standardPeriods[index].end),
        };
      }
    }
  }

  return periods;
}
