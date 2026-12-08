"use client";

// "2h 15m" since a time, kept up to date while the page is open.

import { useEffect, useState } from "react";

export function elapsedLabel(ms) {
  const minutes = Math.max(0, Math.floor(ms / 60000));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m`;
}

export default function Elapsed({ since }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(id);
  }, []);
  // The server's clock and the phone's can differ by a minute, so don't warn about it.
  return <span suppressHydrationWarning>{elapsedLabel(now - since)}</span>;
}
