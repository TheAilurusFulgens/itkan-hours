// What a student sees after tapping their phone on one of the lab's NFC tags.

import Link from "next/link";
import { cookies } from "next/headers";
import { forgetPhoneAction, tapCodeAction, tapSignOutAction } from "@/app/actions/tap";
import ActionForm from "@/components/ActionForm";
import { LogoTile } from "@/components/Nav";
import { StarBadge, STAR_PATH } from "@/components/Star";
import StarDial from "@/components/StarDial";
import TapSignOut from "@/components/TapSignOut";
import { config } from "@/lib/config";
import { recentSessions, seasonStanding } from "@/lib/hours";
import { getOpenSession } from "@/lib/labSessions";
import { DEVICE_COOKIE, getTap, REFUSED, SIGN_OUT_MINUTES, studentForDevice, TAP_COOKIE } from "@/lib/nfc";
import { rankNote } from "@/lib/rankNote";
import { formatTime } from "@/lib/time";

const minutesLeft = (tap) => Math.max(1, Math.ceil((tap.expires_at - Date.now()) / 60000));
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
/** 2.25 hours -> "2:15" */
function clock(hours) {
  const minutes = Math.round(hours * 60);
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}

/** The star with a check (done) or an exclamation mark (didn't work) in it. */
function ResultStar({ ok, size = 84 }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" style={{ flex: "none" }}>
      <path d={STAR_PATH} fill={ok ? "var(--mint)" : "var(--gold)"} />
      {ok ? (
        <path d="M33 51 L45 63 L68 39" fill="none" stroke="#0e1640" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <path d="M50 32 V55 M50 67 V68" fill="none" stroke="#0e1640" strokeWidth="7" strokeLinecap="round" />
      )}
    </svg>
  );
}

/** A finished tap: a big star and the message, with the time it happened. */
function Result({ ok, when, children }) {
  return (
    <div className="tap-done" role="status">
      <ResultStar ok={ok} />
      <div className="stack" style={{ gap: 4 }}>
        {when && <span className="when">{formatTime(when)}</span>}
        <h1 style={{ fontSize: 23 }}>{children}</h1>
      </div>
    </div>
  );
}

/** After signing out with a tap: this visit, the season, and the leaderboard card. */
async function SignedOut({ tap }) {
  const [visit] = await recentSessions(tap.student_id, 1);
  const standing = await seasonStanding(tap.student_id, visit);
  const note = standing ? rankNote(standing) : null;
  return (
    <>
      <Result ok when={visit?.time_out ?? tap.completed_at}>Signed out. Thanks, {tap.first_name}.</Result>
      <div className="tap-tiles">
        <div>
          <span className="label">This visit</span>
          <span className="value">{visit?.hours != null ? clock(visit.hours) : "—"}</span>
        </div>
        {standing && (
          <div>
            <span className="label">Season</span>
            <span className="value">{standing.hours.toFixed(1)}<small> hrs</small></span>
          </div>
        )}
      </div>
      {note && (
        <div className="rank-card">
          <StarBadge label={standing.rank} size={52} fill="var(--periwinkle)" />
          <span>
            <strong>{note.title}</strong>
            <span className="sub">{note.detail}</span>
          </span>
        </div>
      )}
      <Link href="/leaderboard" className="btn on-dark" style={{ marginTop: 12 }}>
        See the leaderboard
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
      </Link>
    </>
  );
}

export const dynamic = "force-dynamic";
export const metadata = { title: "Tap · ITKAN Hours" };

export default async function TapPage({ searchParams }) {
  const { error, forgot } = await searchParams;
  const store = await cookies();
  const tap = error ? null : await getTap(store.get(TAP_COOKIE)?.value);
  const linked = await studentForDevice(store.get(DEVICE_COOKIE)?.value);
  // The lab's tag toggles, so before we know who's tapping it's "sign in or out".
  const verb = tap?.action === "out" ? "sign out" : "sign in or out";
  const open = tap?.status === "confirm" ? await getOpenSession(tap.student_id) : null;

  let state = "Lab sign-in";
  let body;
  if (error) {
    body = (
      <>
        <div className="alert error" role="alert" style={{ marginTop: 28 }}>{REFUSED[error] ?? "That tap didn't work. Try again."}</div>
        <p className="tap-note" style={{ textAlign: "left" }}>If tapping keeps failing, sign in on the lab kiosk or ask a mentor.</p>
      </>
    );
  } else if (forgot) {
    body = <div className="alert success" role="status" style={{ marginTop: 28 }}>This phone is no longer linked to anyone. Tap a tag to link it to you.</div>;
  } else if (!tap) {
    body = (
      <>
        <h1 className="tap-hello">Tap the tag at the lab</h1>
        <p className="tap-text">
          Hold your phone near the tag by the door, then tap the notification that pops up. One tap signs you in. When you
          leave, tap again and press Sign out.
        </p>
      </>
    );
  } else if (tap.status === "done" && tap.action === "out" && tap.ok === 1) {
    state = "Signed out";
    body = <SignedOut tap={tap} />;
  } else if (tap.status === "done") {
    if (tap.ok === 1) state = "Signed in";
    // A successful sign-in message already says the time ("Signed in at 3:30 PM").
    body = <Result ok={tap.ok === 1} when={tap.ok === 1 ? null : tap.completed_at}>{tap.result}</Result>;
  } else if (tap.status === "confirm" && open) {
    // Signed in already: show their time and let them sign out once their area is clean.
    state = "Signed in";
    body = (
      <>
        <h1 className="tap-hello">Hi {tap.first_name}, you&apos;re in the lab.</h1>
        <StarDial since={open.time_in} />
        <p className="tap-note" style={{ marginTop: 10, fontSize: 14 }}>Each point is an hour. In since {formatTime(open.time_in)}.</p>
        <TapSignOut action={tapSignOutAction} />
        <p className="tap-note">Not leaving yet? Close this page. The button works for {plural(minutesLeft(tap), "more minute")}.</p>
      </>
    );
  } else if (tap.status === "confirm") {
    // Signed out some other way (a mentor, the kiosk) since the tap.
    state = "Signed out";
    body = <Result ok>{tap.first_name}, you&apos;re already signed out.</Result>;
  } else if (tap.status === "pending") {
    body = (
      <>
        <h1 className="tap-hello">First time on this phone?</h1>
        <p className="tap-text">
          Type the last 4 digits of your phone number to {verb}. We&apos;ll remember this phone, so next time one tap is enough.
        </p>
        <ActionForm action={tapCodeAction}>
          <div className="field" style={{ marginTop: 18 }}>
            <label htmlFor="tap-code">Last 4 digits of your phone number</label>
            <input
              id="tap-code"
              name="code"
              type="text"
              inputMode="numeric"
              pattern="[0-9]{4}"
              maxLength={4}
              autoComplete="off"
              required
              autoFocus
              style={{ minHeight: 64, fontFamily: "var(--font-mono)", fontSize: 30, letterSpacing: "0.4em", textAlign: "center" }}
            />
          </div>
          <button className="btn primary" type="submit" style={{ minHeight: 56, borderRadius: 16, fontSize: 18 }}>
            {verb === "sign out" ? "Sign out" : "Continue"}
          </button>
        </ActionForm>
        <p className="tap-note">This tap works for {plural(minutesLeft(tap), "more minute")}.</p>
      </>
    );
  } else if (tap.status === "expired") {
    body = (
      <div className="alert warn" role="status" style={{ marginTop: 28 }}>
        This tap timed out after {tap.student_id ? SIGN_OUT_MINUTES : config.nfc.tapMinutes} minutes. Tap the tag again.
      </div>
    );
  } else {
    body = <div className="alert error" role="alert" style={{ marginTop: 28 }}>Too many wrong codes. Tap the tag again, or sign in on the lab kiosk.</div>;
  }

  return (
    <div className="tap-screen">
      <main className="tap-col">
        <header className="tap-head">
          <LogoTile />
          <span className="brand-name">{config.siteTitle}</span>
          <span className={`state${state === "Signed in" ? " live-count" : ""}`}>{state}</span>
        </header>

        {body}

        <footer className="tap-foot">
          {linked ? (
            <form action={forgetPhoneAction}>
              This phone signs in as <strong>{linked.first_name} {linked.last_name}</strong>.{" "}
              <button className="btn-link" type="submit">Not you?</button>
            </form>
          ) : (
            <Link href="/leaderboard">Leaderboard</Link>
          )}
        </footer>
      </main>
    </div>
  );
}
