export interface PeriodHeaderWord {
  text: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface PeriodGridBounds {
  xBoundaries: number[];
  yBoundaries: number[];
  width: number;
  height: number;
}

export interface PeriodTimeRange {
  startTime: string;
  endTime: string;
}

export function extractPeriodTimes(
  words: PeriodHeaderWord[],
  grid: PeriodGridBounds,
): Array<PeriodTimeRange | null>;
