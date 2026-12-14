export const knownStudyGroups: string[];

export function isCourseCodeLikeLine(line: string): boolean;

export function isValidStudyGroup(value: string): boolean;

export function normalizeStudyGroup(rawText: string): string | null;

export interface ExtractedStudyGroup {
  className: string | null;
  lineIndex: number;
}

export function extractStudyGroupFromLines(lines: string[]): ExtractedStudyGroup;
