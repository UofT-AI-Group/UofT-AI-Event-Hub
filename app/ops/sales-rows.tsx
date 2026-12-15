import { Fragment, type ReactNode } from "react";

type SalesRow = { id: string; buyer: ReactNode; cells: ReactNode; details: ReactNode };

type SalesRowsProps = {
  rows: SalesRow[];
  expandedIds: ReadonlySet<string>;
  onToggle: (id: string) => void;
};

export function SalesRows({ rows, expandedIds, onToggle }: SalesRowsProps) {
  return rows.map(({ id, buyer, cells, details }) => {
    const expanded = expandedIds.has(id);
    const detailsId = `payment-details-${id}`;

    return (
      <Fragment key={id}>
        <tr>
          <td>{buyer}</td>
          <td>
            <button
              type="button"
              className="button button-quiet sales-details-toggle"
              aria-expanded={expanded}
              aria-controls={detailsId}
              onClick={() => onToggle(id)}
            >
              {expanded ? "Collapse details" : "Expand details"}
            </button>
          </td>
          {cells}
        </tr>
        <tr id={detailsId} hidden={!expanded}>
          <td className="payment-details-cell" colSpan={6}>{expanded && details}</td>
        </tr>
      </Fragment>
    );
  });
}
