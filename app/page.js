// Lab sign-in: students type the last 4 digits of their phone number. Works on the
// mentor-approved kiosk, or on a student's own phone when it's at the lab.

import Link from "next/link";
import Kiosk, { KioskClock } from "@/components/Kiosk";
import { LogoTile } from "@/components/Nav";
import { StarWatermark } from "@/components/Star";
import { config } from "@/lib/config";
import { getKioskDevice } from "@/lib/kiosk";
import { openSessions } from "@/lib/labSessions";
import { formatLongDate, formatTime } from "@/lib/time";

export const dynamic = "force-dynamic";

/** "2:05" for 2 hours 5 minutes. The kiosk refreshes every 30 seconds, so this stays current. */
function soFar(ms) {
  const minutes = Math.max(0, Math.floor(ms / 60000));
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}

export default async function KioskPage() {
  const device = await getKioskDevice();
  const open = await openSessions();
  const now = Date.now();

  return (
    <div className="kiosk">
      <section className="kiosk-main">
        <header className="kiosk-head">
          <LogoTile />
          <div>
            <div style={{ fontWeight: 800, fontStretch: "125%", fontSize: 21 }}>{config.siteTitle}</div>
            <div className="muted" style={{ fontSize: 14 }}>Lab sign-in</div>
          </div>
          <nav className="row" aria-label="Other pages" style={{ marginLeft: "auto", gap: 18, fontSize: 15, fontWeight: 600 }}>
            <Link href="/leaderboard" style={{ textDecoration: "none" }}>Leaderboard</Link>
            <Link href="/mentor" style={{ textDecoration: "none" }}>Mentors</Link>
          </nav>
        </header>

        {/* The approved lab kiosk signs in directly; any other device must be at the lab. */}
        <Kiosk needsLocation={!device} />
      </section>

      <aside className="kiosk-side">
        <StarWatermark />
        <KioskClock timeZone={config.timeZone} initial={formatTime(now)} />
        <span style={{ marginTop: 10, fontSize: 17, color: "var(--muted-on-dark)" }}>{formatLongDate()}</span>

        <div className="in-lab-head">
          <h2 style={{ fontSize: 19 }}>In the lab now</h2>
          <span className="live-count">{open.length} here</span>
        </div>
        {open.length === 0 ? (
          <p style={{ color: "var(--muted-on-dark)", fontSize: 16 }}>Nobody yet. Be the first one in.</p>
        ) : (
          <ul className="in-lab">
            {open.map((s) => (
              <li key={s.id}>
                <span className="avatar" aria-hidden="true">{s.first_name[0]}{s.last_name[0]}</span>
                <span className="name">{s.first_name} {s.last_name[0]}.</span>
                <span className="since">in {formatTime(s.time_in)}</span>
                <span className="so-far" aria-label={`here for ${soFar(now - s.time_in).replace(":", " hours ")} minutes`}>
                  {soFar(now - s.time_in)}
                </span>
              </li>
            ))}
          </ul>
        )}

        <div className="tag-hint">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--mint)" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true" style={{ flex: "none" }}>
            <path d="M6 8.5a5 5 0 0 1 0 7" />
            <path d="M9.5 6a8.5 8.5 0 0 1 0 12" />
            <path d="M13 3.5a12 12 0 0 1 0 17" />
          </svg>
          <span>
            Leaving? Tap your phone on the tag by the door, then press <strong>Sign out</strong>. Anyone still signed in
            overnight is signed out automatically and flagged for a mentor.
          </span>
        </div>
      </aside>
    </div>
  );
}
