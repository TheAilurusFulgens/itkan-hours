// Signing students in and out. Shared by the kiosk, the mentor dashboard,
// the SMS webhook and the nightly auto sign-out job.

import { chooseAutoSignoutTime } from "./autoSignout";
import { config } from "./config";
import { execute, isUniqueViolation, query, queryOne } from "./db";

export const HOUR_MS = 3600000;

export async function findActiveStudentByCode(code) {
  const clean = String(code ?? "").replace(/\D/g, "");
  if (clean.length !== 4) return null;
  return queryOne(`SELECT * FROM students WHERE code = ? AND active = 1`, [clean]);
}

export async function getOpenSession(studentId) {
  return queryOne(`SELECT * FROM lab_sessions WHERE student_id = ? AND time_out IS NULL`, [studentId]);
}

/** Kiosk sign-in. Returns { ok, student?, error? }. */
export async function signInByCode(code) {
  const student = await findActiveStudentByCode(code);
  if (!student) return { ok: false, wrongCode: true, error: "We couldn't find that code. Check the last 4 digits of your phone number." };
  try {
    await execute(`INSERT INTO lab_sessions (student_id, time_in) VALUES (?, ?)`, [student.id, Date.now()]);
  } catch (err) {
    if (isUniqueViolation(err)) return { ok: false, error: `${student.first_name}, you're already signed in.` };
    throw err;
  }
  return { ok: true, student };
}

/**
 * Closes one open session. Returns the closed session (with `hours`), or null if it was
 * already closed. The `time_out IS NULL` check makes double-clicks and simultaneous
 * text + web sign-outs harmless.
 *
 * `countHours: false` closes the session but leaves its hours out of every total (the
 * "Don't count these hours" box on the session's edit page, which can turn it back on).
 */
export async function signOutSession(sessionId, { by, method, at = Date.now(), countHours = true }) {
  const { rowsAffected } = await execute(
    `UPDATE lab_sessions
        SET time_out = GREATEST(?, time_in), signed_out_by = ?, signout_method = ?,
            excluded = ?, notes = COALESCE(notes, ?)
      WHERE id = ? AND time_out IS NULL`,
    [
      Math.round(at), // whole milliseconds: the column is BIGINT
      by,
      method,
      countHours ? 0 : 1,
      countHours ? null : `Signed out without counting hours by ${by}.`,
      sessionId,
    ]
  );
  if (rowsAffected === 0) return null;
  const s = await queryOne(`SELECT * FROM lab_sessions WHERE id = ?`, [sessionId]);
  return { ...s, hours: (s.time_out - s.time_in) / HOUR_MS };
}

/** Signs out every open session. Returns the list of students signed out. */
export async function signOutEveryone({ by, method, countHours = true }) {
  const open = await openSessions();
  const done = [];
  for (const s of open) {
    const closed = await signOutSession(s.id, { by, method, countHours });
    if (closed) done.push({ ...s, hours: closed.hours });
  }
  return done;
}

/** Everyone currently in the lab, earliest first. */
export async function openSessions() {
  return query(
    `SELECT ls.id, ls.student_id, ls.time_in, s.first_name, s.last_name, s.code
       FROM lab_sessions ls JOIN students s ON s.id = ls.student_id
      WHERE ls.time_out IS NULL
      ORDER BY ls.time_in`
  );
}

/** Nightly job: closes forgotten sessions using the team's auto sign-out rule. */
export async function autoSignOutForgotten(now = Date.now()) {
  const open = await openSessions();
  const results = [];
  for (const s of open) {
    let at = chooseAutoSignoutTime({ timeIn: s.time_in, now, penaltyHours: config.autoSignoutPenaltyHours });
    if (!Number.isFinite(at)) at = now;
    at = Math.round(Math.min(Math.max(at, s.time_in), now)); // never before sign-in, never in the future
    const closed = await signOutSession(s.id, { by: "Automatic", method: "auto", at });
    if (closed) results.push({ student: `${s.first_name} ${s.last_name}`, hours: closed.hours });
  }
  return results;
}

/** Sessions a mentor should look at: auto sign-outs and suspiciously long ones. */
export async function sessionsNeedingReview() {
  return query(
    `SELECT ls.*, s.first_name, s.last_name
       FROM lab_sessions ls JOIN students s ON s.id = ls.student_id
      WHERE ls.reviewed = 0 AND ls.excluded = 0 AND ls.time_out IS NOT NULL
        AND (ls.signout_method = 'auto' OR (ls.time_out - ls.time_in) > ?)
      ORDER BY ls.time_in DESC
      LIMIT 50`,
    [config.suspectSessionHours * HOUR_MS]
  );
}
