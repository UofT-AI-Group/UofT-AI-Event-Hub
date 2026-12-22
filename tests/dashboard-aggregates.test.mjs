import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { filterByDateRange, parseDateRange } from "../lib/date-range.ts";

const moduleUrl = new URL("../lib/dashboard-aggregates.ts", import.meta.url).href;
const dateRangeUrl = new URL("../lib/date-range.ts", import.meta.url).href;
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    const target = context.parentURL === moduleUrl && specifier === "./date-range" ? dateRangeUrl : undefined;
    return nextResolve(target ?? specifier, context);
  },
});
const { availableDates, chartScale, rangeLabel, salesTimeline, sharePercent, summarizePayments, ticketMix } = await import(moduleUrl).finally(() => hooks.deregister());

function payment(id, overrides = {}) {
  return {
    id,
    status: "succeeded",
    ticket_type: "General",
    amount_cents: 5000,
    currency: "CAD",
    paid_at: "2026-01-06T10:00:00Z",
    created_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

function range(start, end) {
  const result = parseDateRange(start, end);
  assert.equal(result.ok, true);
  return result.range;
}

const fixtures = [
  payment("cad-general", { paid_at: "2026-01-05T09:00:00Z" }),
  payment("cad-student", { ticket_type: "Student", amount_cents: 2500, paid_at: "2026-01-06T09:00:00Z" }),
  payment("usd-general", { currency: "USD", amount_cents: 4000, paid_at: "2026-01-06T15:00:00Z" }),
  payment("refunded", { status: "refunded", paid_at: "2026-01-06T16:00:00Z" }),
  payment("pending", { status: "pending", paid_at: null, created_at: "2026-01-07T09:00:00Z" }),
  payment("no-amount", { amount_cents: null, ticket_type: null, paid_at: "2026-01-08T09:00:00Z" }),
];

test("summary counts succeeded rows only and keeps currencies separate", () => {
  const summary = summarizePayments(fixtures);
  assert.equal(summary.totalRows, 6);
  assert.equal(summary.succeededCount, 4);
  assert.deepEqual(summary.revenue, [
    { currency: "CAD", cents: 7500 },
    { currency: "USD", cents: 4000 },
  ]);
  assert.deepEqual(summary.ticketTypes, [
    { label: "General", count: 2 },
    { label: "Student", count: 1 },
    { label: "Unknown", count: 1 },
  ]);
});

test("summary, chart and ticket mix agree for the same filtered rows", () => {
  const selected = range("2026-01-06", "2026-01-06");
  const { rows } = filterByDateRange(fixtures, selected);
  const summary = summarizePayments(rows);
  const timeline = salesTimeline(rows, selected);
  const mix = ticketMix(summary);
  assert.equal(summary.totalRows, 3);
  assert.equal(summary.succeededCount, 2);
  assert.equal(timeline.total, summary.succeededCount);
  assert.equal(mix.reduce((sum, item) => sum + item.count, 0), summary.succeededCount);
  assert.deepEqual(timeline.buckets.map((bucket) => [bucket.key, bucket.count]), [["2026-01-06", 2]]);
});

test("empty rows produce zero states without NaN or Infinity", () => {
  const selected = range("2030-01-01", "2030-01-31");
  const { rows } = filterByDateRange(fixtures, selected);
  const summary = summarizePayments(rows);
  assert.deepEqual(summary, { totalRows: 0, succeededCount: 0, revenue: [], ticketTypes: [] });
  assert.deepEqual(ticketMix(summary), []);
  assert.deepEqual(salesTimeline(rows, selected), { grouping: "day", buckets: [], total: 0, undated: 0 });
  assert.equal(sharePercent(0, 0), 0);
  assert.equal(sharePercent(3, 0), 0);
  assert.deepEqual(chartScale(0), { max: 4, ticks: [4, 3, 2, 1, 0] });
  assert.deepEqual(chartScale(Number.NaN), { max: 4, ticks: [4, 3, 2, 1, 0] });
});

test("day buckets cover the whole selected range, including days with no sales", () => {
  const selected = range("2026-01-04", "2026-01-08");
  const timeline = salesTimeline(filterByDateRange(fixtures, selected).rows, selected);
  assert.equal(timeline.grouping, "day");
  assert.deepEqual(timeline.buckets.map((bucket) => [bucket.label, bucket.count]), [
    ["Sun", 0], ["Mon", 1], ["Tue", 2], ["Wed", 0], ["Thu", 1],
  ]);
  assert.equal(timeline.buckets[1].description, "Mon, Jan 5, 2026");
});

test("open bounds use the first and last dated sale", () => {
  const timeline = salesTimeline(fixtures, range("", ""));
  assert.deepEqual(timeline.buckets.map((bucket) => bucket.key), ["2026-01-05", "2026-01-06", "2026-01-07", "2026-01-08"]);
  assert.equal(timeline.total, 4);
});

test("chart buckets use UTC days, not local time", () => {
  const rows = [payment("late-toronto", { paid_at: "2026-01-05T23:30:00-05:00" })];
  const timeline = salesTimeline(rows, range("", ""));
  assert.deepEqual(timeline.buckets.map((bucket) => [bucket.key, bucket.count]), [["2026-01-06", 1]]);
});

test("longer ranges switch to week, month and year buckets", () => {
  const sale = [payment("one", { paid_at: "2026-03-04T10:00:00Z" })];

  const weeks = salesTimeline(sale, range("2026-01-01", "2026-03-31"));
  assert.equal(weeks.grouping, "week");
  assert.equal(weeks.buckets[0].key, "2025-12-29");
  assert.equal(weeks.buckets[0].description, "Week of Dec 29, 2025");
  assert.equal(weeks.buckets.find((bucket) => bucket.count === 1).key, "2026-03-02");

  const months = salesTimeline(sale, range("2026-01-01", "2026-12-31"));
  assert.equal(months.grouping, "month");
  assert.equal(months.buckets.length, 12);
  assert.equal(months.buckets[2].label, "Mar");
  assert.equal(months.buckets[2].count, 1);

  const years = salesTimeline(sale, range("2020-01-01", "2026-12-31"));
  assert.equal(years.grouping, "year");
  assert.deepEqual(years.buckets.map((bucket) => bucket.label), ["2020", "2021", "2022", "2023", "2024", "2025", "2026"]);
});

test("very wide ranges stay readable by trimming to the dated sales", () => {
  const sale = [payment("one", { paid_at: "2026-03-04T10:00:00Z" })];
  const timeline = salesTimeline(sale, range("1900-01-01", "2099-12-31"));
  assert.ok(timeline.buckets.length <= 60);
  assert.equal(timeline.total, 1);
});

test("succeeded rows without a valid date are reported instead of charted", () => {
  const rows = [payment("dated"), payment("undated", { paid_at: null, created_at: "garbage" })];
  const timeline = salesTimeline(rows, range("", ""));
  assert.equal(timeline.total, 1);
  assert.equal(timeline.undated, 1);
});

test("ticket mix is ordered by count and percentages are whole numbers", () => {
  const mix = ticketMix(summarizePayments(fixtures));
  assert.deepEqual(mix.map((item) => item.label), ["General", "Student", "Unknown"]);
  assert.equal(sharePercent(1, 3), 33);
  assert.equal(sharePercent(2, 3), 67);
});

test("chart scale rounds up to readable steps", () => {
  assert.deepEqual(chartScale(3), { max: 4, ticks: [4, 3, 2, 1, 0] });
  assert.deepEqual(chartScale(5), { max: 8, ticks: [8, 6, 4, 2, 0] });
  assert.deepEqual(chartScale(32), { max: 40, ticks: [40, 30, 20, 10, 0] });
  assert.deepEqual(chartScale(130), { max: 200, ticks: [200, 150, 100, 50, 0] });
});

test("range labels describe open, single-day and full ranges", () => {
  assert.equal(rangeLabel({ start: null, end: null }), "All dates");
  assert.equal(rangeLabel({ start: "2026-01-06", end: null }), "from Jan 6, 2026 (UTC)");
  assert.equal(rangeLabel({ start: null, end: "2026-01-08" }), "through Jan 8, 2026 (UTC)");
  assert.equal(rangeLabel({ start: "2026-01-06", end: "2026-01-06" }), "Jan 6, 2026 (UTC)");
  assert.equal(rangeLabel({ start: "2026-01-06", end: "2026-01-08" }), "Jan 6, 2026 – Jan 8, 2026 (UTC)");
});

test("available dates span every dated row, whatever its status", () => {
  assert.deepEqual(availableDates(fixtures), { start: "2026-01-05", end: "2026-01-08" });
  assert.equal(availableDates([]), null);
  assert.equal(availableDates([payment("undated", { paid_at: null, created_at: "garbage" })]), null);
});
