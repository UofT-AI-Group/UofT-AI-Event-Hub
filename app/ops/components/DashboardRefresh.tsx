"use client";

import { useEffect, useRef, useTransition } from "react";
import { useRouter } from "next/navigation";

export default function DashboardRefresh() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const inFlight = useRef(false);

  useEffect(() => {
    if (!pending) inFlight.current = false;
  }, [pending]);

  function refresh() {
    if (inFlight.current) return;
    inFlight.current = true;
    startTransition(() => router.refresh());
  }

  return (
    <button className="button button-quiet button-refresh" type="button" aria-disabled={pending} onClick={refresh}>
      <span aria-live="polite">{pending ? "Refreshing…" : "Refresh"}</span>
    </button>
  );
}
