import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test, { beforeEach } from "node:test";
import { getAttendees, hasSupabaseConfig, isOpsAuthenticated } from "./fixtures/export-dependencies.mjs";

const routeUrl = new URL("../app/api/ops/export/route.ts", import.meta.url).href;
const mocksUrl = new URL("./fixtures/export-dependencies.mjs", import.meta.url).href;
const aliases = new Map([
  ["@/lib/attendees", mocksUrl],
  ["@/lib/ops-auth", mocksUrl],
  ["@/lib/supabase", mocksUrl],
  ["@/lib/csv", new URL("../lib/csv.ts", import.meta.url).href],
]);

// Resolve the handler's Next.js aliases under Node's test runner.
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    const target = context.parentURL === routeUrl ? aliases.get(specifier) : undefined;
    return nextResolve(target ?? specifier, context);
  },
});
const { GET } = await import(routeUrl).finally(() => hooks.deregister());

const csvHeader = [
  "id", "zeffy_payment_id", "zeffy_event_id", "email", "full_name", "ticket_type",
  "amount_cents", "currency", "status", "paid_at", "created_at", "updated_at",
].join(",");

beforeEach(() => {
  hasSupabaseConfig.mock.resetCalls();
  getAttendees.mock.resetCalls();
});

test("CSV export rejects unauthenticated requests before checking the database", async () => {
  isOpsAuthenticated.mock.mockImplementation(async () => false);
  hasSupabaseConfig.mock.mockImplementation(() => true);

  const response = await GET();

  assert.equal(response.status, 401);
  assert.equal(await response.text(), "Unauthorized");
  assert.equal(response.headers.get("Content-Disposition"), null);
  assert.equal(hasSupabaseConfig.mock.callCount(), 0);
  assert.equal(getAttendees.mock.callCount(), 0);
});

test("CSV export reports missing database configuration without reading attendees", async () => {
  isOpsAuthenticated.mock.mockImplementation(async () => true);
  hasSupabaseConfig.mock.mockImplementation(() => false);

  const response = await GET();

  assert.equal(response.status, 503);
  assert.equal(await response.text(), "Supabase is not configured");
  assert.equal(response.headers.get("Content-Disposition"), null);
  assert.equal(getAttendees.mock.callCount(), 0);
});

test("CSV export returns the mocked attendee data as a private download", async () => {
  const attendee = {
    id: "export-row-1", zeffy_payment_id: "payment-1", zeffy_event_id: "event-1",
    email: "elodie@example.com", full_name: "Élodie Chen", ticket_type: "Workshop",
    amount_cents: 12345, currency: "USD", status: "succeeded",
    paid_at: "2026-01-01T00:00:00Z", created_at: "2026-01-01T00:00:01Z", updated_at: "2026-01-01T00:00:01Z",
  };
  isOpsAuthenticated.mock.mockImplementation(async () => true);
  hasSupabaseConfig.mock.mockImplementation(() => true);
  getAttendees.mock.mockImplementation(async () => [attendee]);

  const response = await GET();

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Content-Type"), "text/csv; charset=utf-8");
  assert.equal(response.headers.get("Content-Disposition"), 'attachment; filename="conferencex-attendees.csv"');
  assert.equal(response.headers.get("Cache-Control"), "private, no-store");
  assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff");
  assert.equal(await response.text(), [
    csvHeader,
    '"export-row-1","payment-1","event-1","elodie@example.com","Élodie Chen","Workshop","12345","USD","succeeded",' +
      '"2026-01-01T00:00:00Z","2026-01-01T00:00:01Z","2026-01-01T00:00:01Z"',
    "",
  ].join("\r\n"));
  assert.equal(getAttendees.mock.callCount(), 1);
});

test("CSV export returns just the header when the data source is empty", async () => {
  isOpsAuthenticated.mock.mockImplementation(async () => true);
  hasSupabaseConfig.mock.mockImplementation(() => true);
  getAttendees.mock.mockImplementation(async () => []);

  const response = await GET();

  assert.equal(response.status, 200);
  assert.equal(await response.text(), `${csvHeader}\r\n`);
  assert.equal(getAttendees.mock.callCount(), 1);
});

test("CSV export returns a controlled error when reading attendees fails", async () => {
  isOpsAuthenticated.mock.mockImplementation(async () => true);
  hasSupabaseConfig.mock.mockImplementation(() => true);
  getAttendees.mock.mockImplementation(async () => {
    throw new Error("Fictional database failure");
  });

  const response = await GET();

  assert.equal(response.status, 503);
  assert.equal(await response.text(), "Unable to export attendees");
  assert.equal(response.headers.get("Content-Disposition"), null);
  assert.equal(getAttendees.mock.callCount(), 1);
});
