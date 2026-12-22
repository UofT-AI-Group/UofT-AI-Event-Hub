import {
  chartScale,
  groupingLabel,
  sharePercent,
  type SalesGrouping,
  type SalesTimeline,
  type TicketTypeCount,
} from "@/lib/dashboard-aggregates";

type TicketMixItem = TicketTypeCount & { color: string };

interface MockChartsProps {
  timeline: SalesTimeline;
  ticketMix: TicketMixItem[];
  sample: boolean;
  available: boolean;
  rangeActive: boolean;
  rangeLabel: string;
}

const chartTitles: Record<SalesGrouping, string> = {
  day: "Daily sales",
  week: "Weekly sales",
  month: "Monthly sales",
  year: "Yearly sales",
};

const DENSE_BUCKETS = 8;
const MAX_LABELS = 7;

function payments(count: number, sample: boolean) {
  return `${count.toLocaleString("en-CA")} succeeded ${sample ? "sample " : ""}payment${count === 1 ? "" : "s"}`;
}

export function MockCharts({ timeline, ticketMix, sample, available, rangeActive, rangeLabel }: MockChartsProps) {
  const { buckets, grouping, total, undated } = timeline;
  const dense = buckets.length > DENSE_BUCKETS;
  const labelStep = dense ? Math.ceil(buckets.length / MAX_LABELS) : 1;
  const peak = Math.max(0, ...buckets.map(({ count }) => count));
  const peakIndex = peak > 0 ? buckets.findIndex(({ count }) => count === peak) : -1;
  const scale = chartScale(peak);
  const mixTotal = ticketMix.reduce((sum, { count }) => sum + count, 0);
  const emptyMessage = !available
    ? "Sales data is unavailable right now."
    : rangeActive
      ? "No succeeded payments in the selected dates."
      : "No succeeded payments yet.";

  return (
    <section className="charts-section" aria-labelledby="charts-heading">
      <div className="section-heading">
        <div>
          <h2 id="charts-heading">Sales at a glance</h2>
          <p>{!available ? "Charts appear once sales data loads." : `${sample ? "Fictional sample payments" : "Succeeded payments"} · ${rangeLabel}`}</p>
        </div>
        <span className={`badge ${sample ? "badge-preview" : ""}`}>{sample ? "Sample data" : available ? "Synced data" : "Awaiting data"}</span>
      </div>

      <div className="charts-grid">
        <figure className="panel chart-panel">
          <figcaption className="panel-heading">
            <div>
              <h3>{chartTitles[grouping]}</h3>
              <p>{available ? `${payments(total, sample)} · ${groupingLabel(grouping)}` : "Awaiting data"}</p>
            </div>
            {sample && <span className="badge">Sample only</span>}
          </figcaption>
          {buckets.length === 0 ? (
            <p className="chart-empty">{emptyMessage}</p>
          ) : (
            <div
              className={`daily-chart ${dense ? "is-dense" : ""}`}
              role="img"
              aria-label={`${sample ? "Sample succeeded" : "Succeeded"} payments by ${grouping}, UTC: ${buckets.map(({ description, count }) => `${description}: ${count}`).join("; ")}.`}
            >
              <div className="chart-scale" aria-hidden="true">
                {scale.ticks.map((value) => <span key={value}>{value.toLocaleString("en-CA")}</span>)}
              </div>
              <div className="chart-plot" aria-hidden="true">
                <div className="chart-gridlines">{[0, 1, 2, 3, 4].map((line) => <span key={line} />)}</div>
                <div className="chart-bars">
                  {buckets.map(({ key, label, description, count }, index) => (
                    <div className={`chart-column ${index === peakIndex ? "is-peak" : ""}`} key={key} title={`${description}: ${count}`}>
                      <div className="chart-bar" style={{ height: `${count / scale.max * 100}%` }}>
                        <span className="bar-value">{count}</span>
                      </div>
                      {index % labelStep === 0 && <span className="bar-label">{label}</span>}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
          <p className="chart-note">
            {sample ? "Sample data only. Counts include succeeded sample payments." : "Counts include succeeded payments only."}
            {undated > 0 && ` ${payments(undated, sample)} without a valid date ${undated === 1 ? "is" : "are"} not shown here.`}
          </p>
        </figure>

        <figure className="panel chart-panel">
          <figcaption className="panel-heading">
            <div>
              <h3>Ticket mix</h3>
              <p>{available ? `Breakdown of ${payments(mixTotal, sample)}` : "Awaiting data"}</p>
            </div>
            {sample && <span className="badge">Sample only</span>}
          </figcaption>
          {ticketMix.length === 0 ? (
            <p className="chart-empty">{emptyMessage}</p>
          ) : (
            <ul className="ticket-mix" aria-label={sample ? "Sample ticket mix" : "Ticket mix"}>
              {ticketMix.map(({ label, count, color }) => {
                const percent = sharePercent(count, mixTotal);
                return (
                  <li key={label}>
                    <div className="mix-label"><span>{label}</span><strong>{count.toLocaleString("en-CA")} <span className="muted">/ {percent}%</span></strong></div>
                    <div className="mix-track" aria-hidden="true"><div style={{ width: `${percent}%`, backgroundColor: color }} /></div>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="chart-note">
            {sample ? "Sample types and prices only. Conference ticket details are unconfirmed." : "Share of succeeded payment rows by ticket type. Percentages are rounded."}
          </p>
        </figure>
      </div>
    </section>
  );
}
