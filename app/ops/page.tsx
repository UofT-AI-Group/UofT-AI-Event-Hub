import { Suspense } from "react";
import { redirect } from "next/navigation";
import { isOpsAuthenticated } from "@/lib/ops-auth";
import { hasSupabaseConfig } from "@/lib/supabase";
import { getAttendees } from "@/lib/attendees";
import type { Attendee } from "@/lib/attendee-types";
import { logout } from "@/app/ops/actions";
import { MockCharts } from "@/app/ops/mock-charts";
import { sampleAttendees, sampleDailySales, sampleTicketMix } from "@/lib/sample-data";

import SalesPanel from "./components/SalesPanel";
import MetricCard from "./components/MetricCard";
import StatusNotice from "./components/StatusNotice";
import Brand from "./components/Brand";
import ThemeToggle from "./components/ThemeToggle";
import CsvExport from "./components/CsvExport";
import DashboardRefresh from "./components/DashboardRefresh";

export const dynamic = "force-dynamic";

// Keep the preview data unchanged while using the v2 site's brand palette.
const chartColors = ["var(--chart-primary)", "var(--chart-secondary)", "var(--chart-tertiary)"];
const ticketMix = sampleTicketMix.map((ticket, index) => ({
  ...ticket,
  color: chartColors[index % chartColors.length],
}));

function money(cents: number, currency: string | null) {
  return `${(cents / 100).toLocaleString("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency || "(currency unknown)"}`;
}

export default async function Ops() {
  if (!await isOpsAuthenticated()) redirect("/ops/login");
  return (
    <Suspense fallback={
      <main className="dashboard">
        <p className="page-description" role="status">Loading dashboard…</p>
      </main>
    }>
      <Dashboard />
    </Suspense>
  );
}

async function Dashboard() {
  const configured = hasSupabaseConfig();
  const sample = !configured;
  let rows: Attendee[] = sample ? sampleAttendees : [];
  let failed = false;
  if (configured) {
    try { rows = await getAttendees(); } catch { failed = true; }
  }
  const available = sample || (configured && !failed);
  const loadedAt = available ? new Date().toISOString() : null;
  const succeeded = rows.filter((row) => row.status === "succeeded");
  const revenue = new Map<string, number>();
  const ticketTypes = new Map<string, number>();
  for (const row of succeeded) {
    const type = row.ticket_type || "Unknown";
    ticketTypes.set(type, (ticketTypes.get(type) ?? 0) + 1);
    if (row.amount_cents !== null) {
      const currency = row.currency || "";
      revenue.set(currency, (revenue.get(currency) ?? 0) + row.amount_cents);
    }
  }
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
            <ThemeToggle />
            <form action={logout}><button className="button button-quiet" type="submit">Sign out</button></form>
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
        {failed && <StatusNotice type='error' title='Sales data is unavailable' description='Select Retry to load attendees again. If the problem persists, check the Supabase connection and migration. The charts below are mock previews.' />}

        <section className="overview-section" aria-labelledby="overview-heading">
          <div className="section-heading">
            <h2 id="overview-heading">Overview</h2>
            <span className={`badge ${sample ? "badge-preview" : ""}`}>{sample ? "Sample data" : available ? "Synced data" : "Awaiting data"}</span>
          </div>
          <dl className="metrics-grid">
            <MetricCard title="Succeeded payments" value={available ? succeeded.length.toLocaleString("en-CA") : "—"} description="Completed ticket payment rows" />
            <MetricCard title="Total revenue" value={!available ? "—" : revenue.size ? [...revenue].map(([currency, cents]) => <span key={currency}>{money(cents, currency)}</span>) : "No revenue recorded"} description="Gross revenue from succeeded payments" valueClassName="revenue-value" />
            <MetricCard title={sample ? "Sample payment rows" : "Synced payment rows"} value={available ? rows.length.toLocaleString("en-CA") : "—"} description="All statuses, including refunded payments" />
          </dl>
          <p className="data-note">{sample && "Sample totals only. "}Each row represents a payment, so multi-ticket orders are counted once. Partial refunds are not deducted from gross revenue.</p>
        </section>

        <MockCharts DailySales={sampleDailySales} TicketMix={ticketMix} />

        <section className="panel ticket-summary" aria-labelledby="ticket-types">
          <div className="panel-heading">
            <div><h2 id="ticket-types">Ticket type summary</h2><p>{sample ? "Illustrative ticket types and succeeded sample payments" : "Succeeded payment rows from your synced sales"}</p></div>
            <span className={`badge ${sample ? "badge-preview" : ""}`}>{sample ? "Sample data" : "Actual data"}</span>
          </div>
          {failed ? <p className="empty-summary">Ticket counts are temporarily unavailable.</p> : ticketTypes.size ? <ul className="type-counts">{[...ticketTypes].sort(([a], [b]) => a.localeCompare(b)).map(([type, count]) => <li key={type}><span>{type}</span><strong>{count.toLocaleString("en-CA")}</strong></li>)}</ul> : <p className="empty-summary">No succeeded payments yet. Ticket types will appear after the first sync.</p>}
        </section>

        <SalesPanel rows={rows} sample={sample} available={available} failed={failed} />

        <footer className="dashboard-footer"><span>UofT AI · ConferenceX operations</span><span>Tickets, emails and check-in are managed in Zeffy.</span></footer>
      </main>
    </>
  );
}
