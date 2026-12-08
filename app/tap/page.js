// What a student sees after tapping their phone on one of the lab's NFC tags.

import Link from "next/link";
import { cookies } from "next/headers";
import { forgetPhoneAction, tapCodeAction, tapSignOutAction } from "@/app/actions/tap";
import ActionForm from "@/components/ActionForm";
import Elapsed from "@/components/Elapsed";
import TapSignOut from "@/components/TapSignOut";
import { config } from "@/lib/config";
import { getOpenSession } from "@/lib/labSessions";
import { DEVICE_COOKIE, getTap, REFUSED, SIGN_OUT_MINUTES, studentForDevice, TAP_COOKIE } from "@/lib/nfc";
import { formatTime } from "@/lib/time";

const CHECK_ICON = (
  <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);
const ALERT_ICON = (
  <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
    <path d="M12 7v6" />
    <path d="M12 17h.01" />
  </svg>
);

const minutesLeft = (tap) => Math.max(1, Math.ceil((tap.expires_at - Date.now()) / 60000));

export const dynamic = "force-dynamic";
export const metadata = { title: "Tap · ITKAN Hours" };

export default async function TapPage({ searchParams }) {
  const { error, forgot } = await searchParams;
  const store = await cookies();
  const tap = error ? null : await getTap(store.get(TAP_COOKIE)?.value);
  const linked = await studentForDevice(store.get(DEVICE_COOKIE)?.value);
  // The lab's tag toggles, so before we know who's tapping it's "sign in or out".
  const verb = tap?.action === "out" ? "sign out" : "sign in or out";

  let body;
  if (error) {
    body = (
      <>
        <div className="alert error" role="alert">{REFUSED[error] ?? "That tap didn't work. Try again."}</div>
        <p className="muted small">If tapping keeps failing, sign in on the lab kiosk or ask a mentor.</p>
      </>
    );
  } else if (forgot) {
    body = <div className="alert success" role="status">This phone is no longer linked to anyone. Tap a tag to link it to you.</div>;
  } else if (!tap) {
    body = <p>Hold your phone near the tag at the lab, then tap the notification that pops up. One tap signs you in; when you leave, tap again and press Sign out.</p>;
  } else if (tap.status === "done") {
    const ok = tap.ok === 1;
    body = (
      <div className={`tap-result ${ok ? "ok" : "warn"}`} role="status">
        <div className="icon">{ok ? CHECK_ICON : ALERT_ICON}</div>
        <p>{tap.result}</p>
      </div>
    );
  } else if (tap.status === "confirm") {
    // Signed in already: show their time and let them sign out once their area is clean.
    const open = await getOpenSession(tap.student_id);
    body = open ? (
      <>
        <span className="tap-live">
          <span className="dot" aria-hidden="true" /> Signed in
        </span>
        <h1 className="tap-hello">Hi {tap.first_name}, you&apos;re in the lab.</h1>
        <div className="tap-timer">
          <div className="label">Time this visit</div>
          <div className="time">
            <Elapsed since={open.time_in} />
          </div>
          <div className="since">since {formatTime(open.time_in)}</div>
        </div>
        <TapSignOut action={tapSignOutAction} />
        <p className="muted small" style={{ margin: 0, textAlign: "center" }}>
          Not leaving yet? Just close this page. This button works for {minutesLeft(tap)} more minute{minutesLeft(tap) === 1 ? "" : "s"}.
        </p>
      </>
    ) : (
      // Signed out some other way (a mentor, the kiosk) since the tap.
      <div className="tap-result ok" role="status">
        <div className="icon">{CHECK_ICON}</div>
        <p>{tap.first_name}, you&apos;re already signed out.</p>
      </div>
    );
  } else if (tap.status === "pending") {
    body = (
      <>
        <p style={{ margin: 0 }}>
          First time on this phone? Enter the last 4 digits of your phone number to {verb}. We'll remember this phone, so
          next time just tap.
        </p>
        <ActionForm action={tapCodeAction}>
          <div className="field">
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
              style={{ fontSize: 28, letterSpacing: "0.3em", textAlign: "center" }}
            />
          </div>
          <button className="btn primary" type="submit" style={{ minHeight: 52, fontSize: 18 }}>
            {verb === "sign out" ? "Sign out" : "Continue"}
          </button>
        </ActionForm>
        <p className="muted small" style={{ margin: 0 }}>This tap works for {minutesLeft(tap)} more minute{minutesLeft(tap) === 1 ? "" : "s"}.</p>
      </>
    );
  } else if (tap.status === "expired") {
    body = (
      <div className="alert warn" role="status">
        This tap timed out after {tap.student_id ? SIGN_OUT_MINUTES : config.nfc.tapMinutes} minutes. Tap the tag again.
      </div>
    );
  } else {
    body = <div className="alert error" role="alert">Too many wrong codes. Tap the tag again, or sign in on the lab kiosk.</div>;
  }

  return (
    <main className="page" style={{ maxWidth: 520, margin: "0 auto" }}>
      <div className="card stack" style={{ gap: 18 }}>
        <div className="row" style={{ gap: 12, flexWrap: "nowrap" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/itkan-logo.png" alt="" width={48} height={48} />
          <div>
            <div style={{ fontFamily: "var(--font-head)", fontWeight: 700, fontSize: 22 }}>{config.siteTitle}</div>
            <div className="muted small">Tap to {tap ? verb : "sign in or out"}</div>
          </div>
        </div>

        {body}

        {linked && (
          <form action={forgetPhoneAction} className="small muted">
            This phone signs in as <strong style={{ color: "var(--ink)" }}>{linked.first_name} {linked.last_name}</strong>.{" "}
            <button className="btn-link" type="submit">Not you?</button>
          </form>
        )}
      </div>
      <p className="small" style={{ textAlign: "center", marginTop: 16 }}>
        <Link href="/leaderboard">Leaderboard</Link>
      </p>
    </main>
  );
}
