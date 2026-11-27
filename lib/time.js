// Time zone helpers. The database stores UTC milliseconds; people see team-local time.
// These use the built-in Intl API, so no date library is needed.

import { config } from "./config";

const TZ = config.timeZone;

function partsInZone(ms) {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    hourCycle: "h23",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
    weekday: "short",
  });
  const p = Object.fromEntries(fmt.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return {
    year: +p.year, month: +p.month, day: +p.day,
    hour: +p.hour, minute: +p.minute, second: +p.second,
    weekday: p.weekday, // "Mon", "Tue", ...
  };
}

/** How far the team's clock is ahead of UTC at instant `ms` (negative in the Americas). */
function zoneOffsetMs(ms) {
  const p = partsInZone(ms);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(ms / 1000) * 1000;
}

/** Team-local wall-clock time -> UTC ms. Handles daylight saving changes. */
export function zonedToUtc(year, month, day, hour = 0, minute = 0) {
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  let result = guess - zoneOffsetMs(guess);
  const corrected = guess - zoneOffsetMs(result);
  if (corrected !== result) result = corrected;
  return result;
}

export function startOfDay(ms = Date.now()) {
  const p = partsInZone(ms);
  return zonedToUtc(p.year, p.month, p.day);
}

/** Weeks start on Monday. */
export function startOfWeek(ms = Date.now()) {
  const p = partsInZone(ms);
  const daysSinceMonday = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(p.weekday);
  const monday = new Date(Date.UTC(p.year, p.month - 1, p.day - daysSinceMonday));
  return zonedToUtc(monday.getUTCFullYear(), monday.getUTCMonth() + 1, monday.getUTCDate());
}

export function startOfMonth(ms = Date.now()) {
  const p = partsInZone(ms);
  return zonedToUtc(p.year, p.month, 1);
}

/** Start of the season from SEASON_START, or 0 (all time) if unset. */
export function startOfSeason() {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(config.seasonStart || "");
  return m ? zonedToUtc(+m[1], +m[2], +m[3]) : 0;
}

export function formatTime(ms) {
  if (ms == null) return "—";
  return new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" }).format(ms);
}

export function formatDate(ms) {
  if (ms == null) return "—";
  return new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short", month: "short", day: "numeric" }).format(ms);
}

export function formatLongDate(ms = Date.now()) {
  return new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "long", month: "short", day: "numeric" }).format(ms);
}

export function formatDateTime(ms) {
  if (ms == null) return "—";
  return `${formatDate(ms)}, ${formatTime(ms)}`;
}

/** 3.25 -> "3h 15m" */
export function formatDuration(hours) {
  const totalMinutes = Math.max(0, Math.round(hours * 60));
  return `${Math.floor(totalMinutes / 60)}h ${String(totalMinutes % 60).padStart(2, "0")}m`;
}

/** UTC ms -> "YYYY-MM-DDTHH:mm" in team time, for <input type="datetime-local">. */
export function toLocalInput(ms) {
  if (ms == null) return "";
  const p = partsInZone(ms);
  const pad = (n) => String(n).padStart(2, "0");
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

/** "YYYY-MM-DDTHH:mm" in team time -> UTC ms, or null if blank/invalid. */
export function fromLocalInput(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(value ?? ""));
  if (!m) return null;
  return zonedToUtc(+m[1], +m[2], +m[3], +m[4], +m[5]);
}
