import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { inspectRoomSchedulePdf } from "../lib/room-timetable/pdf-import.ts";

const arguments_ = process.argv.slice(2);
const outputFlag = arguments_.indexOf("--output");
const output = outputFlag >= 0 ? arguments_[outputFlag + 1] : null;
if (outputFlag >= 0) arguments_.splice(outputFlag, 2);
const inputs = arguments_;
if (!inputs.length) {
  console.error("Usage: node --experimental-strip-types scripts/verify-room-schedule-teacher-ocr.mjs <pdf-or-directory> [more-pdfs...] [--output output.json]");
  process.exit(2);
}

const files = [];
for (const input of inputs) {
  const stat = await import("node:fs/promises").then(({ stat }) => stat(input));
  files.push(...(stat.isDirectory()
    ? (await readdir(input)).filter((name) => name.toLowerCase().endsWith(".pdf")).map((name) => path.join(input, name)).sort()
    : [input]));
}
const results = [];
const textUrl = process.env.ROOM_SCHEDULE_OPENTHAI_TEXT_URL ?? "http://127.0.0.1:8765/text";
const healthUrl = new URL("/health", textUrl);
const healthResponse = await fetch(healthUrl);
const health = healthResponse.ok ? await healthResponse.json() : null;
if (!health?.ready || !String(health.primaryModel ?? "").includes("OCR Text")) {
  throw new Error(`OpenThai OCR Text is not ready at ${healthUrl}`);
}
console.log(`Using ${health.primaryModel} at ${healthUrl}`);

for (const file of files) {
  const bytes = new Uint8Array(await readFile(file));
  const preview = await inspectRoomSchedulePdf(bytes, path.basename(file), () => {});
  results.push({
    file: path.basename(file),
    successfulPages: preview.successfulPages,
    failedPages: preview.failedPages,
    warnings: preview.pageWarnings,
    rows: preview.rows.map((row) => ({
      page: row.sourcePage,
      cell: row.sourceCellKey,
      courseCode: row.courseCode,
      className: row.className,
      teacherNameCandidate: row.teacherNameCandidate,
      teacherNameSource: row.sourceWords.some((word) => word.source === "OCR") ? "OCR" : "PDF_TEXT",
      sourceCellText: row.sourceCellText,
    })),
    openThaiTextLines: preview.pages.reduce((sum, page) => sum + page.openThaiTextLineCount, 0),
  });
  const textLines = preview.pages.reduce((sum, page) => sum + page.openThaiTextLineCount, 0);
  console.log(`${path.basename(file)}: ${preview.rows.length} schedule rows, ${preview.rows.filter((row) => row.teacherNameCandidate).length} teacher candidates, ${textLines} OpenThai Text lines, ${preview.failedPages.length} failed pages`);
}

if (output) {
  const { writeFile } = await import("node:fs/promises");
  await writeFile(output, `${JSON.stringify(results, null, 2)}\n`, "utf8");
  console.log(`Wrote ${output}`);
} else {
  console.log(JSON.stringify(results, null, 2));
}
