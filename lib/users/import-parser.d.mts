export type RawImportRecord = {
  rowNumber?: number;
  studentId?: string;
  prefix?: string;
  firstName?: string;
  lastName?: string;
  classRoom?: string;
  department?: string;
  email?: string;
  username?: string;
};

export type NormalizedImportRow = {
  rowNumber: number;
  studentId: string;
  username: string;
  email: string;
  emailIsPlaceholder: boolean;
  prefix: string | null;
  firstName: string;
  lastName: string;
  classRoom: string | null;
  department: string | null;
  errors: string[];
  warnings: string[];
  valid: boolean;
};

export function normalizeImportHeader(rawHeader: unknown): string | null;
export function parseCsvMatrix(source: string): string[][];
export function mapMatrixToRecords(matrix: unknown[][]): RawImportRecord[];
export function parseCsvText(source: string): RawImportRecord[];
export function normalizeImportRows(rawRecords: readonly RawImportRecord[]): NormalizedImportRow[];
export function buildImportErrorCsv(
  failedRows: ReadonlyArray<{
    rowNumber?: number;
    studentId?: string;
    username?: string;
    firstName?: string;
    lastName?: string;
    email?: string;
    errors?: string[];
    error?: string;
  }>,
): string;
