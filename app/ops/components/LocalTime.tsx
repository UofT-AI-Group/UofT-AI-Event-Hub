"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

export default function LocalTime({ value }: { value: string }) {
  // The server cannot know the viewer's timezone. Keep hydration consistent,
  // then use the browser's own locale/timezone without changing the instant.
  const hydrated = useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot);
  const formatter = hydrated ? new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "long",
  }) : null;

  return (
    <time dateTime={value} title={formatter?.resolvedOptions().timeZone}>
      {formatter ? formatter.format(new Date(value)) : "Loading local time..."}
    </time>
  );
}
