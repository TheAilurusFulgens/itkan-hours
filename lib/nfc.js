// Signing in and out by tapping a phone on the NFC tags at the lab.
//
// 1. The tag opens /tap/in?picc_data=…&cmac=…. That link is different on
//    every tap. We check its signature (sdm.js) and that its tap number is higher than
//    any we've seen from that tag, then record the tap. From then on that exact link is
//    dead: opening it again, or on another phone, is refused.
// 2. The tap gets a random token, kept in a cookie on the phone that tapped (never in a
//    link, so there's nothing to send to a friend). It expires after 10 minutes.
// 3. If this phone is already linked to a student, we sign them in/out right away.
//    Otherwise the student types their 4-digit code once, and the phone is linked.
//
// The lab has one tag, /tap/in. If you're signed out, a tap signs you in. If you're
// signed in, it shows how long you've been here and a Sign out button that asks you to
// confirm you've cleaned your area (status 'confirm'). /tap/out works the same way for
// someone who's signed in, in case a second tag is ever added.

import { config } from "./config";
import { execute, isUniqueViolation, query, queryOne } from "./db";
import { getOpenSession, signOutSession } from "./labSessions";
import { parseKey, verifyTapQuery } from "./sdm";
import { formatDuration, formatTime } from "./time";
import { hashToken, newToken } from "./tokens";

export const TAP_COOKIE = "itkan_tap";
export const DEVICE_COOKIE = "itkan_student";
export const MAX_CODE_ATTEMPTS = 5;
// How long the Sign out button keeps working after a tap (the code step gets the full
// NFC_TAP_MINUTES). Short, so it has to be pressed at the lab, not later from home.
export const SIGN_OUT_MINUTES = 5;

const tapMs = () => config.nfc.tapMinutes * 60000;

export function cookieOptions(maxAgeSeconds) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: maxAgeSeconds,
  };
}
export const TAP_COOKIE_OPTIONS = () => cookieOptions(config.nfc.tapMinutes * 60);
export const DEVICE_COOKIE_OPTIONS = () => cookieOptions(400 * 86400); // browsers cap cookies at 400 days

/** "ios-safari", "android-chrome", … from the User-Agent header, for the tap log. */
export function browserLabel(ua = "") {
  const os = /iPhone|iPad|iPod/.test(ua) ? "ios" : /Android/.test(ua) ? "android" : "other";
  let browser = "safari";
  if (/CriOS|Chrome\//.test(ua)) browser = "chrome";
  if (/FxiOS|Firefox\//.test(ua)) browser = "firefox";
  if (/EdgiOS|EdgA|Edg\//.test(ua)) browser = "edge";
  if (/Instagram|FBAN|FBAV|Snapchat|TikTok/.test(ua)) browser = "inapp";
  return `${os}-${browser}`;
}

export const REFUSED = {
  missing: "This link is missing the tag's code. Tap the tag with your phone instead of typing the link.",
  malformed: "This link doesn't look like it came from one of the lab's tags.",
  undecryptable: "This tag isn't one of ours, or it isn't set up right. Ask a mentor.",
  "bad-signature": "This tag isn't one of ours, or it isn't set up right. Ask a mentor.",
  reused: "This link was already used. Tap the tag again.",
  "no-keys": "Tag sign-in isn't set up on the server yet. Ask a mentor.",
};

/**
 * Handles a fresh tap. Returns { token } (the tap's cookie value) or { reason } (a key of REFUSED).
 * `query` is the link's raw query string; `deviceToken` is the phone's student cookie, if any.
 */
export async function startTap({ action, query, browser, deviceToken }) {
  const now = Date.now();
  const keys = { meta: parseKey(config.nfc.metaKey), file: parseKey(config.nfc.fileKey) };
  const refuse = async (reason, extra = {}) => {
    await execute(
      `INSERT INTO nfc_taps (tag_uid, counter, action, status, result, browser, created_at) VALUES (?, ?, ?, 'refused', ?, ?, ?)`,
      [extra.uid ?? null, extra.counter ?? null, action, reason, browser, now]
    );
    console.info(`[tag tap] refused: ${reason}`, extra.uid ? `tag=${extra.uid}` : "", `browser=${browser}`);
    return { reason };
  };

  if (!keys.meta || !keys.file) return refuse("no-keys");
  const check = verifyTapQuery(query, keys);
  if (!check.ok) return refuse(check.reason, check);

  // Claim this tap number. One statement, so two phones opening the same link at the
  // same moment can't both win: only a counter higher than the stored one updates the row.
  const claimed = await queryOne(
    `INSERT INTO nfc_tags (uid, role, last_counter, first_seen, last_seen) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (uid) DO UPDATE SET last_counter = EXCLUDED.last_counter, last_seen = EXCLUDED.last_seen, role = EXCLUDED.role
      WHERE nfc_tags.last_counter < EXCLUDED.last_counter
     RETURNING uid`,
    [check.uid, action, check.counter, now, now]
  );
  if (!claimed) return refuse("reused", check);

  const token = newToken();
  const tap = await queryOne(
    `INSERT INTO nfc_taps (token_hash, tag_uid, counter, action, status, browser, created_at, expires_at)
     VALUES (?, ?, ?, ?, 'pending', ?, ?, ?) RETURNING *`,
    [hashToken(token), check.uid, check.counter, action, browser, now, now + tapMs()]
  );

  // A phone that's already linked to a student is done in one step.
  const student = deviceToken ? await studentForDevice(deviceToken) : null;
  if (student) await finishTap(tap, student, hashToken(deviceToken));
  return { token };
}

/** The tap behind a tap cookie (with the student's name), marked expired if its 10 minutes are up. */
export async function getTap(token) {
  if (!token) return null;
  const tap = await queryOne(
    `SELECT t.*, s.first_name, s.last_name FROM nfc_taps t LEFT JOIN students s ON s.id = t.student_id WHERE t.token_hash = ?`,
    [hashToken(token)]
  );
  if ((tap?.status === "pending" || tap?.status === "confirm") && tap.expires_at <= Date.now()) {
    await execute(`UPDATE nfc_taps SET status = 'expired' WHERE id = ? AND status IN ('pending', 'confirm')`, [tap.id]);
    tap.status = "expired";
  }
  return tap;
}

/** What a tap does once we know who's tapping: sign in, or offer to sign out. */
export async function finishTap(tap, student, deviceHash) {
  const now = Date.now();
  const open = await getOpenSession(student.id);
  if (open) {
    // Signed in already: don't sign out on the spot. The /tap page shows their time and a
    // Sign out button (with the "I have cleaned my area" box) for SIGN_OUT_MINUTES.
    const { rowsAffected } = await execute(
      `UPDATE nfc_taps SET status = 'confirm', student_id = ?, device_hash = ?, expires_at = ? WHERE id = ? AND status = 'pending'`,
      [student.id, deviceHash ?? null, now + SIGN_OUT_MINUTES * 60000, tap.id]
    );
    if (rowsAffected) await touchDevice(deviceHash, now);
    return { confirm: true };
  }

  const result =
    tap.action === "out"
      ? { ok: false, message: `${student.first_name}, you weren't signed in, so there's nothing to sign out.` }
      : await tagSignIn(student);
  // Only a still-pending tap can be finished, so a double submit can't run twice.
  const { rowsAffected } = await execute(
    `UPDATE nfc_taps SET status = 'done', action = 'in', result = ?, ok = ?, student_id = ?, device_hash = ?, completed_at = ?
      WHERE id = ? AND status = 'pending'`,
    [result.message, result.ok ? 1 : 0, student.id, deviceHash ?? null, now, tap.id]
  );
  if (rowsAffected) await touchDevice(deviceHash, now);
  return result;
}

/** The Sign out button on the /tap page, after the student checked "I have cleaned my area". */
export async function confirmTapSignOut(tap) {
  // Claim the tap first, so pressing the button twice can't sign out twice.
  const { rowsAffected } = await execute(
    `UPDATE nfc_taps SET status = 'done', action = 'out', completed_at = ? WHERE id = ? AND status = 'confirm'`,
    [Date.now(), tap.id]
  );
  if (!rowsAffected) return null;
  const result = await tagSignOut({ id: tap.student_id, first_name: tap.first_name, last_name: tap.last_name });
  await execute(`UPDATE nfc_taps SET result = ?, ok = ? WHERE id = ?`, [result.message, result.ok ? 1 : 0, tap.id]);
  return result;
}

async function touchDevice(deviceHash, now) {
  if (deviceHash) await execute(`UPDATE student_devices SET last_used_at = ? WHERE token_hash = ?`, [now, deviceHash]);
}

async function tagSignIn(student) {
  const now = Date.now();
  try {
    await execute(`INSERT INTO lab_sessions (student_id, time_in) VALUES (?, ?)`, [student.id, now]);
  } catch (err) {
    if (!isUniqueViolation(err)) throw err;
    const open = await getOpenSession(student.id);
    return { ok: true, message: `${student.first_name}, you're already signed in (since ${formatTime(open?.time_in ?? now)}).` };
  }
  return { ok: true, message: `Welcome, ${student.first_name}! Signed in at ${formatTime(now)}.` };
}

async function tagSignOut(student) {
  const open = await getOpenSession(student.id);
  if (!open) return { ok: false, message: `${student.first_name}, you weren't signed in, so there's nothing to sign out.` };
  const closed = await signOutSession(open.id, { by: `${student.first_name} ${student.last_name}`, method: "nfc" });
  if (!closed) return { ok: false, message: `${student.first_name}, you're already signed out.` };
  return {
    ok: true,
    message: `Bye, ${student.first_name}! Signed out at ${formatTime(closed.time_out)} after ${formatDuration(closed.hours)}.`,
  };
}

// ── Students' phones ────────────────────────────────────────

export async function studentForDevice(deviceToken) {
  if (!deviceToken) return null;
  return queryOne(
    `SELECT s.* FROM student_devices d JOIN students s ON s.id = d.student_id WHERE d.token_hash = ? AND s.active = 1`,
    [hashToken(deviceToken)]
  );
}

/** Links a phone to a student. Returns the new cookie token. */
export async function linkDevice(studentId, browser) {
  const token = newToken();
  const now = Date.now();
  await execute(
    `INSERT INTO student_devices (token_hash, student_id, browser, created_at, last_used_at) VALUES (?, ?, ?, ?, ?)`,
    [hashToken(token), studentId, browser, now, now]
  );
  return token;
}

export async function unlinkDevice(deviceToken) {
  if (deviceToken) await execute(`DELETE FROM student_devices WHERE token_hash = ?`, [hashToken(deviceToken)]);
}

// ── Mentor dashboard ────────────────────────────────────────

export async function recentTaps(limit = 15) {
  return query(
    `SELECT t.id, t.action, t.status, t.result, t.ok, t.browser, t.created_at, t.tag_uid, s.first_name, s.last_name
       FROM nfc_taps t LEFT JOIN students s ON s.id = t.student_id
      ORDER BY t.created_at DESC LIMIT ?`,
    [limit]
  );
}

export async function linkedDevices() {
  return query(
    `SELECT d.token_hash, d.browser, d.created_at, d.last_used_at, s.first_name, s.last_name
       FROM student_devices d JOIN students s ON s.id = d.student_id
      ORDER BY s.first_name, s.last_name, d.created_at`
  );
}

