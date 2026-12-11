const THAI_DIGITS = "๐๑๒๓๔๕๖๗๘๙";

const OCR_LOOKALIKE_MAP = {
  O: "0",
  o: "0",
  Q: "0",
  D: "0",
  I: "1",
  l: "1",
  "|": "1",
  "!": "1",
  S: "5",
  s: "5",
  B: "8",
  Z: "2",
};

function normalizeThaiDigits(value) {
  return String(value ?? "").replace(/[๐-๙]/g, (digit) => String(THAI_DIGITS.indexOf(digit)));
}

function mapOcrLookalikeDigits(token) {
  return token.replace(/[OoQDIl|!SsBZ]/g, (ch) => OCR_LOOKALIKE_MAP[ch] ?? ch);
}

function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i += 1) dp[i][0] = i;
  for (let j = 0; j <= n; j += 1) dp[0][j] = j;
  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost,
      );
    }
  }
  return dp[m][n];
}

function findUniqueClosestCatalogCode(candidates9, catalogCodes, maxDistance) {
  if (!candidates9.length || !catalogCodes.length) return null;
  const entries = catalogCodes.map((code) => ({
    canonical: code,
    digits: code.replace("-", ""),
  }));

  let bestDistance = Infinity;
  let bestMatches = new Set();

  for (const candidate of candidates9) {
    for (const entry of entries) {
      const dist = levenshtein(candidate, entry.digits);
      if (dist > maxDistance) continue;
      if (dist < bestDistance) {
        bestDistance = dist;
        bestMatches = new Set([entry.canonical]);
      } else if (dist === bestDistance) {
        bestMatches.add(entry.canonical);
      }
    }
  }

  return bestMatches.size === 1 ? [...bestMatches][0] : null;
}

function extractDirectCourseCode(normalized) {
  const separated = /\b(\d{5})\s*[-–—_.~:]\s*(\d{4})\b/.exec(normalized);
  if (separated) {
    return `${separated[1]}-${separated[2]}`;
  }

  const confusedPattern = /(?:^|[^A-Za-z0-9])([0-9OoQDIl|!SsBZ]{5})\s*[-–—_.~:]?\s*([0-9OoQDIl|!SsBZ]{4})(?=$|[^A-Za-z0-9])/g;
  for (const match of normalized.matchAll(confusedPattern)) {
    const rawCombined = `${match[1]}${match[2]}`;
    const realDigitCount = (rawCombined.match(/\d/g) ?? []).length;
    const allZeroLike = /^[0OoQD]+$/.test(rawCombined);
    if (realDigitCount < 5 && !allZeroLike) continue;
    const part1 = mapOcrLookalikeDigits(match[1]);
    const part2 = mapOcrLookalikeDigits(match[2]);
    if (/^\d{5}$/.test(part1) && /^\d{4}$/.test(part2)) {
      return `${part1}-${part2}`;
    }
  }

  const compact9 = /(?<!\d)(\d{5})(\d{4})(?!\d)/.exec(normalized);
  if (compact9) {
    return `${compact9[1]}-${compact9[2]}`;
  }

  return null;
}

function extractFuzzyCandidates(normalized) {
  const candidates = new Set();
  for (const line of normalized.split(/\r?\n/)) {
    const spans = line.match(/[0-9OoQDIl|!SsBZ][0-9OoQDIl|!SsBZ\s\-–—_.~:]{5,14}[0-9OoQDIl|!SsBZ]/g) ?? [];
    for (const span of spans) {
      const realDigitCount = (span.match(/\d/g) ?? []).length;
      const stripped = mapOcrLookalikeDigits(span).replace(/[\s\-–—_.~:]+/g, "");
      if (!/^\d{7,11}$/.test(stripped)) continue;
      const allZero = /^0+$/.test(stripped);
      if (realDigitCount < 4 && !allZero) continue;
      candidates.add(stripped);
    }
  }
  return [...candidates];
}

export function parseCourseCatalogRow(value) {
  const normalized = normalizeThaiDigits(value);
  const match =
    /\b(\d{5})\s*[-–—_.~:]\s*(\d{4})\b/.exec(normalized) ??
    /(?<!\d)(\d{5})(\d{4})(?!\d)/.exec(normalized);
  if (!match) return null;

  const subject = normalized
    .replace(match[0], " ")
    .replace(/[|:;–—-]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .normalize("NFKC");
  return {
    courseCode: `${match[1]}-${match[2]}`,
    subject: subject || null,
    codeStart: match.index,
    codeLength: match[0].length,
  };
}

export function resolveCellCourseCode(value, options = {}) {
  const normalized = normalizeThaiDigits(value);
  const pageCodes = [...new Set((options.pageCourseCodes ?? []).filter((code) => /^\d{5}-\d{4}$/.test(code)))];
  const knownCodes = [...new Set((options.knownCourseCodes ?? []).filter((code) => /^\d{5}-\d{4}$/.test(code)))];
  const pageSet = new Set(pageCodes);
  const knownSet = new Set(knownCodes);

  const directCode = extractDirectCourseCode(normalized);
  if (directCode && (pageSet.has(directCode) || knownSet.has(directCode))) {
    return directCode;
  }

  const fuzzyCandidates = extractFuzzyCandidates(normalized);
  if (directCode) {
    fuzzyCandidates.unshift(directCode.replace("-", ""));
  }

  const pageFuzzy = findUniqueClosestCatalogCode(fuzzyCandidates, pageCodes, 2);
  if (pageFuzzy) return pageFuzzy;

  const knownFuzzy = findUniqueClosestCatalogCode(fuzzyCandidates, knownCodes, 1);
  if (knownFuzzy) return knownFuzzy;

  if (directCode) return directCode;

  if ((/homeroom/i.test(normalized) || /โฮมรูม/u.test(normalized))
    && (pageSet.has("00000-0000") || knownSet.has("00000-0000"))) {
    return "00000-0000";
  }

  return null;
}
