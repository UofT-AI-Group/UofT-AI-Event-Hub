"use client";

import { Fragment, useState, type ReactNode } from "react";

type SalesRow = { id: string; cells: ReactNode; details: ReactNode };

export function SalesRows({ rows }: { rows: SalesRow[] }) {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());

  function toggleDetails(id: string) {
    setExpandedIds((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return rows.map(({ id, cells, details }) => {
    const expanded = expandedIds.has(id);
    const detailsId = `payment-details-${id}`;

    return (
      <Fragment key={id}>
        <tr>
          <td>
            <button
              type="button"
              className="button button-quiet"
              aria-expanded={expanded}
              aria-controls={detailsId}
              onClick={() => toggleDetails(id)}
            >
              {expanded ? "Collapse details" : "Expand details"}
            </button>
          </td>
          {cells}
        </tr>
        <tr id={detailsId} hidden={!expanded}>
          <td colSpan={6}>{expanded && details}</td>
        </tr>
      </Fragment>
    );
  });
}
