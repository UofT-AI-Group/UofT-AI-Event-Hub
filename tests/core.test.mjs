import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { createOpsSession, OPS_SESSION_SECONDS, passwordMatches, verifyOpsSession, verifyZeffySignature } from "../lib/security.ts";
import { mapPayment } from "../lib/payment-mapping.ts";
import { attendeesCsv } from "../lib/csv.ts";

const now = 1_800_000_000_000;
const secret = "test-signing-secret";
const raw = Buffer.from('{ "type": "payment.completed", "note": "café" }');
function signed(body = raw, timestamp = Math.floor(now / 1000)) {
  const digest = createHmac("sha256", secret).update(`${timestamp}.`).update(body).digest("hex");
  return `t=${timestamp},v1=${digest}`;
}

test("signature uses exact original bytes, including whitespace and UTF-8", () => {
  assert.equal(verifyZeffySignature(raw, signed(), secret, now), true);
  assert.equal(verifyZeffySignature(Buffer.from(JSON.stringify(JSON.parse(raw))), signed(), secret, now), false);
  assert.equal(verifyZeffySignature(Buffer.concat([raw, Buffer.from(" ")]), signed(), secret, now), false);
  assert.equal(verifyZeffySignature(raw, signed(), "wrong-secret", now), false);
});

test("signature rejects replay timestamps, future skew and malformed headers", () => {
  assert.equal(verifyZeffySignature(raw, signed(raw, now / 1000 - 300), secret, now), true);
  for (const offset of [-301, 301]) {
    assert.equal(verifyZeffySignature(raw, signed(raw, now / 1000 + offset), secret, now), false);
  }
  for (const header of [null, "", "t=NaN,v1=abc", "t=1800000000,v1=00", `${signed()},t=1800000000`]) {
    assert.equal(verifyZeffySignature(raw, header, secret, now), false);
  }
  assert.equal(verifyZeffySignature(raw, signed(), "", now), false);
});

test("ops cookie expires, rejects forgery and is invalidated by password rotation", () => {
  const password = "local-test-password";
  const token = createOpsSession(password, now);
  assert.equal(verifyOpsSession(token, password, now), true);
  assert.equal(token.includes(password), false);
  assert.equal(verifyOpsSession(token, password, now + OPS_SESSION_SECONDS * 1000), false);
  const forged = token.slice(0, -1) + (token.endsWith("0") ? "1" : "0");
  assert.equal(verifyOpsSession(forged, password, now), false);
  assert.equal(verifyOpsSession(token, "changed-password", now), false);
  assert.equal(verifyOpsSession(undefined, password, now), false);
  assert.equal(verifyOpsSession(password, password, now), false);
  assert.equal(verifyOpsSession(token, "", now), false);
  assert.throws(() => createOpsSession("", now));
});

test("password check never allows an empty configured password", () => {
  assert.equal(passwordMatches("", ""), false);
  assert.equal(passwordMatches("different", "secret"), false);
  assert.equal(passwordMatches("secret", "secret"), true);
});

const payment = {
  id: "payment-1", amount: 5000, currency: "cad", status: "succeeded", created: 1700000000,
  buyer: { first_name: "Jane", last_name: "Doe", email: "jane@example.com" },
  items: [{ type: "ticket", rate_title: "General" }, { type: "ticket", rate_title: "General" }, { type: "additional_donation" }],
};

test("mapping keeps cents, uses webhook event ID and maps documented buyer/rate fields", () => {
  const row = mapPayment(payment, "delivery-event-1");
  assert.equal(row.zeffy_payment_id, "payment-1");
  assert.equal(row.zeffy_event_id, "delivery-event-1");
  assert.equal(row.amount_cents, 5000);
  assert.equal(row.currency, "CAD");
  assert.equal(row.ticket_type, "General");
  assert.equal(row.full_name, "Jane Doe");
  assert.equal(row.paid_at, "2023-11-14T22:13:20.000Z");
  assert.equal(mapPayment({ ...payment, refund_status: "full" }, null).status, "refunded");
});

test("mapping does not fabricate missing or invalid amounts, dates or buyer fields", () => {
  const row = mapPayment({ id: "payment-2", amount: "5000", created: Infinity }, null);
  assert.equal(row.amount_cents, null);
  assert.equal(row.paid_at, null);
  assert.equal(row.email, null);
  assert.equal(row.ticket_type, null);
  assert.equal(mapPayment({ id: "p", amount: 2147483648 }, null).amount_cents, null);
  assert.throws(() => mapPayment({}, null));
});

const csvHeader = [
  "id", "zeffy_payment_id", "zeffy_event_id", "email", "full_name", "ticket_type",
  "amount_cents", "currency", "status", "paid_at", "created_at", "updated_at",
].join(",");

const csvAttendee = {
  id: "row-1", zeffy_payment_id: "payment-1", zeffy_event_id: "event-1",
  email: "jane@example.com", full_name: "Jane Doe", ticket_type: "General",
  amount_cents: 5000, currency: "CAD", status: "succeeded",
  paid_at: "2026-01-01T00:00:00Z", created_at: "2026-01-01T00:00:01Z", updated_at: "2026-01-01T00:00:01Z",
};

test("CSV exports the exact headers in order for an empty dataset", () => {
  assert.equal(attendeesCsv([]), `${csvHeader}\r\n`);
});

test("CSV exports one record per attendee in input order", () => {
  const secondAttendee = { ...csvAttendee, id: "row-2", zeffy_payment_id: "payment-2" };
  const [header, ...records] = attendeesCsv([secondAttendee, csvAttendee]).split("\r\n");

  assert.equal(header, csvHeader);
  assert.equal(records.pop(), "");
  assert.deepEqual(records.map((record) => record.split(",", 1)[0]), ['"row-2"', '"row-1"']);
});

test("CSV preserves blank fields, zero amounts, and exact cents across currencies", () => {
  const incompleteAttendee = { ...csvAttendee, full_name: null, amount_cents: null };
  delete incompleteAttendee.email;
  const freeAttendee = { ...csvAttendee, id: "row-2", zeffy_payment_id: "payment-2", amount_cents: 0 };
  const paidAttendee = {
    ...csvAttendee, id: "row-3", zeffy_payment_id: "payment-3", amount_cents: 12345, currency: "USD",
  };

  assert.equal(attendeesCsv([incompleteAttendee, freeAttendee, paidAttendee]), [
    csvHeader,
    '"row-1","payment-1","event-1","","","General","","CAD","succeeded",' +
      '"2026-01-01T00:00:00Z","2026-01-01T00:00:01Z","2026-01-01T00:00:01Z"',
    '"row-2","payment-2","event-1","jane@example.com","Jane Doe","General","0","CAD","succeeded",' +
      '"2026-01-01T00:00:00Z","2026-01-01T00:00:01Z","2026-01-01T00:00:01Z"',
    '"row-3","payment-3","event-1","jane@example.com","Jane Doe","General","12345","USD","succeeded",' +
      '"2026-01-01T00:00:00Z","2026-01-01T00:00:01Z","2026-01-01T00:00:01Z"',
    "",
  ].join("\r\n"));
});

test("CSV escapes commas and quotes and preserves Unicode and embedded line breaks", () => {
  const multilineAttendee = {
    ...csvAttendee,
    full_name: 'García, "Zoë" — 李',
    ticket_type: "Atelier\nMatin\r\nAprès-midi",
  };
  const nextAttendee = { ...csvAttendee, id: "row-2", zeffy_payment_id: "payment-2" };

  assert.equal(attendeesCsv([multilineAttendee, nextAttendee]), [
    csvHeader,
    '"row-1","payment-1","event-1","jane@example.com","García, ""Zoë"" — 李","Atelier\nMatin\r\nAprès-midi",' +
      '"5000","CAD","succeeded","2026-01-01T00:00:00Z","2026-01-01T00:00:01Z","2026-01-01T00:00:01Z"',
    '"row-2","payment-2","event-1","jane@example.com","Jane Doe","General","5000","CAD","succeeded",' +
      '"2026-01-01T00:00:00Z","2026-01-01T00:00:01Z","2026-01-01T00:00:01Z"',
    "",
  ].join("\r\n"));
});

test("CSV neutralizes spreadsheet formulas", () => {
  const cases = [
    ['="Guest"', "'=\"\"Guest\"\""],
    ["+1+1", "'+1+1"],
    ["-1+1", "'-1+1"],
    ["@SUM(1)", "'@SUM(1)"],
    ["  =1+1", "'  =1+1"],
    [" \t@SUM(1)", "' \t@SUM(1)"],
    ["\tGeneral", "'\tGeneral"],
    ["\nGeneral", "'\nGeneral"],
    ["\rGeneral", "'\rGeneral"],
    ["\r\nGeneral", "'\r\nGeneral"],
  ];

  for (const [ticketType, expectedCell] of cases) {
    const csv = attendeesCsv([{ ...csvAttendee, ticket_type: ticketType }]);
    assert.ok(csv.includes(`,"${expectedCell}",`), `Expected ${JSON.stringify(ticketType)} to export as text`);
  }
});
