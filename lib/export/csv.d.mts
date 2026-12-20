export function sanitizeCsvCell(value: unknown): string;

export function buildCsvDocument(
  headers: ReadonlyArray<string>,
  rows: ReadonlyArray<ReadonlyArray<unknown>>,
): string;

export function formatBangkokCsvDateTime(value: Date | string | null | undefined): string;
