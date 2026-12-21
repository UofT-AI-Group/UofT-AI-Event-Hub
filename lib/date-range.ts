import type { Attendee } from "./attendee-types";

const DAY_MS = 86_400_000;
const DATE_INPUT = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_TIMESTAMP = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?))?(Z|[+-]\d{2}:?\d{2})?$/i;

export type DateRangeField = "start" | "end" | "range";

export type DateRangeError = {
  field: DateRangeField;
  message: string;
};

export type DateRange = {
  start: string | null;
  end: string | null;
  startMs: number | null;
  endExclusiveMs: number | null;
};

export type DateRangeResult =
  | { ok: true; range: DateRange }
  | { ok: false; errors: DateRangeError[]; start: string | null; end: string | null };

export type DateParam = string | string[] | null | undefined;

export const ALL_DATES: DateRange = { start: null, end: null, startMs: null, endExclusiveMs: null };

export function parseUtcDate(value: string): number | null {
  const match = DATE_INPUT.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const ms = Date.UTC(year, month - 1, day);
  const date = new Date(ms);
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null;
  }
  return ms;
}

function readParam(value: DateParam): { value: string | null; repeated: boolean } {
  if (Array.isArray(value)) return { value: null, repeated: value.length > 0 };
  const trimmed = value?.trim() ?? "";
  return { value: trimmed === "" ? null : trimmed, repeated: false };
}

export function parseDateRange(startParam: DateParam, endParam: DateParam): DateRangeResult {
  const start = readParam(startParam);
  const end = readParam(endParam);
  const errors: DateRangeError[] = [];

  const startMs = start.value === null ? null : parseUtcDate(start.value);
  const endMs = end.value === null ? null : parseUtcDate(end.value);

  if (start.repeated) errors.push({ field: "start", message: "Choose a single start date." });
  else if (start.value !== null && startMs === null) {
    errors.push({ field: "start", message: "Start date must be a real date in YYYY-MM-DD format." });
  }
  if (end.repeated) errors.push({ field: "end", message: "Choose a single end date." });
  else if (end.value !== null && endMs === null) {
    errors.push({ field: "end", message: "End date must be a real date in YYYY-MM-DD format." });
  }
  if (errors.length === 0 && startMs !== null && endMs !== null && startMs > endMs) {
    errors.push({ field: "range", message: "Start date must be on or before the end date." });
  }

  if (errors.length > 0) return { ok: false, errors, start: start.value, end: end.value };
  return {
    ok: true,
    range: {
      start: start.value,
      end: end.value,
      startMs,
      endExclusiveMs: endMs === null ? null : endMs + DAY_MS,
    },
  };
}

export function hasBounds(range: DateRange): boolean {
  return range.startMs !== null || range.endExclusiveMs !== null;
}

export function parseTimestamp(value: string | null | undefined): number | null {
  if (!value) return null;
  const match = ISO_TIMESTAMP.exec(value.trim());
  if (!match) return null;
  const [, date, time, zone] = match;
  if (parseUtcDate(date) === null) return null;
  const iso = time ? `${date}T${time}${zone ?? "Z"}` : date;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}

type Dated = Pick<Attendee, "paid_at" | "created_at">;

export function rowTimestamp(row: Dated): number | null {
  return parseTimestamp(row.paid_at ?? row.created_at);
}

export function utcDayKey(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export type DateFilterResult<T> = {
  rows: T[];
  excludedUndated: number;
};

export function filterByDateRange<T extends Dated>(rows: readonly T[], range: DateRange): DateFilterResult<T> {
  if (!hasBounds(range)) return { rows: [...rows], excludedUndated: 0 };
  let excludedUndated = 0;
  const kept = rows.filter((row) => {
    const time = rowTimestamp(row);
    if (time === null) {
      excludedUndated++;
      return false;
    }
    if (range.startMs !== null && time < range.startMs) return false;
    if (range.endExclusiveMs !== null && time >= range.endExclusiveMs) return false;
    return true;
  });
  return { rows: kept, excludedUndated };
}
