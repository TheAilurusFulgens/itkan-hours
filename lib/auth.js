// Mentor login: full phone number + password.
//
// Why a password instead of a texted PIN: a PIN costs a text per login and stops working
// whenever SMS is down (for example, while the Telnyx number is waiting on 10DLC approval).
// Passwords are hashed with bcrypt and locked out after repeated failures.

import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { config } from "./config";
import { execute, queryOne } from "./db";
import { normalizePhone } from "./phone";
import { hashToken, newToken } from "./tokens";

const COOKIE = "itkan_mentor";
// Compared against when the phone number isn't found, so a wrong number takes as long as a wrong password.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);

export const MIN_PASSWORD_LENGTH = 8;

export async function hashPassword(password) {
  return bcrypt.hash(password, 10);
}

/** The logged-in mentor, or null. */
export async function getMentor() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  return queryOne(
    `SELECT m.id, m.first_name, m.last_name, m.phone
       FROM mentor_sessions s JOIN mentors m ON m.id = s.mentor_id
      WHERE s.token_hash = ? AND s.expires_at > ? AND m.active = 1`,
    [hashToken(token), Date.now()]
  );
}

/** The logged-in mentor; sends anyone else to the login page. */
export async function requireMentor() {
  const mentor = await getMentor();
  if (!mentor) redirect("/login");
  return mentor;
}

export function mentorName(mentor) {
  return `${mentor.first_name} ${mentor.last_name}`;
}

/** Returns { ok: true } or { ok: false, error }. Sets the login cookie on success. */
export async function logIn(phoneInput, password) {
  const phone = normalizePhone(phoneInput);
  const mentor = phone
    ? await queryOne(`SELECT * FROM mentors WHERE phone = ? AND active = 1`, [phone])
    : null;

  if (mentor?.locked_until && mentor.locked_until > Date.now()) {
    const minutes = Math.ceil((mentor.locked_until - Date.now()) / 60000);
    return { ok: false, error: `Too many attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.` };
  }

  const matches = await bcrypt.compare(String(password ?? ""), mentor?.password_hash ?? DUMMY_HASH);
  if (!mentor || !matches) {
    if (mentor) {
      const failures = mentor.failed_logins + 1;
      const lockedUntil = failures >= config.maxFailedLogins ? Date.now() + config.lockoutMinutes * 60000 : null;
      await execute(`UPDATE mentors SET failed_logins = ?, locked_until = ? WHERE id = ?`, [
        lockedUntil ? 0 : failures, lockedUntil, mentor.id,
      ]);
    }
    return { ok: false, error: "That phone number and password don't match." };
  }

  await execute(`UPDATE mentors SET failed_logins = 0, locked_until = NULL WHERE id = ?`, [mentor.id]);
  const token = newToken();
  const expiresAt = Date.now() + config.sessionDays * 86400000;
  await execute(`INSERT INTO mentor_sessions (token_hash, mentor_id, expires_at) VALUES (?, ?, ?)`, [
    hashToken(token), mentor.id, expiresAt,
  ]);
  await execute(`DELETE FROM mentor_sessions WHERE expires_at < ?`, [Date.now()]);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: new Date(expiresAt),
  });
  return { ok: true };
}

export async function logOut() {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (token) await execute(`DELETE FROM mentor_sessions WHERE token_hash = ?`, [hashToken(token)]);
  store.delete(COOKIE);
}

/** Logs a mentor out everywhere (used when their password changes or they're removed). */
export async function endAllSessionsFor(mentorId) {
  await execute(`DELETE FROM mentor_sessions WHERE mentor_id = ?`, [mentorId]);
}
