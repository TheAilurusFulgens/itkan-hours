"use client";

// Sign-in / sign-out pickers for a lab visit.
//
// Each side is a date plus an hour / minute / AM-PM picker. The sign-out date follows
// the sign-in date until the mentor changes it by hand, because almost every visit
// starts and ends on the same day. The combined values are submitted as hidden
// "time_in" / "time_out" fields in the same "YYYY-MM-DDTHH:mm" form the server
// already parses, so the server actions don't need to know about any of this.

import { useState } from "react";

const HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5);
const pad = (n) => String(n).padStart(2, "0");

/** "YYYY-MM-DDTHH:mm" -> { date, hour (1-12 or ""), minute, pm } */
function split(value, fallbackDate) {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/.exec(value || "");
  if (!m) return { date: fallbackDate, hour: "", minute: 0, pm: true };
  const h24 = +m[2];
  return { date: m[1], hour: h24 % 12 === 0 ? 12 : h24 % 12, minute: +m[3], pm: h24 >= 12 };
}

/** Back to "YYYY-MM-DDTHH:mm", or "" if no hour is picked yet. */
function join({ date, hour, minute, pm }) {
  if (!date || hour === "") return "";
  const h24 = (hour % 12) + (pm ? 12 : 0);
  return `${date}T${pad(h24)}:${pad(minute)}`;
}

function shiftDate(ymd, days) {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function TimePicker({ id, value, onChange, required }) {
  // Keep an odd minute (like 3:07 from a real tap) selectable instead of silently rounding it.
  const minutes = MINUTES.includes(value.minute) ? MINUTES : [...MINUTES, value.minute].sort((a, b) => a - b);
  return (
    <div className="time-picker">
      <select id={id} aria-label="Hour" value={value.hour} required={required}
        onChange={(e) => onChange({ ...value, hour: e.target.value === "" ? "" : +e.target.value })}>
        <option value="">--</option>
        {HOURS.map((h) => <option key={h} value={h}>{h}</option>)}
      </select>
      <span className="time-colon">:</span>
      <select aria-label="Minute" value={value.minute} onChange={(e) => onChange({ ...value, minute: +e.target.value })}>
        {minutes.map((m) => <option key={m} value={m}>{pad(m)}</option>)}
      </select>
      <div className="ampm" role="group" aria-label="AM or PM">
        <button type="button" aria-pressed={!value.pm} onClick={() => onChange({ ...value, pm: false })}>AM</button>
        <button type="button" aria-pressed={value.pm} onClick={() => onChange({ ...value, pm: true })}>PM</button>
      </div>
    </div>
  );
}

function minutesBetween(a, b) {
  if (!a || !b) return null;
  return (new Date(`${b}:00Z`) - new Date(`${a}:00Z`)) / 60000;
}

export default function VisitTimes({ defaultIn = "", defaultOut = "", today }) {
  const [tin, setIn] = useState(() => split(defaultIn, today));
  const [tout, setOut] = useState(() => split(defaultOut, split(defaultIn, today).date));
  // Once the mentor picks a sign-out date themselves, stop copying the sign-in date over it.
  const [outDateSet, setOutDateSet] = useState(() => !!defaultOut && split(defaultOut).date !== split(defaultIn).date);

  const inValue = join(tin);
  const outValue = join(tout);
  const outDate = outDateSet ? tout.date : tin.date;
  const outFull = join({ ...tout, date: outDate });
  const span = minutesBetween(inValue, outFull);

  function changeInDate(date) {
    setIn({ ...tin, date });
    if (!outDateSet) setOut({ ...tout, date });
  }

  return (
    <div className="stack" style={{ gap: 18 }}>
      <input type="hidden" name="time_in" value={inValue} />
      <input type="hidden" name="time_out" value={outValue ? outFull : ""} />

      <fieldset className="visit-side">
        <legend>Signed in</legend>
        <div className="visit-row">
          <div className="field">
            <label htmlFor="in_date" className="sub">Date</label>
            <input id="in_date" type="date" value={tin.date} max={today} required onChange={(e) => changeInDate(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="in_hour" className="sub">Time</label>
            <TimePicker id="in_hour" value={tin} onChange={setIn} required />
          </div>
        </div>
        <div className="quick-dates">
          <button type="button" className="btn small ghost" onClick={() => changeInDate(today)}>Today</button>
          <button type="button" className="btn small ghost" onClick={() => changeInDate(shiftDate(today, -1))}>Yesterday</button>
        </div>
      </fieldset>

      <fieldset className="visit-side">
        <legend>Signed out <span className="hint">(leave the time empty if they're still in the lab)</span></legend>
        <div className="visit-row">
          <div className="field">
            <label htmlFor="out_date" className="sub">
              Date {!outDateSet && <span className="hint">· same day</span>}
            </label>
            <input id="out_date" type="date" value={outDate} min={tin.date} max={today}
              onChange={(e) => { setOutDateSet(e.target.value !== tin.date); setOut({ ...tout, date: e.target.value }); }} />
          </div>
          <div className="field">
            <label htmlFor="out_hour" className="sub">Time</label>
            <TimePicker id="out_hour" value={tout} onChange={setOut} />
          </div>
        </div>
        {outValue && (
          <button type="button" className="btn-link" style={{ alignSelf: "flex-start" }}
            onClick={() => { setOut({ ...tout, hour: "" }); }}>
            Clear sign-out (still in the lab)
          </button>
        )}
      </fieldset>

      {span != null && (
        span < 0
          ? <div className="alert warn">Sign-out is before sign-in. If they stayed past midnight, change the sign-out date.</div>
          : <p className="visit-total">Visit length: <strong>{Math.floor(span / 60)}h {pad(span % 60)}m</strong></p>
      )}
    </div>
  );
}
