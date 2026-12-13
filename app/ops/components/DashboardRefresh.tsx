"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

export default function DashboardRefresh({ loadedAt, sample }: { loadedAt: string | null; sample: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const inFlight = useRef(false);
  const [lastSuccess, setLastSuccess] = useState(loadedAt);

  if (loadedAt !== null && loadedAt !== lastSuccess) {
    setLastSuccess(loadedAt);
  }

  useEffect(() => {
    if (!pending) inFlight.current = false;
  }, [pending]);

  function refresh() {
    if (inFlight.current) return;
    inFlight.current = true;
    startTransition(() => router.refresh());
  }

  return (
    <div className="refresh-control">
      <button className="button button-quiet button-refresh" type="button" aria-disabled={pending} onClick={refresh}>
        <span aria-live="polite">{pending ? "Refreshing…" : "Refresh"}</span>
      </button>
      <p>
        {sample ? "Sample preview last refreshed" : "Last refreshed"}<br />
        {lastSuccess
          ? <time dateTime={lastSuccess}>{lastSuccess.slice(0, 19).replace("T", " ")} UTC</time>
          : "Not loaded yet"}
      </p>
    </div>
  );
}
