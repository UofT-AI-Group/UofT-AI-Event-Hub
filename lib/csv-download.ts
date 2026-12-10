export type CsvDownloadResult = "started" | "unauthorized" | "failed";

// Browser-only download helper. Data and credentials stay behind the ops route.
export async function downloadAttendeesCsv(): Promise<CsvDownloadResult> {
  let objectUrl: string | undefined;
  let link: HTMLAnchorElement | undefined;

  try {
    const response = await fetch("/api/ops/export", {
      credentials: "same-origin",
      cache: "no-store",
      redirect: "error",
    });
    if (response.status === 401) return "unauthorized";
    if (!response.ok || !/^text\/csv(?:;|$)/i.test(response.headers.get("Content-Type") ?? "")) {
      return "failed";
    }

    objectUrl = URL.createObjectURL(await response.blob());
    link = document.createElement("a");
    link.href = objectUrl;
    link.download = "conferencex-attendees.csv";
    document.body.append(link);
    link.click();
    return "started";
  } catch {
    return "failed";
  } finally {
    link?.remove();
    if (objectUrl) {
      const url = objectUrl;
      // Allow the browser to start consuming the download before releasing it.
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }
}
