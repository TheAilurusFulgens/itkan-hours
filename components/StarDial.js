"use client";

// The visit timer on the /tap page: the logo's star fills in clockwise from its top tip,
// in the logo's own colours, with the time in the middle. The whole star is 8 hours, so
// each tip it reaches is another 2 hours.

import { useEffect, useState } from "react";
import { LOGO_TONES, STAR_PIECES } from "@/components/Star";

const FULL_STAR_HOURS = 8;
const BAND = 7.9;

/**
 * How much of each piece is lit after `hours`, as SVG dash patterns. The fill starts at the
 * top tip, which is partway along the top piece, so that piece is lit in two parts: from
 * its tip to its end first, and from its start to its tip last.
 */
function litDashes(hours) {
  const total = STAR_PIECES.reduce((sum, p) => sum + p.length, 0);
  let left = Math.min(hours / FULL_STAR_HOURS, 1) * total;
  const take = (n) => {
    const used = Math.min(left, n);
    left -= used;
    return used;
  };
  const [top, ...rest] = STAR_PIECES;
  const topEnd = take(top.length - top.apexAt);
  const others = rest.map((p) => `${take(p.length)} ${p.length}`);
  const topStart = take(top.apexAt);
  return [`${topStart} ${top.apexAt - topStart} ${topEnd} ${top.length}`, ...others];
}

export default function StarDial({ since }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(id);
  }, []);

  const minutes = Math.max(0, Math.floor((now - since) / 60000));
  const whole = Math.floor(minutes / 60);
  const clock = `${whole}:${String(minutes % 60).padStart(2, "0")}`;
  const dashes = litDashes(minutes / 60);
  const line = { fill: "none", strokeWidth: BAND, strokeLinejoin: "miter", strokeLinecap: "butt" };

  return (
    <div className="dial" role="img" aria-label={`In the lab for ${whole} hours ${minutes % 60} minutes`}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        {STAR_PIECES.map((p, i) => <path key={`track${i}`} d={p.d} stroke="var(--dial-track)" {...line} />)}
        {STAR_PIECES.map((p, i) => (
          <path key={`lit${i}`} d={p.d} stroke={LOGO_TONES[i]} strokeDasharray={dashes[i]} suppressHydrationWarning {...line} />
        ))}
      </svg>
      {/* The server's clock and the phone's can differ by a minute, so don't warn about it. */}
      <div className="dial-time" aria-hidden="true">
        <span className="t" suppressHydrationWarning>{clock}</span>
        <span className="u">HRS : MIN</span>
      </div>
    </div>
  );
}
