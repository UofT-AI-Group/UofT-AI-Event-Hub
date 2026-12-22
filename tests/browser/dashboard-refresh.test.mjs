import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import test, { after, before, beforeEach } from "node:test";
import { fileURLToPath } from "node:url";
import next from "next";
import { chromium } from "playwright-core";
import { createOpsSession } from "../../lib/security.ts";

const password = "fictional-dashboard-password";
const attendee = {
  id: "row-1",
  zeffy_payment_id: "payment-1",
  full_name: "First test guest",
  ticket_type: "General",
  amount_cents: 1250,
  currency: "CAD",
  status: "succeeded",
  created_at: "2023-01-01T12:00:00Z",
};
const secondAttendee = {
  ...attendee,
  id: "row-2",
  zeffy_payment_id: "payment-2",
  full_name: "Second test guest",
  amount_cents: 2000,
  ticket_type: "Student",
};

let app, server, database, browser, origin, databaseUrl;
let readRows, reads;

async function listen(server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return `http://127.0.0.1:${server.address().port}`;
}

before(async () => {
  database = createServer(async (req, res) => {
    if (req.url.split("?")[0] !== "/rest/v1/attendees") {
      res.writeHead(404).end();
      return;
    }
    reads++;
    res.setHeader("Content-Type", "application/json");
    try {
      res.end(JSON.stringify(await readRows()));
    } catch {
      res.writeHead(400).end(JSON.stringify({ message: "Fictional database failure" }));
    }
  });
  databaseUrl = await listen(database);
  Object.assign(process.env, {
    NODE_ENV: "production",
    NEXT_TELEMETRY_DISABLED: "1",
    OPS_PASSWORD: password,
    SUPABASE_URL: databaseUrl,
    SUPABASE_SERVICE_ROLE_KEY: "fictional-service-key",
  });
  server = createServer();
  origin = await listen(server);
  app = next({
    dev: false,
    dir: fileURLToPath(new URL("../../", import.meta.url)),
    hostname: "127.0.0.1",
    port: server.address().port,
  });
  await app.prepare();
  server.on("request", app.getRequestHandler());
  browser = await chromium.launch({ channel: "chrome" });
});

after(async () => {
  await browser?.close();
  server?.close();
  await app?.close();
  database?.close();
});

beforeEach(() => {
  reads = 0;
  readRows = () => [attendee];
  process.env.SUPABASE_URL = databaseUrl;
});

async function newPage(t) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  let browserDatabaseReads = 0;
  page.context().on("request", request => {
    if (new URL(request.url()).origin === databaseUrl) browserDatabaseReads++;
  });
  t.after(async () => {
    await page.close();
    assert.equal(browserDatabaseReads, 0, "Only the server should contact the attendee database");
  });
  return page;
}

// Check the live region that Chrome actually exposes to assistive technology.
async function assertLiveRegion(session, selector, politeness) {
  const { root } = await session.send("DOM.getDocument");
  const { nodeId } = await session.send("DOM.querySelector", { nodeId: root.nodeId, selector });
  const { nodes: [region] } = await session.send("Accessibility.getPartialAXTree", {
    nodeId,
    fetchRelatives: false,
  });
  assert.equal(region.ignored, false, selector);
  assert.equal(region.properties.find(p => p.name === "live")?.value.value, politeness, selector);
}

async function checkFeedbackAccessibility(page, selectors) {
  const violations = await page.evaluate(async selectors => {
    const { violations } = await window.axe.run({ include: selectors }, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
    });
    return violations.map(({ id, nodes }) => ({ id, elements: nodes.map(node => node.target) }));
  }, selectors);
  assert.deepEqual(violations, []);
  for (const selector of selectors) {
    const element = page.locator(selector);
    const fits = await element.evaluate(el => {
      const box = el.getBoundingClientRect();
      return box.width > 0 && box.left >= 0 && box.right <= window.innerWidth &&
        el.scrollWidth <= el.clientWidth + 1;
    });
    assert.ok(fits, `Feedback should fit the viewport: ${selector}`);
  }
}

async function signInForTest(page) {
  await page.context().addCookies([{
    name: "conferencex_ops",
    value: createOpsSession(password),
    url: origin,
  }]);
}

test("a delayed refresh keeps the last view and admits only one request", async (t) => {
  const page = await newPage(t);
  await signInForTest(page);
  const initial = Promise.withResolvers();
  readRows = () => initial.promise;
  t.after(() => initial.resolve([]));
  const url = origin + "/ops?range=example";
  const startedAt = Date.now();
  await page.goto(url, { waitUntil: "commit" });
  await page.getByRole("status").filter({ hasText: "Loading dashboard" }).waitFor();
  await assertLiveRegion(await page.context().newCDPSession(page), "main [role=status]", "polite");
  assert.equal(await page.locator(".metrics-grid").count(), 0);
  initial.resolve([attendee]);
  await page.getByText("First test guest", { exact: true }).waitFor();
  await page.waitForLoadState("networkidle");
  const stamp = page.locator(".refresh-control time");
  const first = await stamp.getAttribute("datetime");
  assert.equal(await stamp.innerText(), await stamp.evaluate(el => (
    new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "long" })
      .format(new Date(el.dateTime))
  )));
  assert.ok(Date.parse(first) >= startedAt && Date.parse(first) <= Date.now());

  const delayed = Promise.withResolvers();
  readRows = () => delayed.promise;
  t.after(() => delayed.resolve([]));
  let navigations = 0;
  page.on("request", req => {
    if (req.isNavigationRequest()) navigations++;
  });
  const button = page.getByRole("button", { name: "Refresh", exact: true });
  await button.evaluate(el => {
    el.focus();
    el.click();
    el.click();
  });
  await page.getByRole("button", { name: "Refreshing…" }).waitFor();
  await page.keyboard.press("Enter");
  assert.ok(await page.getByText("First test guest", { exact: true }).isVisible());
  assert.match(await page.locator(".metrics-grid").innerText(), /12\.50 CAD/);
  assert.equal(await stamp.getAttribute("datetime"), first);

  delayed.resolve([attendee, secondAttendee]);
  await page.getByText("Second test guest", { exact: true }).waitFor();
  await button.waitFor();
  assert.ok(Date.parse(await stamp.getAttribute("datetime")) > Date.parse(first));
  assert.match(await page.locator(".metrics-grid").innerText(), /32\.50 CAD/);
  const summary = page.getByRole("region", { name: "Ticket type summary" });
  for (const ticket of ["General", "Student"]) {
    const item = summary.getByRole("listitem").filter({ hasText: ticket });
    assert.ok(await item.getByText("1", { exact: true }).isVisible(), ticket);
  }
  const charts = page.getByRole("region", { name: "Sales at a glance" });
  assert.ok(await charts.getByText("Synced data", { exact: true }).isVisible());
  assert.equal(reads, 2);
  assert.equal(navigations, 0);
  assert.equal(page.url(), url);
});

for (const theme of ["dark", "light"]) {
  test(`failed loads and keyboard retry give accessible feedback in the ${theme} theme`,
    t => checkRetry(t, theme));
}

async function checkRetry(t, theme) {
  const page = await newPage(t);
  await page.setViewportSize({ width: 320, height: 720 });
  await signInForTest(page);
  await page.context().addCookies([{ name: "conferencex_theme", value: theme, url: origin }]);
  const fail = () => {
    throw new Error("Read failed");
  };
  readRows = fail;
  await page.goto(origin + "/ops");
  const retry = page.getByRole("button", { name: "Retry", exact: true });
  await retry.waitFor();
  assert.equal(await page.locator("html").getAttribute("data-theme"), theme);
  const session = await page.context().newCDPSession(page);
  await assertLiveRegion(session, ".notice-error", "assertive");
  await page.addScriptTag({ path: fileURLToPath(import.meta.resolve("axe-core/axe.min.js")) });
  await checkFeedbackAccessibility(page, [".refresh-control", ".notice-error"]);
  assert.match(await page.locator(".refresh-control").innerText(), /Not loaded yet/);
  const csv = page.getByRole("button", { name: "Export CSV" });
  assert.ok(await csv.isDisabled());
  assert.equal(await page.locator(".buyer-name").count(), 0);

  readRows = () => [attendee];
  await page.getByRole("link", { name: "Go to the Retry button" }).press("Enter");
  assert.ok(await retry.evaluate(el => el === document.activeElement));
  await page.keyboard.press("Enter");
  const refresh = page.getByRole("button", { name: "Refresh", exact: true });
  await refresh.waitFor();
  const stamp = page.locator(".refresh-control time");
  const priorSuccess = await stamp.getAttribute("datetime");
  readRows = fail;
  await refresh.click();
  await retry.waitFor();
  assert.equal(await stamp.getAttribute("datetime"), priorSuccess);
  assert.ok(await page.getByRole("alert").filter({ hasText: "Sales data is unavailable" }).isVisible());

  const delayed = Promise.withResolvers();
  readRows = () => delayed.promise;
  t.after(() => delayed.resolve([]));
  const beforeRetry = reads;
  await retry.press("Enter");
  const pending = page.getByRole("button", { name: "Refreshing…" });
  await pending.waitFor();
  assert.ok(await pending.isDisabled());
  await page.keyboard.press("Enter");
  await assertLiveRegion(session, ".refresh-control [aria-live]", "polite");
  await checkFeedbackAccessibility(page, [".refresh-control", ".notice-error"]);
  assert.equal(await stamp.getAttribute("datetime"), priorSuccess);
  delayed.resolve([secondAttendee]);
  await page.getByText("Second test guest", { exact: true }).waitFor();
  await refresh.waitFor();
  assert.ok(Date.parse(await stamp.getAttribute("datetime")) > Date.parse(priorSuccess));
  assert.equal(await page.locator(".notice-error").count(), 0);
  assert.ok(await csv.isEnabled());
  assert.equal(reads - beforeRetry, 1, "Repeated Retry should trigger only one read");
}

test("refresh preserves sales controls and expanded rows and clamps the page when results shrink", async (t) => {
  const rows = Array.from({ length: 51 }, (_, i) => ({
    ...attendee,
    id: `guest-${i}`,
    zeffy_payment_id: `payment-${i}`,
    full_name: `Test guest ${i}`,
    amount_cents: 1000 + i,
  }));
  readRows = () => rows;
  const page = await newPage(t);
  await signInForTest(page);
  await page.goto(origin + "/ops", { waitUntil: "networkidle" });

  const search = page.getByRole("searchbox", { name: "Search" });
  const ticket = page.getByRole("combobox", { name: /^Ticket type/ });
  const status = page.getByRole("combobox", { name: /^Payment status/ });
  const sort = page.getByRole("combobox", { name: /^Sort by/ });
  await search.fill("Test guest");
  await ticket.selectOption({ label: "General" });
  await status.selectOption({ label: "succeeded" });
  await sort.selectOption({ label: "Lowest amount" });
  const nextPage = page.getByRole("button", { name: "Next", exact: true });
  await nextPage.click();
  const row = page.getByRole("row").filter({ has: page.getByText("Test guest 25", { exact: true }) });
  await row.getByRole("button", { name: "Expand details" }).click();
  await nextPage.click();
  await page.getByText("Page 3 of 3").waitFor();

  const refresh = page.getByRole("button", { name: "Refresh", exact: true });
  readRows = () => rows.slice(0, 26);
  await refresh.click();
  await page.getByText("Page 2 of 2").waitFor();
  assert.ok(await row.getByRole("button", { name: "Collapse details" }).isVisible());

  readRows = () => rows;
  await refresh.click();
  await page.getByText("Page 2 of 3").waitFor();
  readRows = () => {
    throw new Error("Read failed");
  };
  await refresh.click();
  const retry = page.getByRole("button", { name: "Retry", exact: true });
  await retry.waitFor();
  readRows = () => rows;
  await retry.click();
  await page.getByText("Page 2 of 3").waitFor();
  assert.ok(await row.getByRole("button", { name: "Collapse details" }).isVisible());

  readRows = () => [];
  await refresh.click();
  await page.getByText("No sales recorded yet", { exact: true }).waitFor();
  assert.ok(await page.getByRole("button", { name: "Export CSV" }).isEnabled());
  readRows = () => [{ ...attendee, ticket_type: "Student" }];
  await refresh.click();
  await page.getByText("No matching sales", { exact: true }).waitFor();
  assert.equal(await search.inputValue(), "Test guest");
  assert.equal(await ticket.inputValue(), "value:General");
  assert.equal(await status.inputValue(), "value:succeeded");
  assert.equal(await sort.inputValue(), "amount:asc");
});

test("sample refresh preserves the theme and CSV safeguards, and logout ends access", async (t) => {
  process.env.SUPABASE_URL = "";
  const page = await newPage(t);
  await page.goto(origin + "/ops");
  assert.equal(new URL(page.url()).pathname, "/ops/login");
  await page.getByLabel("Shared ops password").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL(origin + "/ops");
  await page.getByText("Sample preview last refreshed").waitFor();
  const stamp = page.locator(".refresh-control time");
  const beforeRefresh = await stamp.getAttribute("datetime");
  await page.getByRole("button", { name: "Switch to light mode" }).click();
  await page.getByRole("button", { name: "Refresh", exact: true }).click();
  await page.waitForFunction(previous => document.querySelector(".refresh-control time")?.dateTime > previous, beforeRefresh);
  assert.equal(await page.locator("html").getAttribute("data-theme"), "light");
  assert.ok(await page.getByRole("button", { name: "Export CSV" }).isDisabled());
  assert.equal(reads, 0);
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL(origin + "/ops/login");
  await page.goto(origin + "/ops");
  assert.equal(new URL(page.url()).pathname, "/ops/login");
});
