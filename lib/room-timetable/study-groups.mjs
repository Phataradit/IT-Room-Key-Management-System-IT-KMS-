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

export const knownStudyGroups = [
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

function normalizeThaiDigits(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/[๐-๙]/g, (digit) => String(THAI_DIGITS.indexOf(digit)));
}

function normalizeWhitespace(value) {
  return normalizeThaiDigits(value).replace(/\s+/g, " ").trim();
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

function sharesThaiCharacter(a, b) {
  const chars = new Set([...a]);
  for (const ch of b) {
    if (chars.has(ch)) return true;
  }
  return false;
}

const knownGroupEntries = knownStudyGroups.map((canonical) => {
  const normalized = normalizeWhitespace(canonical);
  const match = /^([\u0E01-\u0E2E][\u0E01-\u0E4E]{1,7})\.(\d{2,3})(?:\s+(.+))?$/u.exec(normalized);
  if (!match) {
    throw new Error(`Invalid canonical study group: ${canonical}`);
  }
  return {
    canonical,
    normalized,
    prefix: match[1],
    digits: match[2],
    base: `${match[1]}.${match[2]}`,
    compact: `${match[1]}${match[2]}`,
    suffix: match[3] ?? "",
  };
});

const knownNormalizedSet = new Set(knownGroupEntries.map((entry) => entry.normalized));

/**
 * Detect lines that represent a course code (exact, OCR-lookalike, spaced,
 * missing-dash, or truncated) or a HomeRoom label so they are never misparsed
 * as a study group (e.g. `000` from `00000-0000`) or teacher name.
 */
export function isCourseCodeLikeLine(line) {
  if (typeof line !== "string") return false;
  const normalized = normalizeWhitespace(line);
  if (!normalized) return false;

  if (/home\s*room/i.test(normalized) || /โฮมรูม/u.test(normalized)) {
    return true;
  }

  if (/(?:^|[^\dA-Za-z])\d{4,5}\s*[-–—_.~:\s]?\s*\d{3,4}(?=$|[^\dA-Za-z])/u.test(normalized)) {
    return true;
  }

  const lookalikePattern =
    /(?:^|[^A-Za-z0-9])([0-9OoQDIl|!SsBZ]{4,5})\s*[-–—_.~:\s]?\s*([0-9OoQDIl|!SsBZ]{3,4})(?=$|[^A-Za-z0-9])/g;
  for (const match of normalized.matchAll(lookalikePattern)) {
    const combined = `${match[1]}${match[2]}`;
    const realDigitCount = (combined.match(/\d/g) ?? []).length;
    const allZeroLike = /^[0OoQD]+$/.test(combined);
    if (realDigitCount >= 4 || allZeroLike) {
      return true;
    }
  }

  return false;
}

export function isValidStudyGroup(value) {
  if (typeof value !== "string") return false;
  const normalized = normalizeWhitespace(value);
  if (!normalized) return false;
  if (isCourseCodeLikeLine(normalized)) return false;
  if (/^[\d\s.,\-–—_:;()]+$/.test(normalized)) return false;

  const segments = normalized.split(",").map((segment) => segment.trim());
  if (!segments.length || segments.some((segment) => !segment)) return false;

  for (const segment of segments) {
    if (isCourseCodeLikeLine(segment)) return false;
    if (knownNormalizedSet.has(segment)) continue;

    const match = /^([\u0E01-\u0E2E][\u0E01-\u0E4E]{1,7})\.?(\d{2,3})(?:\s+(.+))?$/u.exec(segment);
    if (!match) return false;
    const digits = match[2];
    if (/^0+$/.test(digits)) return false;
  }

  return true;
}

function resolveKnownSegment(prefix, digits, suffix, wasTruncated, previouslyResolved) {
  const base = `${prefix}.${digits}`;

  if (base === "ตล.103" && suffix.includes("ทวิภาค")) {
    return "ตล.103 (ทวิภาคี) แผน 2";
  }
  if (base === "กต.102" && suffix.includes("ทวิภาค")) {
    return "กต.102 ทวิภาคี แผน 2";
  }

  if (wasTruncated) {
    const priorMatch = previouslyResolved.find((item) => normalizeWhitespace(item).startsWith(base));
    if (priorMatch) return priorMatch;
  }

  const exactBaseMatches = knownGroupEntries.filter((entry) => entry.base === base);
  if (exactBaseMatches.length === 1) {
    const entry = exactBaseMatches[0];
    if (!suffix) return entry.canonical;
    if (entry.suffix && (entry.suffix.includes(suffix) || suffix.includes("ทวิภาค"))) {
      return entry.canonical;
    }
    return `${base} ${suffix}`;
  }

  const compact = `${prefix}${digits}`;
  let bestDistance = Infinity;
  let bestEntries = [];
  for (const entry of knownGroupEntries) {
    if (!sharesThaiCharacter(prefix, entry.prefix)) continue;
    // Keep distinct valid 3-digit numbers (e.g. future group บช.201 vs บช.101) intact.
    if (digits.length === 3 && entry.digits !== digits) continue;
    const dist = levenshtein(compact, entry.compact);
    if (dist > 1) continue;
    if (dist < bestDistance) {
      bestDistance = dist;
      bestEntries = [entry];
    } else if (dist === bestDistance) {
      bestEntries.push(entry);
    }
  }

  if (bestEntries.length === 1) {
    const entry = bestEntries[0];
    if (!suffix) return entry.canonical;
    if (entry.suffix && (entry.suffix.includes(suffix) || suffix.includes("ทวิภาค"))) {
      return entry.canonical;
    }
    return `${entry.base} ${suffix}`;
  }

  if (wasTruncated && digits.length < 3) {
    return null;
  }

  return suffix ? `${base} ${suffix}` : base;
}

export function normalizeStudyGroup(rawText) {
  if (typeof rawText !== "string") return null;
  const normalized = normalizeWhitespace(rawText);
  if (!normalized) return null;
  if (isCourseCodeLikeLine(normalized)) return null;
  if (/^\d+$/.test(normalized)) return null;

  const rawSegments = normalized.split(",").map((segment) => segment.trim()).filter(Boolean);
  if (!rawSegments.length) return null;

  const resolved = [];
  const seen = new Set();

  for (const segment of rawSegments) {
    if (isCourseCodeLikeLine(segment)) continue;
    const stripped = segment.replace(/(?:\.{2,}|…+)\s*$/u, "").trim();
    const wasTruncated = stripped !== segment;
    if (!stripped) continue;

    const match =
      /^([\u0E01-\u0E2E][\u0E01-\u0E4E]{1,7})(?:\s*\.\s*|\s*)([0-9OoQDIl|!SsBZ]{2,3})(?:(?:\s+|(?=\())(.+))?$/u.exec(
        stripped,
      );
    if (!match) continue;

    const rawDigits = match[2];
    if (!/\d/.test(rawDigits)) continue;
    const digits = mapOcrLookalikeDigits(rawDigits);
    if (!/^\d{2,3}$/.test(digits) || /^0+$/.test(digits)) continue;

    const prefix = match[1];
    const suffix = (match[3] ?? "").trim();
    const group = resolveKnownSegment(prefix, digits, suffix, wasTruncated, resolved);
    if (group && !seen.has(group)) {
      seen.add(group);
      resolved.push(group);
    }
  }

  return resolved.length ? resolved.join(", ") : null;
}

export function extractStudyGroupFromLines(lines) {
  if (!Array.isArray(lines)) {
    return { className: null, lineIndex: -1 };
  }
  for (let i = 0; i < lines.length; i += 1) {
    const line = typeof lines[i] === "string" ? lines[i] : "";
    if (isCourseCodeLikeLine(line)) continue;
    const className = normalizeStudyGroup(line);
    if (className) {
      return { className, lineIndex: i };
    }
  }
  return { className: null, lineIndex: -1 };
}
