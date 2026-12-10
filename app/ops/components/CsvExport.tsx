"use client";

import { useId, useRef, useState } from "react";
import { downloadAttendeesCsv, type CsvDownloadResult } from "@/lib/csv-download";

export default function CsvExport({ disabledReason }: { disabledReason?: string }) {
  const noteId = useId();
  const errorId = useId();
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<CsvDownloadResult | null>(null);
  const error = result === "unauthorized" || result === "failed";

  async function handleExport() {
    if (disabledReason || inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setResult(null);
    try {
      setResult(await downloadAttendeesCsv());
    } catch {
      setResult("failed");
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return (
    <div className="export-control">
      <button
        className="button button-quiet button-export"
        type="button"
        onClick={handleExport}
        disabled={Boolean(disabledReason) || pending}
        aria-busy={pending}
        aria-describedby={`${noteId}${error ? ` ${errorId}` : ""}`}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="M12 3v12m-4-4 4 4 4-4M5 16v4h14v-4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {pending ? "Exporting..." : "Export CSV"}
      </button>
      <span id={noteId}>{disabledReason ?? "Downloads all synced payments, including every status."}</span>
      {error && (
        <p className="export-feedback export-error" role="alert" id={errorId}>
          {result === "unauthorized" ? (
            <>Your session has expired. <a href="/ops/login">Sign in again</a> to download the CSV.</>
          ) : "Unable to export CSV right now. Please try again."}
        </p>
      )}
      <p className="export-feedback export-success" role="status">
        {result === "started" ? "CSV download started." : ""}
      </p>
    </div>
  );
}
