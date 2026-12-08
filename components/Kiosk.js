"use client";

import { useRouter } from "next/navigation";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { kioskSignInAction } from "@/app/actions/kiosk";
import { detectBrowser, locationHelp } from "@/lib/locationHelp";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "clear", "0", "back"];
const MESSAGE_SECONDS = 5;
const REFRESH_SECONDS = 30; // picks up sign-outs mentors make by text

// Phones often give a rough Wi-Fi/cell guess first and a sharper GPS fix a few seconds
// later. We take the first reading this good, or the best one within REFINE_MS.
const GOOD_ENOUGH_METERS = 50;
const REFINE_MS = 6000;
// No reading at all after this long (counted from when the student allows location,
// not from the tap, so time spent reading the pop-ups doesn't count).
const NO_FIX_TIMEOUT_MS = 20000;

/**
 * Asks the browser where this device is.
 * Resolves to { lat, lng, accuracy }; rejects with { reason } where reason is
 * "denied" (student tapped Don't Allow), "blocked" (a setting refused without asking),
 * "timeout", "unavailable" or "unsupported".
 */
function getLocation() {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) return reject({ reason: "unsupported" });
    const startedAt = Date.now();
    let best = null;
    let settled = false;
    let refineTimer = null;
    let watchId = null;

    const finish = (fn) => {
      if (settled) return;
      settled = true;
      if (watchId != null) navigator.geolocation.clearWatch(watchId);
      clearTimeout(refineTimer);
      clearTimeout(hardStop);
      fn();
    };

    // Safety net in case the browser never answers at all (seen in some in-app browsers).
    const hardStop = setTimeout(
      () => finish(() => (best ? resolve(best) : reject({ reason: "timeout" }))),
      90000
    );

    watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const reading = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy };
        if (!best || reading.accuracy < best.accuracy) best = reading;
        if (best.accuracy <= GOOD_ENOUGH_METERS) return finish(() => resolve(best));
        if (!refineTimer) refineTimer = setTimeout(() => finish(() => resolve(best)), REFINE_MS);
      },
      (err) => {
        if (best) return finish(() => resolve(best)); // keep the reading we already have
        let reason = "unavailable";
        if (err.code === err.PERMISSION_DENIED) {
          // A refusal in well under a second means no pop-up was shown: a setting blocked it.
          reason = Date.now() - startedAt < 700 ? "blocked" : "denied";
        } else if (err.code === err.TIMEOUT) {
          reason = "timeout";
        }
        finish(() => reject({ reason }));
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: NO_FIX_TIMEOUT_MS }
    );
  });
}

/** The error box, plus numbered fix-it steps for location problems. */
function ErrorBox({ result }) {
  const help = result.reason ? locationHelp(result.reason) : null;
  return (
    <div className="toast alert error stack" style={{ alignItems: "stretch", gap: 8 }} role="alert">
      <strong>{help?.title ?? result.error}</strong>
      {help && (
        <ol style={{ margin: 0, paddingLeft: 22, fontWeight: 400, fontSize: 16, lineHeight: 1.45 }}>
          {help.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      )}
    </div>
  );
}

/**
 * The sign-in form. On the approved lab kiosk it just sends the code. On anyone else's
 * device (`needsLocation`), it first asks for the device's location; the server checks
 * that it's at the lab.
 */
export default function Kiosk({ needsLocation = false }) {
  const [state, formAction, pending] = useActionState(kioskSignInAction, null);
  const [code, setCode] = useState("");
  const [visibleResult, setVisibleResult] = useState(null);
  const [locating, setLocating] = useState(false);
  const [inApp, setInApp] = useState(false);
  const [focused, setFocused] = useState(false);
  const inputRef = useRef(null);
  const router = useRouter();

  useEffect(() => {
    // On slow phone data, students can type their code before this script loads. Pick up
    // whatever is already in the box, or the Sign in button would stay grey.
    const typed = inputRef.current?.value?.replace(/\D/g, "").slice(0, 4);
    if (typed) setCode(typed);
    // autoFocus can land before this script runs, so the focus event is missed.
    if (document.activeElement === inputRef.current) setFocused(true);
    if (needsLocation) setInApp(detectBrowser().inApp);
  }, [needsLocation]);

  // Show each result, then clear the screen for the next student. On the shared kiosk
  // everything clears after a few seconds; on a student's own phone, errors stay up
  // so there's time to follow the steps.
  useEffect(() => {
    if (!state) return;
    setVisibleResult(state);
    setCode("");
    inputRef.current?.focus();
    if (needsLocation && state.error) return;
    const t = setTimeout(() => setVisibleResult(null), MESSAGE_SECONDS * 1000);
    return () => clearTimeout(t);
  }, [state, needsLocation]);

  useEffect(() => {
    const t = setInterval(() => router.refresh(), REFRESH_SECONDS * 1000);
    return () => clearInterval(t);
  }, [router]);

  const press = (key) => {
    setVisibleResult(null);
    if (key === "clear") setCode("");
    else if (key === "back") setCode((c) => c.slice(0, -1));
    else setCode((c) => (c.length < 4 ? c + key : c));
    inputRef.current?.focus();
  };

  async function handleSubmit(e) {
    if (!needsLocation) return; // the kiosk submits normally
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    formData.set("browser", detectBrowser().label);
    setVisibleResult(null);
    setLocating(true);
    try {
      const { lat, lng, accuracy } = await getLocation();
      formData.set("lat", lat);
      formData.set("lng", lng);
      formData.set("accuracy", accuracy);
      startTransition(() => formAction(formData));
    } catch (failure) {
      setVisibleResult({ error: "Location didn't work.", reason: failure?.reason ?? "unavailable" });
    } finally {
      setLocating(false);
    }
  }

  const busy = pending || locating;
  // The box the next digit goes into, highlighted while the code field has focus.
  const activeCell = focused && code.length < 4 ? code.length : -1;

  return (
    <form action={formAction} onSubmit={handleSubmit} className="stack" style={{ gap: 24, flex: 1 }}>
      {inApp && <ErrorBox result={{ error: "Open this page in your browser", reason: "blocked" }} />}

      <div className="stack" style={{ gap: 10 }}>
        <label htmlFor="code" className="kiosk-prompt">Type the last 4 digits of your phone number</label>
        <span id="code-help" className="muted" style={{ fontSize: 16, maxWidth: 620 }}>
          {needsLocation
            ? "You can sign in from your phone while you're at the lab. We'll ask for your location to check. Tap the lab's tag when you leave to sign out."
            : "Sign in here, or tap your phone on the lab's tag. Tap it again when you leave to sign out."}
        </span>
      </div>

      <div className="kiosk-input-row">
        <div className="code-cells">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} aria-hidden="true" className={i === activeCell ? "active" : code[i] ? "filled" : undefined}>
              {code[i] ?? ""}
            </span>
          ))}
          <input
            ref={inputRef}
            id="code"
            name="code"
            inputMode="numeric"
            autoComplete="off"
            autoFocus
            maxLength={4}
            pattern="\d{4}"
            aria-describedby="code-help"
            value={code}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onChange={(e) => {
              setVisibleResult(null);
              setCode(e.target.value.replace(/\D/g, "").slice(0, 4));
            }}
          />
        </div>
        <button className="kiosk-submit" type="submit" disabled={busy || code.length !== 4}>
          {locating ? "Checking location…" : pending ? "Signing in…" : "Sign in"}
        </button>
      </div>

      <div aria-live="polite" style={{ minHeight: 56 }}>
        {visibleResult?.message && (
          <div className="toast alert success">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
            {visibleResult.message}
          </div>
        )}
        {visibleResult?.error && <ErrorBox result={visibleResult} />}
      </div>

      <div className="keypad">
        {KEYS.map((key) => (
          <button
            key={key}
            type="button"
            className={key === "clear" || key === "back" ? "plain" : undefined}
            onClick={() => press(key)}
            aria-label={key === "back" ? "Delete last digit" : undefined}
          >
            {key === "clear" ? "Clear" : key === "back" ? BACKSPACE_ICON : key}
          </button>
        ))}
      </div>
    </form>
  );
}

const BACKSPACE_ICON = (
  <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M9 5h11a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H9l-6-7z" />
    <path d="M12 9.5l5 5M17 9.5l-5 5" />
  </svg>
);

/** A clock that ticks every 15 seconds in the team's time zone: "6:42" and a smaller "PM". */
export function KioskClock({ timeZone, initial }) {
  const [now, setNow] = useState(initial);
  useEffect(() => {
    const fmt = new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit" });
    const tick = () => setNow(fmt.format(new Date()));
    tick();
    const t = setInterval(tick, 15000);
    return () => clearInterval(t);
  }, [timeZone]);
  const [time, ampm] = now.split(/\s+/);
  return (
    <div className="kiosk-clock">
      <span className="time">{time}</span>
      {ampm && <span className="ampm">{ampm}</span>}
    </div>
  );
}
