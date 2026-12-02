"use client";

import { useRouter } from "next/navigation";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { kioskSignInAction } from "@/app/actions/kiosk";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "clear", "0", "back"];
const MESSAGE_SECONDS = 5;
const REFRESH_SECONDS = 30; // picks up sign-outs mentors make by text

/** Asks the browser where this device is. Resolves to { lat, lng, accuracy } or rejects with a message. */
function getLocation() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject("This browser can't share its location. Use the lab kiosk instead.");
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy }),
      (err) =>
        reject(
          err.code === err.PERMISSION_DENIED
            ? "Location is blocked. Allow location for this site in your browser settings, then try again."
            : "We couldn't find your location. Check that Location Services is on and try again."
        ),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  });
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
  const inputRef = useRef(null);
  const router = useRouter();

  // Show each result for a few seconds, then clear the screen for the next student.
  useEffect(() => {
    if (!state) return;
    setVisibleResult(state);
    setCode("");
    inputRef.current?.focus();
    const t = setTimeout(() => setVisibleResult(null), MESSAGE_SECONDS * 1000);
    return () => clearTimeout(t);
  }, [state]);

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
    setVisibleResult(null);
    setLocating(true);
    try {
      const { lat, lng, accuracy } = await getLocation();
      formData.set("lat", lat);
      formData.set("lng", lng);
      formData.set("accuracy", accuracy);
      startTransition(() => formAction(formData));
    } catch (message) {
      setVisibleResult({ error: String(message) });
    } finally {
      setLocating(false);
    }
  }

  const busy = pending || locating;

  return (
    <form action={formAction} onSubmit={handleSubmit} className="stack" style={{ gap: 20, flex: 1 }}>
      <div className="stack" style={{ gap: 4 }}>
        <label htmlFor="code" style={{ fontFamily: "var(--font-head)", fontSize: 30 }}>
          Enter the last 4 digits of your phone number
        </label>
        <span className="muted" style={{ fontSize: 16 }}>
          {needsLocation
            ? "You can sign in from your phone while you're at the lab. We'll ask for your location to check. A mentor signs you out when you leave."
            : "You sign in here. A mentor signs you out when you leave."}
        </span>
      </div>

      <div className="kiosk-input-row">
        <input
          ref={inputRef}
          id="code"
          name="code"
          className="kiosk-input"
          inputMode="numeric"
          autoComplete="off"
          autoFocus
          maxLength={4}
          pattern="\d{4}"
          placeholder="••••"
          value={code}
          onChange={(e) => {
            setVisibleResult(null);
            setCode(e.target.value.replace(/\D/g, "").slice(0, 4));
          }}
        />
        <button className="kiosk-submit" type="submit" disabled={busy || code.length !== 4}>
          {locating ? "Checking location…" : pending ? "Signing in…" : "Sign in"}
        </button>
      </div>

      <div aria-live="polite" style={{ minHeight: 56 }}>
        {visibleResult?.message && (
          <div className="toast alert success">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
            {visibleResult.message}
          </div>
        )}
        {visibleResult?.error && <div className="toast alert error">{visibleResult.error}</div>}
      </div>

      <div className="keypad">
        {KEYS.map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => press(key)}
            aria-label={key === "clear" ? "Clear" : key === "back" ? "Delete last digit" : key}
            style={key === "clear" ? { fontSize: 22 } : undefined}
          >
            {key === "clear" ? "Clear" : key === "back" ? "⌫" : key}
          </button>
        ))}
      </div>
    </form>
  );
}

/** A clock that ticks every 15 seconds in the team's time zone. */
export function KioskClock({ timeZone, initial }) {
  const [now, setNow] = useState(initial);
  useEffect(() => {
    const fmt = new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit" });
    const tick = () => setNow(fmt.format(new Date()));
    tick();
    const t = setInterval(tick, 15000);
    return () => clearInterval(t);
  }, [timeZone]);
  return <span className="kiosk-clock">{now}</span>;
}
