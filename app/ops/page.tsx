import { Suspense } from "react";
import { redirect } from "next/navigation";
import { isOpsAuthenticated } from "@/lib/ops-auth";
import { hasSupabaseConfig } from "@/lib/supabase";
import { getAttendees } from "@/lib/attendees";
import type { Attendee } from "@/lib/attendee-types";
import { logout } from "@/app/ops/actions";
import { MockCharts } from "@/app/ops/mock-charts";
import { sampleAttendees } from "@/lib/sample-data";
import { ALL_DATES, filterByDateRange, hasBounds, parseDateRange } from "@/lib/date-range";
import { availableDates, rangeLabel, salesTimeline, summarizePayments, ticketMix } from "@/lib/dashboard-aggregates";

import SalesPanel from "./components/SalesPanel";
import MetricCard from "./components/MetricCard";
import StatusNotice from "./components/StatusNotice";
import Brand from "./components/Brand";
import ThemeToggle from "./components/ThemeToggle";
import TopbarMenu from "./components/TopbarMenu";
import CsvExport from "./components/CsvExport";
import DashboardRefresh from "./components/DashboardRefresh";
import DateRangeControls from "./components/DateRangeControls";

export const dynamic = "force-dynamic";

const chartColors = ["var(--chart-primary)", "var(--chart-secondary)", "var(--chart-tertiary)"];
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function money(cents: number, currency: string | null) {
  return `${(cents / 100).toLocaleString("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency || "(currency unknown)"}`;
}

export default async function Ops({ searchParams }: { searchParams: SearchParams }) {
  if (!await isOpsAuthenticated()) redirect("/ops/login");
  return (
    <Suspense fallback={
      <main className="dashboard">
        <p className="page-description" role="status">Loading dashboard…</p>
      </main>
    }>
      <Dashboard searchParams={searchParams} />
    </Suspense>
  );
}

async function Dashboard({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const configured = hasSupabaseConfig();
  const sample = !configured;
  let rows: Attendee[] = sample ? sampleAttendees : [];
  let failed = false;
  if (configured) {
    try { rows = await getAttendees(); } catch { failed = true; }
  }
  const available = sample || (configured && !failed);
  const loadedAt = available ? new Date().toISOString() : null;
  const rangeResult = parseDateRange(params.start, params.end);
  const range = rangeResult.ok ? rangeResult.range : ALL_DATES;
  const rangeActive = hasBounds(range);
  const selectedRange = rangeLabel(range);
  const { rows: rangedRows, excludedUndated } = filterByDateRange(rows, range);
  const summary = summarizePayments(rangedRows);
  const timeline = salesTimeline(rangedRows, range);
  const mix = ticketMix(summary).map((ticket, index) => ({ ...ticket, color: chartColors[index % chartColors.length] }));
  const dataDates = available ? availableDates(rows) : null;
  const inRange = rangeActive ? " in the selected dates" : "";
  return (
    <>
      <a className="skip-link" href="#main-content">Skip to overview</a>
      <header className="topbar">
        <div className="topbar-inner">
          <Brand />
          <nav className="topbar-actions" aria-label="Ops actions">
            <a className="topbar-link" href="#overview-heading">Overview</a>
            <a className="topbar-link" href="#recent">Sales</a>
            <span className="workspace-label">{sample ? "Sample workspace" : "Internal workspace"}</span>
            <div className="topbar-inline-actions">
              <ThemeToggle />
              <form action={logout}><button className="button button-quiet" type="submit">Sign out</button></form>
            </div>
            <TopbarMenu />
          </nav>
        </div>
      </header>

      <main className="dashboard" id="main-content">
        <div className="page-heading">
          <div>
            <p className="eyebrow">ConferenceX / Internal operations</p>
            <h1>ConferenceX operations<span className="heading-period">.</span></h1>
            <p className="page-description">A shared view of registrations, payments and the people behind them.</p>
          </div>
          <div className="dashboard-actions">
            <DashboardRefresh key={sample ? "sample" : "synced"} loadedAt={loadedAt} sample={sample} failed={failed} />
            <CsvExport disabledReason={sample
              ? "Sample data is for preview only. CSV export is available when synced data is connected."
              : failed ? "CSV export is unavailable while sales data cannot be loaded." : undefined} />
          </div>
        </div>

        {sample && <StatusNotice type='info' title='Sample data preview — all data shown is fictional' description='Totals, charts, buyer details and sales are sample data for the UI. Ticket types, prices and dates are illustrative and unconfirmed. Live syncing is not connected yet.' />}
        {failed && <StatusNotice type='error' title='Sales data is unavailable' description='Select Retry to load attendees again. If the problem persists, check the Supabase connection and migration.' />}

        <DateRangeControls
          start={rangeResult.ok ? range.start : rangeResult.start}
          end={rangeResult.ok ? range.end : rangeResult.end}
          errors={rangeResult.ok ? [] : rangeResult.errors}
          status={!rangeResult.ok ? "Range not applied — showing all dates" : rangeActive ? `Showing ${selectedRange}` : "Showing all dates"}
          available={dataDates ? `${sample ? "Sample payments" : "Payments on record"}: ${rangeLabel(dataDates)}.` : null}
          excludedUndated={excludedUndated}
        />

        <section className="overview-section" aria-labelledby="overview-heading">
          <div className="section-heading">
            <h2 id="overview-heading">Overview</h2>
            <span className={`badge ${sample ? "badge-preview" : ""}`}>{sample ? "Sample data" : available ? "Synced data" : "Awaiting data"}</span>
          </div>
          <dl className="metrics-grid">
            <MetricCard title="Succeeded payments" value={available ? summary.succeededCount.toLocaleString("en-CA") : "—"} description={`Completed ticket payment rows${inRange}`} />
            <MetricCard title="Total revenue" value={!available ? "—" : summary.revenue.length ? summary.revenue.map(({ currency, cents }) => <span key={currency}>{money(cents, currency)}</span>) : "No revenue recorded"} description={`Gross revenue from succeeded payments${inRange}`} valueClassName="revenue-value" />
            <MetricCard title={sample ? "Sample payment rows" : "Synced payment rows"} value={available ? summary.totalRows.toLocaleString("en-CA") : "—"} description={`All statuses, including refunded payments${inRange}`} />
          </dl>
          <p className="data-note">{sample && "Sample totals only. "}Each row represents a payment, so multi-ticket orders are counted once. Partial refunds are not deducted from gross revenue.</p>
        </section>

        <MockCharts timeline={timeline} ticketMix={mix} sample={sample} available={available} rangeActive={rangeActive} rangeLabel={selectedRange} />

        <section className="panel ticket-summary" aria-labelledby="ticket-types">
          <div className="panel-heading">
            <div><h2 id="ticket-types">Ticket type summary</h2><p>{sample ? "Illustrative ticket types and succeeded sample payments" : "Succeeded payment rows from your synced sales"}{rangeActive && ` · ${selectedRange}`}</p></div>
            <span className={`badge ${sample ? "badge-preview" : ""}`}>{sample ? "Sample data" : "Actual data"}</span>
          </div>
          {failed ? <p className="empty-summary">Ticket counts are temporarily unavailable.</p> : summary.ticketTypes.length ? <ul className="type-counts">{summary.ticketTypes.map(({ label, count }) => <li key={label}><span>{label}</span><strong>{count.toLocaleString("en-CA")}</strong></li>)}</ul> : <p className="empty-summary">{rangeActive && rows.length > 0 ? "No succeeded payments in the selected dates." : "No succeeded payments yet. Ticket types will appear after the first sync."}</p>}
        </section>

        <SalesPanel rows={rangedRows} totalRows={rows.length} rangeActive={rangeActive} rangeKey={`${range.start ?? ""}|${range.end ?? ""}`} sample={sample} available={available} failed={failed} />

        <footer className="dashboard-footer"><span>UofT AI · ConferenceX operations</span><span>Tickets, emails and check-in are managed in Zeffy.</span></footer>
      </main>
    </>
  );
}
