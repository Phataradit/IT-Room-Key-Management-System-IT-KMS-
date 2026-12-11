export interface ParsedCourseCatalogRow {
  courseCode: string;
  subject: string | null;
  codeStart: number;
  codeLength: number;
}

export interface ResolveCourseCodeOptions {
  pageCourseCodes?: string[];
  knownCourseCodes?: string[];
}

export function parseCourseCatalogRow(value: string): ParsedCourseCatalogRow | null;

export function resolveCellCourseCode(
  value: string,
  options?: ResolveCourseCodeOptions,
): string | null;
