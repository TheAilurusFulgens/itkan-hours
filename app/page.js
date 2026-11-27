// The lab kiosk: students type the last 4 digits of their phone number to sign in.

import Link from "next/link";
import Kiosk, { KioskClock } from "@/components/Kiosk";
import { config } from "@/lib/config";
import { getKioskDevice } from "@/lib/kiosk";
import { openSessions } from "@/lib/labSessions";
import { formatLongDate, formatTime } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function KioskPage() {
  const device = await getKioskDevice();
  const open = await openSessions();

  return (
    <div className="kiosk">
      <section className="kiosk-main">
        <header className="kiosk-head">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/itkan-logo.png" alt="ITKAN Robotics logo" />
          <div>
            <div style={{ fontFamily: "var(--font-head)", fontWeight: 700, fontSize: 26 }}>{config.siteTitle}</div>
            <div className="muted">Lab sign-in · {formatLongDate()}</div>
          </div>
          <KioskClock timeZone={config.timeZone} initial={formatTime(Date.now())} />
        </header>

        {device ? (
          <Kiosk />
        ) : (
          <div className="alert warn stack" role="status">
            <strong>This device isn't the lab kiosk.</strong>
            <span>
              Students can only sign in on a device a mentor has approved, so nobody can sign in from home. A mentor
              can turn this on from the <Link href="/mentor">mentor dashboard</Link>.
            </span>
          </div>
        )}

        <nav className="row small" aria-label="Other pages" style={{ marginTop: "auto" }}>
          <Link href="/leaderboard">Leaderboard</Link>
          <span className="muted">·</span>
          <Link href="/mentor">Mentor dashboard</Link>
        </nav>
      </section>

      <aside className="kiosk-side">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h2>In the lab now</h2>
          <span className="pill">{open.length} {open.length === 1 ? "student" : "students"}</span>
        </div>
        {open.length === 0 ? (
          <p className="muted">Nobody yet.</p>
        ) : (
          <ul className="in-lab">
            {open.map((s) => (
              <li key={s.id}>
                <span className="avatar" aria-hidden="true">{s.first_name[0]}{s.last_name[0]}</span>
                <span className="name">{s.first_name} {s.last_name[0]}.</span>
                <span className="muted">since {formatTime(s.time_in)}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="muted small" style={{ marginTop: "auto" }}>
          A mentor signs you out when you leave. Anyone not signed out is signed out automatically overnight and
          flagged for review.
        </p>
      </aside>
    </div>
  );
}
