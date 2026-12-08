"use client";

// The visit timer on the /tap page: the logo's 8-point star, one point lit per hour of
// this visit (clockwise from the top), with the time in the middle. The point for the
// hour in progress fills in gradually.

import { useEffect, useState } from "react";
import { STAR_PATH, STAR_TIPS } from "@/components/Star";

export default function StarDial({ since }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(id);
  }, []);

  const minutes = Math.max(0, Math.floor((now - since) / 60000));
  const hours = minutes / 60;
  const whole = Math.floor(hours);
  const clock = `${whole}:${String(minutes % 60).padStart(2, "0")}`;
  const lit = Math.min(whole, STAR_TIPS.length);

  return (
    <div className="dial" role="img" aria-label={`In the lab for ${whole} hours ${minutes % 60} minutes`}>
      <svg viewBox="0 0 100 100" width="240" height="240" aria-hidden="true">
        <path d={STAR_PATH} fill="var(--lapis-2)" />
        {STAR_TIPS.map((d, i) => {
          if (i < lit) return <path key={i} d={d} fill="var(--mint)" />;
          if (i === lit) return <path key={i} d={d} fill="var(--mint)" fillOpacity={0.12 + 0.5 * (hours - whole)} />;
          return <path key={i} d={d} fill="var(--lapis-3)" />;
        })}
        <path d={STAR_PATH} fill="none" stroke="var(--periwinkle)" strokeOpacity="0.55" strokeWidth="0.5" />
      </svg>
      {/* The server's clock and the phone's can differ by a minute, so don't warn about it. */}
      <div className="dial-time" aria-hidden="true">
        <span className="t" suppressHydrationWarning>{clock}</span>
        <span className="u">HRS : MIN</span>
      </div>
    </div>
  );
}
