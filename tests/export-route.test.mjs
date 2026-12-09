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
