import assert from "node:assert/strict";
import test from "node:test";
import {
  ALL_DATES,
  filterByDateRange,
  hasBounds,
  parseDateRange,
  parseTimestamp,
  parseUtcDate,
  rowTimestamp,
  utcDayKey,
} from "../lib/date-range.ts";

function payment(id, paidAt, createdAt = "2026-01-01T00:00:00Z") {
  return { id, paid_at: paidAt, created_at: createdAt };
}

function range(start, end) {
  const result = parseDateRange(start, end);
  assert.equal(result.ok, true, `expected ${start}..${end} to be valid`);
  return result.range;
}

function ids(rows) {
  return rows.map((row) => row.id);
}

const rows = [
  payment("before-start", "2026-01-05T23:59:59.999Z"),
  payment("start-midnight", "2026-01-06T00:00:00.000Z"),
  payment("middle", "2026-01-07T12:00:00Z"),
  payment("end-last-ms", "2026-01-08T23:59:59.999Z"),
  payment("after-end", "2026-01-09T00:00:00.000Z"),
];

test("start and end dates are inclusive, ending at the next UTC midnight", () => {
  const selected = range("2026-01-06", "2026-01-08");
  assert.equal(selected.startMs, Date.UTC(2026, 0, 6));
  assert.equal(selected.endExclusiveMs, Date.UTC(2026, 0, 9));
  assert.deepEqual(ids(filterByDateRange(rows, selected).rows), ["start-midnight", "middle", "end-last-ms"]);
});

test("a single-day range covers the whole UTC day", () => {
  const sameDay = [
    payment("first-ms", "2026-01-07T00:00:00.000Z"),
    payment("last-ms", "2026-01-07T23:59:59.999Z"),
    payment("next-day", "2026-01-08T00:00:00.000Z"),
  ];
  assert.deepEqual(ids(filterByDateRange(sameDay, range("2026-01-07", "2026-01-07")).rows), ["first-ms", "last-ms"]);
});

test("timestamps with offsets are compared in UTC, not local time", () => {
  const offsetRows = [
    payment("toronto-evening", "2026-01-08T22:00:00-05:00"),
    payment("tokyo-morning", "2026-01-06T07:00:00+09:00"),
    payment("toronto-afternoon", "2026-01-08T18:59:59-05:00"),
  ];
  assert.deepEqual(ids(filterByDateRange(offsetRows, range("2026-01-06", "2026-01-08")).rows), ["toronto-afternoon"]);
  assert.equal(utcDayKey(parseTimestamp("2026-01-08T22:00:00-05:00")), "2026-01-09");
});

test("timestamps without a zone are read as UTC", () => {
  assert.equal(parseTimestamp("2026-01-05 09:00"), Date.UTC(2026, 0, 5, 9));
  assert.equal(parseTimestamp("2026-01-05T09:00:00"), Date.UTC(2026, 0, 5, 9));
  assert.equal(parseTimestamp("2026-01-05"), Date.UTC(2026, 0, 5));
});

test("no bounds keeps every row, including rows without a valid timestamp", () => {
  const withUndated = [...rows, payment("undated", null, "not a timestamp")];
  for (const [start, end] of [[undefined, undefined], [null, null], ["", ""], ["  ", "  "]]) {
    const selected = range(start, end);
    assert.equal(hasBounds(selected), false);
    const result = filterByDateRange(withUndated, selected);
    assert.equal(result.rows.length, withUndated.length);
    assert.equal(result.excludedUndated, 0);
  }
  assert.equal(hasBounds(ALL_DATES), false);
});

test("either bound can be used on its own", () => {
  const fromOnly = range("2026-01-08", "");
  assert.equal(fromOnly.endExclusiveMs, null);
  assert.deepEqual(ids(filterByDateRange(rows, fromOnly).rows), ["end-last-ms", "after-end"]);

  const toOnly = range(undefined, "2026-01-06");
  assert.equal(toOnly.startMs, null);
  assert.deepEqual(ids(filterByDateRange(rows, toOnly).rows), ["before-start", "start-midnight"]);
});

test("rows are dated by paid_at, falling back to created_at", () => {
  const mixed = [
    payment("paid-in-range", "2026-01-07T10:00:00Z", "2025-12-01T00:00:00Z"),
    payment("paid-out-of-range", "2026-02-01T10:00:00Z", "2026-01-07T10:00:00Z"),
    payment("unpaid-created-in-range", null, "2026-01-07T10:00:00Z"),
  ];
  assert.deepEqual(ids(filterByDateRange(mixed, range("2026-01-07", "2026-01-07")).rows), ["paid-in-range", "unpaid-created-in-range"]);
  assert.equal(rowTimestamp(mixed[2]), Date.UTC(2026, 0, 7, 10));
});

test("missing or invalid timestamps are excluded and counted when a bound is set", () => {
  const messy = [
    payment("valid", "2026-01-07T10:00:00Z"),
    payment("garbage-paid", "yesterday", "2026-01-07T10:00:00Z"),
    payment("garbage-created", null, "not a timestamp"),
    payment("empty-created", null, ""),
    payment("impossible-date", "2026-02-30T10:00:00Z"),
  ];
  const result = filterByDateRange(messy, range("2026-01-01", "2026-12-31"));
  assert.deepEqual(ids(result.rows), ["valid"]);
  assert.equal(result.excludedUndated, 4);
  for (const value of [null, undefined, "", "yesterday", "2026-02-30T10:00:00Z", "1767603600000"]) {
    assert.equal(parseTimestamp(value), null, `expected ${value} to be rejected`);
  }
});

test("invalid calendar dates are rejected", () => {
  for (const value of ["2026-02-30", "2026-13-01", "2026-00-10", "2026-1-5", "01/05/2026", "0050-01-01", "2026-01-05T00:00:00Z", "abc"]) {
    assert.equal(parseUtcDate(value), null, `expected ${value} to be rejected`);
  }
  assert.equal(parseUtcDate("2024-02-29"), Date.UTC(2024, 1, 29));

  const badStart = parseDateRange("2026-02-30", "2026-03-01");
  assert.equal(badStart.ok, false);
  assert.deepEqual(badStart.errors.map((error) => error.field), ["start"]);
  assert.equal(badStart.start, "2026-02-30");

  const bothBad = parseDateRange("nope", "2026-13-01");
  assert.equal(bothBad.ok, false);
  assert.deepEqual(bothBad.errors.map((error) => error.field), ["start", "end"]);
});

test("a start date after the end date is an error and is never swapped", () => {
  const reversed = parseDateRange("2026-01-09", "2026-01-08");
  assert.equal(reversed.ok, false);
  assert.deepEqual(reversed.errors.map((error) => error.field), ["range"]);
  assert.equal(reversed.start, "2026-01-09");
  assert.equal(reversed.end, "2026-01-08");
});

test("repeated query parameters are rejected", () => {
  const repeated = parseDateRange(["2026-01-06", "2026-01-07"], "2026-01-08");
  assert.equal(repeated.ok, false);
  assert.deepEqual(repeated.errors.map((error) => error.field), ["start"]);
});

test("a range with no matching rows returns an empty dataset", () => {
  const result = filterByDateRange(rows, range("2030-01-01", "2030-01-31"));
  assert.deepEqual(result.rows, []);
  assert.equal(result.excludedUndated, 0);
  assert.deepEqual(filterByDateRange([], range("2026-01-06", "2026-01-08")).rows, []);
});

test("filtering returns a new array and leaves the input unchanged", () => {
  const input = [...rows];
  const unbounded = filterByDateRange(input, ALL_DATES);
  assert.notEqual(unbounded.rows, input);
  filterByDateRange(input, range("2026-01-06", "2026-01-08"));
  assert.deepEqual(input, rows);
});
