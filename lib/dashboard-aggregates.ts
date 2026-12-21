import type { Attendee } from "./attendee-types";
import { type DateRange, parseUtcDate, rowTimestamp, utcDayKey } from "./date-range";

const DAY_MS = 86_400_000;
const MAX_DAY_BUCKETS = 31;
const MAX_WEEK_BUCKETS = 26;
const MAX_MONTH_BUCKETS = 36;
const MAX_YEAR_BUCKETS = 60;

type PaymentRow = Pick<Attendee, "status" | "ticket_type" | "amount_cents" | "currency" | "paid_at" | "created_at">;

export type CurrencyTotal = { currency: string; cents: number };
export type TicketTypeCount = { label: string; count: number };

export type PaymentSummary = {
  totalRows: number;
  succeededCount: number;
  revenue: CurrencyTotal[];
  ticketTypes: TicketTypeCount[];
};

export type SalesGrouping = "day" | "week" | "month" | "year";

export type SalesBucket = {
  key: string;
  label: string;
  description: string;
  count: number;
};

export type SalesTimeline = {
  grouping: SalesGrouping;
  buckets: SalesBucket[];
  total: number;
  undated: number;
};

export type ChartScale = { max: number; ticks: number[] };

function isSucceeded(row: Pick<Attendee, "status">) {
  return row.status === "succeeded";
}

export function summarizePayments(rows: readonly PaymentRow[]): PaymentSummary {
  const revenue = new Map<string, number>();
  const ticketTypes = new Map<string, number>();
  let succeededCount = 0;
  for (const row of rows) {
    if (!isSucceeded(row)) continue;
    succeededCount++;
    const type = row.ticket_type || "Unknown";
    ticketTypes.set(type, (ticketTypes.get(type) ?? 0) + 1);
    if (row.amount_cents !== null) {
      const currency = row.currency || "";
      revenue.set(currency, (revenue.get(currency) ?? 0) + row.amount_cents);
    }
  }
  return {
    totalRows: rows.length,
    succeededCount,
    revenue: [...revenue].map(([currency, cents]) => ({ currency, cents })),
    ticketTypes: [...ticketTypes]
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => a.label.localeCompare(b.label)),
  };
}

export function ticketMix(summary: Pick<PaymentSummary, "ticketTypes">): TicketTypeCount[] {
  return [...summary.ticketTypes].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

export function sharePercent(count: number, total: number): number {
  if (!Number.isFinite(count) || !Number.isFinite(total) || total <= 0 || count <= 0) return 0;
  return Math.round((count / total) * 100);
}

export function chartScale(maxValue: number): ChartScale {
  const safeMax = Number.isFinite(maxValue) && maxValue > 0 ? maxValue : 0;
  const raw = safeMax / 4;
  let step = 1;
  if (raw > 1) {
    const power = 10 ** Math.floor(Math.log10(raw));
    step = [1, 2, 5, 10].map((multiple) => multiple * power).find((candidate) => candidate >= raw) ?? 10 * power;
  }
  return { max: step * 4, ticks: [4, 3, 2, 1, 0].map((index) => step * index) };
}

function dayStart(ms: number) {
  return Math.floor(ms / DAY_MS) * DAY_MS;
}

function bucketStart(ms: number, grouping: SalesGrouping) {
  const date = new Date(ms);
  if (grouping === "day") return dayStart(ms);
  if (grouping === "week") return dayStart(ms) - ((date.getUTCDay() + 6) % 7) * DAY_MS;
  if (grouping === "month") return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1);
  return Date.UTC(date.getUTCFullYear(), 0, 1);
}

function nextBucket(ms: number, grouping: SalesGrouping) {
  const date = new Date(ms);
  if (grouping === "day") return ms + DAY_MS;
  if (grouping === "week") return ms + 7 * DAY_MS;
  if (grouping === "month") return Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1);
  return Date.UTC(date.getUTCFullYear() + 1, 0, 1);
}

function bucketCount(start: number, end: number, grouping: SalesGrouping) {
  let count = 0;
  for (let cursor = bucketStart(start, grouping); cursor < end; cursor = nextBucket(cursor, grouping)) {
    count++;
    if (count > MAX_YEAR_BUCKETS * 12) break;
  }
  return count;
}

function chooseGrouping(start: number, end: number): SalesGrouping {
  if (bucketCount(start, end, "day") <= MAX_DAY_BUCKETS) return "day";
  if (bucketCount(start, end, "week") <= MAX_WEEK_BUCKETS) return "week";
  if (bucketCount(start, end, "month") <= MAX_MONTH_BUCKETS) return "month";
  return "year";
}

function formatter(options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "UTC", ...options });
}

const weekdayLabel = formatter({ weekday: "short" });
const shortDate = formatter({ month: "short", day: "numeric" });
const fullDate = formatter({ month: "short", day: "numeric", year: "numeric" });
const weekdayFullDate = formatter({ weekday: "short", month: "short", day: "numeric", year: "numeric" });
const monthLabel = formatter({ month: "short" });
const monthYear = formatter({ month: "short", year: "numeric" });

function labelBucket(ms: number, grouping: SalesGrouping, spanDays: number, sameYear: boolean) {
  const date = new Date(ms);
  if (grouping === "day") {
    return {
      label: spanDays <= 7 ? weekdayLabel.format(date) : shortDate.format(date),
      description: weekdayFullDate.format(date),
    };
  }
  if (grouping === "week") return { label: shortDate.format(date), description: `Week of ${fullDate.format(date)}` };
  if (grouping === "month") {
    return { label: sameYear ? monthLabel.format(date) : monthYear.format(date), description: monthYear.format(date) };
  }
  const year = String(date.getUTCFullYear());
  return { label: year, description: year };
}

export function salesTimeline(rows: readonly PaymentRow[], range: Pick<DateRange, "startMs" | "endExclusiveMs">): SalesTimeline {
  const times: number[] = [];
  let undated = 0;
  for (const row of rows) {
    if (!isSucceeded(row)) continue;
    const time = rowTimestamp(row);
    if (time === null) undated++;
    else times.push(time);
  }
  if (times.length === 0) return { grouping: "day", buckets: [], total: 0, undated };

  const dataStart = dayStart(Math.min(...times));
  const dataEnd = dayStart(Math.max(...times)) + DAY_MS;
  let start = range.startMs ?? dataStart;
  let end = range.endExclusiveMs ?? dataEnd;
  let grouping = chooseGrouping(start, end);
  if (grouping === "year" && bucketCount(start, end, "year") > MAX_YEAR_BUCKETS) {
    start = Math.max(start, dataStart);
    end = Math.min(end, dataEnd);
    grouping = chooseGrouping(start, end);
  }

  const spanDays = Math.round((end - start) / DAY_MS);
  const sameYear = new Date(start).getUTCFullYear() === new Date(end - 1).getUTCFullYear();
  const buckets: SalesBucket[] = [];
  const index = new Map<number, SalesBucket>();
  for (let cursor = bucketStart(start, grouping); cursor < end; cursor = nextBucket(cursor, grouping)) {
    const bucket = { key: utcDayKey(cursor), count: 0, ...labelBucket(cursor, grouping, spanDays, sameYear) };
    buckets.push(bucket);
    index.set(cursor, bucket);
  }

  let total = 0;
  for (const time of times) {
    if (time < start || time >= end) continue;
    const bucket = index.get(bucketStart(time, grouping));
    if (!bucket) continue;
    bucket.count++;
    total++;
  }
  return { grouping, buckets, total, undated };
}

export function groupingLabel(grouping: SalesGrouping): string {
  if (grouping === "week") return "Grouped by week, starting Monday (UTC)";
  if (grouping === "month") return "Grouped by month (UTC)";
  if (grouping === "year") return "Grouped by year (UTC)";
  return "Grouped by day (UTC)";
}

function formatDay(value: string) {
  const ms = parseUtcDate(value);
  return ms === null ? value : fullDate.format(new Date(ms));
}

export function rangeLabel(range: Pick<DateRange, "start" | "end">): string {
  if (range.start && range.end) {
    if (range.start === range.end) return `${formatDay(range.start)} (UTC)`;
    return `${formatDay(range.start)} – ${formatDay(range.end)} (UTC)`;
  }
  if (range.start) return `from ${formatDay(range.start)} (UTC)`;
  if (range.end) return `through ${formatDay(range.end)} (UTC)`;
  return "All dates";
}

export function availableDates(rows: readonly Pick<Attendee, "paid_at" | "created_at">[]): Pick<DateRange, "start" | "end"> | null {
  let first: number | null = null;
  let last: number | null = null;
  for (const row of rows) {
    const time = rowTimestamp(row);
    if (time === null) continue;
    if (first === null || time < first) first = time;
    if (last === null || time > last) last = time;
  }
  if (first === null || last === null) return null;
  return { start: utcDayKey(first), end: utcDayKey(last) };
}
