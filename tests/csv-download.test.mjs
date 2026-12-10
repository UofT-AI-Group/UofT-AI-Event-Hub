import assert from "node:assert/strict";
import test, { afterEach, beforeEach, mock } from "node:test";
import { downloadAttendeesCsv } from "../lib/csv-download.ts";

const csv = 'id,full_name,amount_cents\r\n"export-1","Fictional, Buyer","12345"\r\n';
let anchor;
let append;
let downloadedBlob;
let cleanupTimers;
let originalDocument;

beforeEach(() => {
  originalDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
  anchor = { href: "", download: "", click: mock.fn(), remove: mock.fn() };
  append = mock.fn();
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: {
      createElement: (tag) => { assert.equal(tag, "a"); return anchor; },
      body: { append },
    },
  });
  downloadedBlob = undefined;
  cleanupTimers = [];
  mock.method(globalThis, "fetch", async () => new Response(csv, {
    headers: { "Content-Type": "text/csv; charset=utf-8" },
  }));
  mock.method(URL, "createObjectURL", (blob) => {
    downloadedBlob = blob;
    return "blob:export-fixture";
  });
  mock.method(URL, "revokeObjectURL", () => {});
  mock.method(globalThis, "setTimeout", (callback) => { cleanupTimers.push(callback); return 0; });
});

afterEach(() => {
  mock.restoreAll();
  if (originalDocument) Object.defineProperty(globalThis, "document", originalDocument);
  else delete globalThis.document;
});

test("CSV download uses the gated endpoint and saves its original bytes with the expected filename", async () => {
  assert.equal(await downloadAttendeesCsv(), "started");
  assert.deepEqual(fetch.mock.calls[0].arguments, ["/api/ops/export", {
    credentials: "same-origin", cache: "no-store", redirect: "error",
  }]);
  assert.equal(await downloadedBlob.text(), csv);
  assert.equal(anchor.href, "blob:export-fixture");
  assert.equal(anchor.download, "conferencex-attendees.csv");
  assert.equal(append.mock.calls[0].arguments[0], anchor);
  assert.equal(anchor.click.mock.callCount(), 1);
  assert.equal(anchor.remove.mock.callCount(), 1);
  assert.equal(URL.revokeObjectURL.mock.callCount(), 0);
  cleanupTimers.forEach((callback) => callback());
  assert.deepEqual(URL.revokeObjectURL.mock.calls[0].arguments, ["blob:export-fixture"]);
});

test("CSV download preserves a header-only export without substituting preview rows", async () => {
  fetch.mock.mockImplementation(async () => new Response("id,full_name\r\n", {
    headers: { "Content-Type": "text/csv" },
  }));
  assert.equal(await downloadAttendeesCsv(), "started");
  assert.equal(await downloadedBlob.text(), "id,full_name\r\n");
});

test("CSV download reports an expired session without downloading the error response", async () => {
  fetch.mock.mockImplementation(async () => new Response("Unauthorized", { status: 401 }));
  assert.equal(await downloadAttendeesCsv(), "unauthorized");
  assert.equal(URL.createObjectURL.mock.callCount(), 0);
  assert.equal(anchor.click.mock.callCount(), 0);
});

test("CSV download reports HTTP failures without saving an error page", async () => {
  for (const status of [403, 500, 503]) {
    fetch.mock.mockImplementation(async () => new Response("Unavailable", { status }));
    assert.equal(await downloadAttendeesCsv(), "failed");
  }
  assert.equal(URL.createObjectURL.mock.callCount(), 0);
  assert.equal(anchor.click.mock.callCount(), 0);
});

test("CSV download rejects successful responses that are not CSV", async () => {
  for (const type of ["text/html", "application/json", "text/csv-invalid"]) {
    fetch.mock.mockImplementation(async () => new Response("Not a CSV file", {
      headers: { "Content-Type": type },
    }));
    assert.equal(await downloadAttendeesCsv(), "failed");
  }
  assert.equal(URL.createObjectURL.mock.callCount(), 0);
  assert.equal(anchor.click.mock.callCount(), 0);
});

test("CSV download handles network failures so the UI can retry", async () => {
  fetch.mock.mockImplementation(async () => { throw new TypeError("Fictional network failure"); });
  assert.equal(await downloadAttendeesCsv(), "failed");
  assert.equal(anchor.click.mock.callCount(), 0);
});

test("CSV download handles interrupted response bodies without starting a file", async () => {
  fetch.mock.mockImplementation(async () => ({
    status: 200, ok: true, headers: new Headers({ "Content-Type": "text/csv" }),
    blob: async () => { throw new Error("Fictional interrupted response"); },
  }));
  assert.equal(await downloadAttendeesCsv(), "failed");
  assert.equal(URL.createObjectURL.mock.callCount(), 0);
  assert.equal(anchor.click.mock.callCount(), 0);
});

test("CSV download releases temporary resources if starting the download fails", async () => {
  anchor.click.mock.mockImplementation(() => { throw new Error("Fictional blocked download"); });
  assert.equal(await downloadAttendeesCsv(), "failed");
  assert.equal(anchor.remove.mock.callCount(), 1);
  cleanupTimers.forEach((callback) => callback());
  assert.deepEqual(URL.revokeObjectURL.mock.calls[0].arguments, ["blob:export-fixture"]);
});
