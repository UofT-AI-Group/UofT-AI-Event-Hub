"use client";
import { useState, useMemo } from "react";
import type { Attendee } from "@/lib/attendee-types";
import { PaymentDetails } from "@/app/ops/payment-details";
import { SalesRows } from "@/app/ops/sales-rows";

type SortKey = "date" | "amount";
type SortDir = "asc" | "desc";

const PAGE_SIZE = 25;

function formatMoney(cents: number | null, currency: string | null) {
    if (cents === null) return "Unknown";
    return `${(cents / 100).toLocaleString("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency || "(currency unknown)"}`;
}

function formatPaidAt(value: string | null) {
    if (!value) return "—";
    return new Date(value)
        .toISOString()
        .replace("T", " ")
        .replace(".000Z", " UTC");
}

function SaleBrowser({ rows, sample, failed, rangeKey = "" }: { rows: Attendee[]; sample: boolean; failed: boolean; rangeKey?: string }) {
    // state
    const [query, setQuery] = useState("");
    // null means no filter; every actual label (including "All") stays selectable.
    const [ticketType, setTicketType] = useState<string | null>(null);
    const [status, setStatus] = useState<string | null>(null);
    const [sortKey, setSortKey] = useState<SortKey>("date");
    const [sortDir, setSortDir] = useState<SortDir>("desc");
    const [page, setPage] = useState(1);
    const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
    const [seenRangeKey, setSeenRangeKey] = useState(rangeKey);

    if (rangeKey !== seenRangeKey) {
        setSeenRangeKey(rangeKey);
        setPage(1);
    }

    // Keep an active filter selectable even when refreshed rows no longer include it.
    const ticket_types = useMemo(
        () =>
            [...new Set(rows.map((r) => r.ticket_type).concat(ticketType))]
                .filter((t): t is string => t != null)
                .sort(),
        [rows, ticketType],
    );
    const payment_statuses = useMemo(
        () =>
            [...new Set(rows.map((r) => r.status).concat(status))]
                .filter((s): s is string => s != null)
                .sort(),
        [rows, status],
    );

    const result = useMemo(() => {
        const q = query.trim().toLowerCase();

        const filtered = rows.filter((r) => {
            const matchesQuery =
                q === "" ||
                (r.full_name ?? "").toLowerCase().includes(q) ||
                (r.email ?? "").toLowerCase().includes(q);
            const matchesTicketType =
                ticketType === null || r.ticket_type === ticketType;
            const matchesStatus = status === null || r.status === status;
            return matchesQuery && matchesTicketType && matchesStatus;
        });

        const getSortedValue = (r: Attendee): number | null => {
            if (sortKey === "amount") {
                return typeof r.amount_cents === "number" ? r.amount_cents : null;
            }
            const raw = r.paid_at ?? r.created_at;
            if (!raw) {
                return null;
            }
            const time = new Date(raw).getTime();
            return Number.isNaN(time) ? null : time;
        };
        return filtered.sort((a, b) => {
            const aValue = getSortedValue(a);
            const bValue = getSortedValue(b);
            if (aValue === null && bValue === null) return 0;
            if (aValue === null) return 1;
            if (bValue === null) return -1;
            return sortDir === "asc" ? aValue - bValue : bValue - aValue;
        });
    }, [rows, query, ticketType, status, sortKey, sortDir]);

    // pagination after filtering and sorting
    const totalPages = Math.max(1, Math.ceil(result.length / PAGE_SIZE));
    const currentPage = Math.min(page, totalPages);
    if (!failed && page !== currentPage) setPage(currentPage);
    if (rows.length === 0) return null;

    const start = (currentPage - 1) * PAGE_SIZE;
    const pageRows = result.slice(start, start + PAGE_SIZE);

    function handleSort(key: SortKey) {
        if (sortKey === key) {
            setSortDir(sortDir === "asc" ? "desc" : "asc");
        } else {
            setSortKey(key);
            setSortDir("desc");
        }
        setPage(1);
    }

    function ariaSortFor(key: SortKey): "ascending" | "descending" | "none" {
        if (sortKey !== key) return "none";
        return sortDir === "asc" ? "ascending" : "descending";
    }

    function arrowFor(key: SortKey) {
        if (sortKey !== key) return "↕";
        return sortDir === "asc" ? "↑" : "↓";
    }

    function clearFilters() {
        setQuery("");
        setTicketType(null);
        setStatus(null);
        setPage(1);
    }

    function toggleDetails(id: string) {
        setExpandedIds((previous) => {
            const next = new Set(previous);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    }

    const hasFilters =
        query.trim() !== "" || ticketType !== null || status !== null;

    const end = Math.min(start + PAGE_SIZE, result.length);

    return (
        <section aria-label="Sales table">
            <div className="table-controls">
                <label className="control control-search">
                    <span>Search</span>
                    <input
                        type="search"
                        placeholder="Search by name or email"
                        value={query}
                        onChange={(e) => {
                            setQuery(e.target.value);
                            setPage(1);
                        }}
                    />
                </label>
                <label className="control">
                    <span>Ticket type</span>
                    <select
                        value={ticketType === null ? "" : `value:${ticketType}`}
                        onChange={(e) => {
                            setTicketType(e.target.value === "" ? null : e.target.value.slice("value:".length));
                            setPage(1);
                        }}
                    >
                        <option value="">All ticket types</option>
                        {ticket_types.map((type) => (
                            <option key={type} value={`value:${type}`}>
                                {type}
                            </option>
                        ))}
                    </select>
                </label>
                <label className="control">
                    <span>Payment status</span>
                    <select
                        value={status === null ? "" : `value:${status}`}
                        onChange={(e) => {
                            setStatus(e.target.value === "" ? null : e.target.value.slice("value:".length));
                            setPage(1);
                        }}
                    >
                        <option value="">All statuses</option>
                        {payment_statuses.map((s) => (
                            <option key={s} value={`value:${s}`}>
                                {s}
                            </option>
                        ))}
                    </select>
                </label>
                <label className="control sales-mobile-sort">
                    <span>Sort by</span>
                    <select
                        value={`${sortKey}:${sortDir}`}
                        onChange={(e) => {
                            const [key, direction] = e.target.value.split(":") as [SortKey, SortDir];
                            setSortKey(key);
                            setSortDir(direction);
                            setPage(1);
                        }}
                    >
                        <option value="date:desc">Newest first</option>
                        <option value="date:asc">Oldest first</option>
                        <option value="amount:desc">Highest amount</option>
                        <option value="amount:asc">Lowest amount</option>
                    </select>
                </label>
                {hasFilters && (
                    <button
                        type="button"
                        className="button button-quiet"
                        onClick={clearFilters}
                    >
                        Clear filters
                    </button>
                )}
            </div>

            {result.length === 0 ? (
                <div className="empty-cell table-empty">
                    <div className="empty-icon" aria-hidden="true">
                        <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.5"
                        >
                            <circle cx="11" cy="11" r="6" />
                            <path d="m20 20-4.5-4.5" strokeLinecap="round" />
                        </svg>
                    </div>
                    <strong>No matching sales</strong>
                    <p>No sales match your search or filters.</p>
                    <button
                        type="button"
                        className="button button-quiet"
                        onClick={clearFilters}
                    >
                        Clear filters
                    </button>
                </div>
            ) : (
                <>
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
                                    <th scope="col" className="sales-extra-column" aria-sort={ariaSortFor("date")}>
                                        <button
                                            type="button"
                                            className={`sort-button ${sortKey === "date" ? "is-active" : ""}`}
                                            onClick={() => handleSort("date")}
                                        >
                                            Paid at (UTC)
                                            <span className="sort-arrow" aria-hidden="true">
                                                {arrowFor("date")}
                                            </span>
                                        </button>
                                    </th>
                                    <th scope="col" className="sales-extra-column">Ticket type</th>
                                    <th scope="col" className="sales-extra-column" aria-sort={ariaSortFor("amount")}>
                                        <button
                                            type="button"
                                            className={`sort-button ${sortKey === "amount" ? "is-active" : ""}`}
                                            onClick={() => handleSort("amount")}
                                        >
                                            Amount
                                            <span className="sort-arrow" aria-hidden="true">
                                                {arrowFor("amount")}
                                            </span>
                                        </button>
                                    </th>
                                    <th scope="col" className="sales-extra-column">Status</th>
                                </tr>
                            </thead>

                            <tbody>
                                <SalesRows expandedIds={expandedIds} onToggle={toggleDetails} rows={pageRows.map((row) => {
                                    const amount = formatMoney(row.amount_cents, row.currency);
                                    let badgeStatus = "badge-success"
                                    switch (row.status) {
                                        case "succeeded":
                                            badgeStatus = "badge-success";
                                            break;
                                        case "failed":
                                            badgeStatus = "badge-danger";
                                            break;
                                        case "pending":
                                            badgeStatus = "badge-info";
                                            break;
                                        default:
                                            badgeStatus = "";
                                            break;
                                    }


                                    const statusBadge = <span className={`badge ${badgeStatus}`}>{row.status || "Unknown"}</span>;
                                    return {
                                        id: row.id,
                                        buyer: (
                                            <>
                                                <span className="buyer-name">{row.full_name || "Unnamed buyer"}</span>
                                                <span className="buyer-email">{row.email || "No email recorded"}</span>
                                                <span className="sales-mobile-summary"><span>{amount}</span>{statusBadge}</span>
                                            </>
                                        ),
                                        cells: (
                                            <>
                                                <td className="sales-extra-column date-cell">
                                                    {formatPaidAt(row.paid_at ?? row.created_at)}
                                                    {!row.paid_at && <span className="date-note">Created time (no paid time)</span>}
                                                </td>
                                                <td className="sales-extra-column">{row.ticket_type || "Unknown"}</td>
                                                <td className="sales-extra-column amount-cell">{amount}</td>
                                                <td className="sales-extra-column">{statusBadge}</td>
                                            </>
                                        ),
                                        details: <PaymentDetails row={row} sample={sample} />,
                                    };
                                })} />
                            </tbody>
                        </table>
                    </div>

                    <div className="table-footer">
                        <p aria-live="polite">
                            Showing {start + 1}–{end} of {result.length} sales
                        </p>
                        <nav aria-label="Pagination" className="sales-pagination">
                            <button
                                type="button"
                                className="button button-quiet"
                                onClick={() => setPage(currentPage - 1)}
                                disabled={currentPage === 1}
                            >
                                Previous
                            </button>
                            <span>
                                Page {currentPage} of {totalPages}
                            </span>
                            <button
                                type="button"
                                className="button button-quiet"
                                onClick={() => setPage(currentPage + 1)}
                                disabled={currentPage === totalPages}
                            >
                                Next
                            </button>
                        </nav>
                    </div>
                </>
            )}
        </section>
    );
}

export default SaleBrowser;
