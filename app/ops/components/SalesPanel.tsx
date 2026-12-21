import React from "react";
import SaleBrowser from "@/app/ops/sale-browser";
import type { Attendee } from "@/lib/attendee-types";

interface SalesPanelProps {
  rows: Attendee[];
  sample: boolean;
  available: boolean;
  failed: boolean;
  totalRows?: number;
  rangeActive?: boolean;
  rangeKey?: string;
}

const SalesPanel = ({ rows, sample, available, failed, totalRows = rows.length, rangeActive = false, rangeKey }: SalesPanelProps) => {
  const rowCount = rangeActive ? `${rows.length} of ${totalRows} rows` : `${rows.length} rows`;
  const emptyRange = rangeActive && totalRows > 0;
  return (
    <section className="panel sales-panel" aria-labelledby="recent">
      <div className="panel-heading">
        <div>
          <h2 id="recent">Recent sales</h2>
          <p>
            {sample
              ? "Search, filter and sort fictional sample payment rows"
              : "Search, filter and sort synced payment rows"}
          </p>
        </div>
        <span className={`badge ${sample ? "badge-preview" : ""}`}>
          {sample
            ? `Sample data · ${rowCount}`
            : available
              ? rowCount
              : "Awaiting data"}
        </span>
      </div>
      <SaleBrowser rows={rows} sample={sample} failed={failed} rangeKey={rangeKey} />
      {rows.length === 0 && (
        <div
          className="table-scroll"
          tabIndex={0}
          role="region"
          aria-label="Recent sales table"
        >
          <table>
            <thead>
              <tr>
                <th scope="col">Buyer</th>
                <th scope="col">Details</th>
                <th scope="col" className="sales-extra-column">
                  Paid at (UTC)
                </th>
                <th scope="col" className="sales-extra-column">
                  Ticket type
                </th>
                <th scope="col" className="sales-extra-column">
                  Amount
                </th>
                <th scope="col" className="sales-extra-column">
                  Status
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={6} className="empty-cell">
                  <div className="empty-icon" aria-hidden="true">
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                    >
                      <rect x="4" y="4" width="16" height="16" rx="3" />
                      <path d="M8 9h8M8 13h5" strokeLinecap="round" />
                    </svg>
                  </div>
                  <strong>
                    {failed
                      ? "Sales could not be loaded"
                      : emptyRange
                        ? "No sales in the selected dates"
                        : "No sales recorded yet"}
                  </strong>
                  <p>
                    {failed
                      ? <a href="#dashboard-refresh">Go to the Retry button</a>
                      : emptyRange
                        ? <a href="#date-range-heading">Change or clear the date range</a>
                        : "Payments will appear here after Zeffy sync is connected."}
                  </p>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};

export default SalesPanel;
