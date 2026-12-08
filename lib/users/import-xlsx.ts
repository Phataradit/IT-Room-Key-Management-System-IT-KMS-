import "server-only";
import { readSheet } from "read-excel-file/node";
import {
  mapMatrixToRecords,
  parseCsvText,
  type RawImportRecord,
} from "./import-parser.mjs";

export async function parseStudentImportFile(
  fileName: string,
  bytes: Uint8Array,
): Promise<RawImportRecord[]> {
  const lower = fileName.toLowerCase();

  if (lower.endsWith(".csv")) {
    const text = new TextDecoder("utf-8").decode(bytes);
    return parseCsvText(text);
  }

  if (lower.endsWith(".xlsx")) {
    const buffer = Buffer.from(bytes);
    const sheetRows = await readSheet(buffer);
    const matrix = sheetRows.map((row) =>
      row.map((cell) => {
        if (cell === null || cell === undefined) return "";
        if (cell instanceof Date) return cell.toISOString();
        return String(cell).trim();
      }),
    );
    return mapMatrixToRecords(matrix);
  }

  throw new Error("รองรับเฉพาะไฟล์ .csv และ .xlsx เท่านั้น");
}
