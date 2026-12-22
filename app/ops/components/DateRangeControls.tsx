"use client";

import { useId, useState, useTransition, type FormEvent } from "react";
import { usePathname, useRouter } from "next/navigation";
import { parseDateRange, parseUtcDate, type DateRangeError } from "@/lib/date-range";

type DateRangeControlsProps = {
  start: string | null;
  end: string | null;
  errors: DateRangeError[];
  status: string;
  available: string | null;
  excludedUndated: number;
};

function draftValue(value: string | null) {
  return value !== null && parseUtcDate(value) !== null ? value : "";
}

export default function DateRangeControls({ start, end, errors, status, available, excludedUndated }: DateRangeControlsProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const ruleId = useId();
  const errorId = useId();
  const applied = `${start ?? ""}|${end ?? ""}`;
  const [synced, setSynced] = useState(applied);
  const [draftStart, setDraftStart] = useState(() => draftValue(start));
  const [draftEnd, setDraftEnd] = useState(() => draftValue(end));
  const [clientErrors, setClientErrors] = useState<DateRangeError[] | null>(null);

  if (applied !== synced) {
    setSynced(applied);
    setDraftStart(draftValue(start));
    setDraftEnd(draftValue(end));
    setClientErrors(null);
  }

  const shownErrors = clientErrors ?? errors;
  const invalid = (field: "start" | "end") => shownErrors.some((error) => error.field === field || error.field === "range");
  const canClear = Boolean(start || end || draftStart || draftEnd || shownErrors.length);

  function navigate(nextStart: string | null, nextEnd: string | null) {
    const params = new URLSearchParams(window.location.search);
    params.delete("start");
    params.delete("end");
    if (nextStart) params.set("start", nextStart);
    if (nextEnd) params.set("end", nextEnd);
    const query = params.toString();
    startTransition(() => router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false }));
  }

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const incomplete: DateRangeError[] = [];
    for (const field of ["start", "end"] as const) {
      const input = form.elements.namedItem(field);
      if (input instanceof HTMLInputElement && input.validity.badInput) {
        incomplete.push({ field, message: `Enter a complete ${field} date or leave it empty.` });
      }
    }
    if (incomplete.length > 0) {
      setClientErrors(incomplete);
      return;
    }
    const result = parseDateRange(draftStart, draftEnd);
    if (!result.ok) {
      setClientErrors(result.errors);
      return;
    }
    setClientErrors([]);
    navigate(result.range.start, result.range.end);
  }

  function clear() {
    if (pending) return;
    setDraftStart("");
    setDraftEnd("");
    setClientErrors([]);
    navigate(null, null);
  }

  return (
    <section className="panel date-range-panel" aria-labelledby="date-range-heading">
      <div className="date-range-heading">
        <div>
          <h2 id="date-range-heading">Date range</h2>
          <p id={ruleId}>
            Dates are UTC calendar days, and the end date is included in full. Each payment is dated by its paid time, or by its created time when no paid time is recorded.
          </p>
        </div>
        <p className="date-range-status" aria-live="polite">{pending ? "Updating dashboard…" : status}</p>
      </div>

      <form className="date-range-form" method="get" onSubmit={apply} noValidate>
        <label className="control">
          <span>Start date (UTC)</span>
          <input
            type="date"
            name="start"
            value={draftStart}
            max={draftEnd || undefined}
            aria-invalid={invalid("start") || undefined}
            aria-describedby={`${ruleId} ${errorId}`}
            onChange={(event) => setDraftStart(event.target.value)}
          />
        </label>
        <label className="control">
          <span>End date (UTC)</span>
          <input
            type="date"
            name="end"
            value={draftEnd}
            min={draftStart || undefined}
            aria-invalid={invalid("end") || undefined}
            aria-describedby={`${ruleId} ${errorId}`}
            onChange={(event) => setDraftEnd(event.target.value)}
          />
        </label>
        <button type="submit" className="button button-quiet" aria-disabled={pending}>Apply dates</button>
        {canClear && (
          <button type="button" className="button button-quiet" aria-disabled={pending} onClick={clear}>Clear dates</button>
        )}
      </form>

      <div id={errorId} className="date-range-errors" role="alert">
        {shownErrors.length > 0 && (
          <ul>
            {shownErrors.map((error) => <li key={`${error.field}:${error.message}`}>{error.message}</li>)}
          </ul>
        )}
      </div>

      {(available || excludedUndated > 0) && (
        <p className="date-range-note">
          {available}
          {available && excludedUndated > 0 && " "}
          {excludedUndated > 0 && `${excludedUndated.toLocaleString("en-CA")} payment ${excludedUndated === 1 ? "row has" : "rows have"} no valid date and ${excludedUndated === 1 ? "is" : "are"} hidden while a date range is set.`}
        </p>
      )}
    </section>
  );
}
