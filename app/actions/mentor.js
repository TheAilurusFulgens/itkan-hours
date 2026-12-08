"use server";

// Everything a logged-in mentor can change. Every action starts with requireMentor(),
// because server actions can be called directly, not just from our own buttons.
//
// Actions used with <ActionForm> take (previousState, formData) and return { error } or { message }.
// Actions used with a plain <form action={...}> take (formData) and return nothing.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { endAllSessionsFor, hashPassword, MIN_PASSWORD_LENGTH, mentorName, requireMentor } from "@/lib/auth";
import { execute, isUniqueViolation, query, queryOne } from "@/lib/db";
import { disableKioskOnThisDevice, enableKioskOnThisDevice } from "@/lib/kiosk";
import { signOutEveryone, signOutSession } from "@/lib/labSessions";
import { lastFour, normalizePhone } from "@/lib/phone";
import { fromLocalInput } from "@/lib/time";

const text = (formData, key) => String(formData.get(key) ?? "").trim();
// Row ids from forms. Anything that isn't a positive whole number becomes 0, which matches no row.
const id = (formData, key = "id") => {
  const value = String(formData.get(key) ?? "");
  return /^\d{1,9}$/.test(value) ? Number(value) : 0;
};

function refreshAll() {
  revalidatePath("/", "layout");
}

// ── Signing out ─────────────────────────────────────────────

export async function signOutAction(formData) {
  const mentor = await requireMentor();
  await signOutSession(id(formData), { by: mentorName(mentor), method: "web" });
  refreshAll();
}

export async function signOutAllAction() {
  const mentor = await requireMentor();
  await signOutEveryone({ by: mentorName(mentor), method: "web" });
  refreshAll();
}

/** Sign out without adding the session's hours (e.g. a student who forgot to sign out). */
export async function signOutUncountedAction(formData) {
  const mentor = await requireMentor();
  await signOutSession(id(formData), { by: mentorName(mentor), method: "web", countHours: false });
  refreshAll();
}

export async function signOutAllUncountedAction() {
  const mentor = await requireMentor();
  await signOutEveryone({ by: mentorName(mentor), method: "web", countHours: false });
  refreshAll();
}

// ── Students' phones (NFC tags) ─────────────────────────────

/** Unlinks a student's phone, e.g. it was lost or someone linked the wrong phone. */
export async function unlinkPhoneAction(formData) {
  await requireMentor();
  const hash = String(formData.get("device") ?? "");
  if (/^[0-9a-f]{64}$/.test(hash)) await execute(`DELETE FROM student_devices WHERE token_hash = ?`, [hash]);
  refreshAll();
}

// ── Students ────────────────────────────────────────────────

/** Reads and checks the student form. Returns { values } or { error }. */
function readStudentForm(formData) {
  const first_name = text(formData, "first_name");
  const last_name = text(formData, "last_name");
  const phone = normalizePhone(formData.get("phone"));
  const codeInput = text(formData, "code");
  if (!first_name || !last_name) return { error: "First and last name are required." };
  if (!phone) return { error: "Enter a 10-digit US phone number." };
  const code = codeInput || lastFour(phone);
  if (!/^\d{4}$/.test(code)) return { error: "The sign-in code must be exactly 4 digits." };
  return { values: { first_name, last_name, phone, code } };
}

async function codeTakenMessage(code, exceptId = 0) {
  const other = await queryOne(`SELECT first_name, last_name FROM students WHERE code = ? AND active = 1 AND id != ?`, [
    code, exceptId,
  ]);
  return other
    ? `Code ${code} is already used by ${other.first_name} ${other.last_name}. Type a different 4-digit code in "Sign-in code" for this student.`
    : null;
}

export async function addStudentAction(_prev, formData) {
  await requireMentor();
  const { values, error } = readStudentForm(formData);
  if (error) return { error };
  const taken = await codeTakenMessage(values.code);
  if (taken) return { error: taken };
  try {
    await execute(
      `INSERT INTO students (first_name, last_name, phone, code, created_at) VALUES (?, ?, ?, ?, ?)`,
      [values.first_name, values.last_name, values.phone, values.code, Date.now()]
    );
  } catch (err) {
    if (isUniqueViolation(err)) return { error: await codeTakenMessage(values.code) };
    throw err;
  }
  refreshAll();
  return { message: `Added ${values.first_name} ${values.last_name}. Their sign-in code is ${values.code}.` };
}

export async function updateStudentAction(_prev, formData) {
  await requireMentor();
  const studentId = id(formData);
  const { values, error } = readStudentForm(formData);
  if (error) return { error };
  const taken = await codeTakenMessage(values.code, studentId);
  if (taken) return { error: taken };
  try {
    await execute(`UPDATE students SET first_name = ?, last_name = ?, phone = ?, code = ? WHERE id = ?`, [
      values.first_name, values.last_name, values.phone, values.code, studentId,
    ]);
  } catch (err) {
    if (isUniqueViolation(err)) return { error: await codeTakenMessage(values.code, studentId) };
    throw err;
  }
  refreshAll();
  return { message: "Saved." };
}

/** Removing a student keeps their history but hides them and frees their code. */
export async function setStudentActiveAction(_prev, formData) {
  await requireMentor();
  const studentId = id(formData);
  const active = formData.get("active") === "1";
  const student = await queryOne(`SELECT * FROM students WHERE id = ?`, [studentId]);
  if (!student) return { error: "Student not found." };
  if (active) {
    const taken = await codeTakenMessage(student.code, studentId);
    if (taken) return { error: `${taken} Change this student's code first.` };
  } else {
    await execute(`UPDATE lab_sessions SET time_out = GREATEST(?, time_in), signed_out_by = 'Removed from roster', signout_method = 'manual'
                    WHERE student_id = ? AND time_out IS NULL`, [Date.now(), studentId]);
  }
  await execute(`UPDATE students SET active = ? WHERE id = ?`, [active ? 1 : 0, studentId]);
  refreshAll();
  return { message: active ? "Student restored." : "Student removed from the roster. Their hours are kept." };
}

// ── Mentors ─────────────────────────────────────────────────

export async function addMentorAction(_prev, formData) {
  await requireMentor();
  const first_name = text(formData, "first_name");
  const last_name = text(formData, "last_name");
  const phone = normalizePhone(formData.get("phone"));
  const password = String(formData.get("password") ?? "");
  if (!first_name || !last_name) return { error: "First and last name are required." };
  if (!phone) return { error: "Enter a 10-digit US phone number." };
  if (password.length < MIN_PASSWORD_LENGTH) return { error: `The password needs at least ${MIN_PASSWORD_LENGTH} characters.` };

  const existing = await queryOne(`SELECT * FROM mentors WHERE phone = ?`, [phone]);
  if (existing?.active) return { error: `${existing.first_name} ${existing.last_name} already uses that phone number.` };
  const hash = await hashPassword(password);
  if (existing) {
    await execute(
      `UPDATE mentors SET first_name = ?, last_name = ?, password_hash = ?, active = 1, failed_logins = 0, locked_until = NULL WHERE id = ?`,
      [first_name, last_name, hash, existing.id]
    );
  } else {
    await execute(
      `INSERT INTO mentors (first_name, last_name, phone, password_hash, created_at) VALUES (?, ?, ?, ?, ?)`,
      [first_name, last_name, phone, hash, Date.now()]
    );
  }
  refreshAll();
  return { message: `Added ${first_name} ${last_name}. They can log in and text sign-outs from that number now.` };
}

export async function removeMentorAction(_prev, formData) {
  const me = await requireMentor();
  const mentorId = id(formData);
  const [{ n }] = await query(`SELECT COUNT(*) AS n FROM mentors WHERE active = 1`);
  if (Number(n) <= 1) return { error: "You can't remove the last mentor." };
  await execute(`UPDATE mentors SET active = 0 WHERE id = ?`, [mentorId]);
  await endAllSessionsFor(mentorId);
  if (mentorId === me.id) redirect("/login");
  refreshAll();
  return { message: "Mentor removed. They can no longer log in or text sign-outs." };
}

export async function resetMentorPasswordAction(_prev, formData) {
  await requireMentor();
  const mentorId = id(formData);
  const password = String(formData.get("password") ?? "");
  if (password.length < MIN_PASSWORD_LENGTH) return { error: `Use at least ${MIN_PASSWORD_LENGTH} characters.` };
  await execute(`UPDATE mentors SET password_hash = ?, failed_logins = 0, locked_until = NULL WHERE id = ?`, [
    await hashPassword(password), mentorId,
  ]);
  await endAllSessionsFor(mentorId);
  return { message: "Password changed. Give them the new password in person." };
}

// ── Lab sessions ────────────────────────────────────────────

function readTimes(formData) {
  const timeIn = fromLocalInput(formData.get("time_in"));
  const outRaw = text(formData, "time_out");
  const timeOut = outRaw ? fromLocalInput(outRaw) : null;
  if (timeIn == null) return { error: "Enter a sign-in time." };
  if (outRaw && timeOut == null) return { error: "The sign-out time isn't valid." };
  if (timeOut != null && timeOut < timeIn) return { error: "Sign-out can't be before sign-in." };
  if (timeIn > Date.now() || (timeOut != null && timeOut > Date.now())) return { error: "Times can't be in the future." };
  return { timeIn, timeOut };
}

export async function addSessionAction(_prev, formData) {
  const mentor = await requireMentor();
  const studentId = id(formData, "student_id");
  if (!(await queryOne(`SELECT id FROM students WHERE id = ?`, [studentId]))) return { error: "Pick a student." };
  const { timeIn, timeOut, error } = readTimes(formData);
  if (error) return { error };
  try {
    await execute(
      `INSERT INTO lab_sessions (student_id, time_in, time_out, signed_out_by, signout_method, reviewed, notes)
       VALUES (?, ?, ?, ?, ?, 1, ?)`,
      [studentId, timeIn, timeOut, timeOut ? mentorName(mentor) : null, timeOut ? "manual" : null, text(formData, "notes") || null]
    );
  } catch (err) {
    if (isUniqueViolation(err)) return { error: "That student is already signed in. Add a sign-out time." };
    throw err;
  }
  refreshAll();
  redirect(`/students/${studentId}`);
}

export async function updateSessionAction(_prev, formData) {
  const mentor = await requireMentor();
  const sessionId = id(formData);
  const session = await queryOne(`SELECT * FROM lab_sessions WHERE id = ?`, [sessionId]);
  if (!session) return { error: "Visit not found." };
  const { timeIn, timeOut, error } = readTimes(formData);
  if (error) return { error };
  const changedOut = timeOut !== session.time_out;
  try {
    await execute(
      `UPDATE lab_sessions
          SET time_in = ?, time_out = ?, notes = ?, excluded = ?, reviewed = 1,
              signed_out_by = ?, signout_method = ?
        WHERE id = ?`,
      [
        timeIn, timeOut, text(formData, "notes") || null, formData.get("excluded") === "on" ? 1 : 0,
        timeOut == null ? null : changedOut ? mentorName(mentor) : session.signed_out_by,
        timeOut == null ? null : changedOut ? "manual" : session.signout_method,
        sessionId,
      ]
    );
  } catch (err) {
    if (isUniqueViolation(err)) return { error: "That student is already signed in on another visit." };
    throw err;
  }
  refreshAll();
  return { message: "Visit saved." };
}

export async function deleteSessionAction(formData) {
  await requireMentor();
  const session = await queryOne(`SELECT student_id FROM lab_sessions WHERE id = ?`, [id(formData)]);
  if (!session) redirect("/mentor");
  await execute(`DELETE FROM lab_sessions WHERE id = ?`, [id(formData)]);
  refreshAll();
  redirect(`/students/${session.student_id}`);
}

export async function markReviewedAction(formData) {
  await requireMentor();
  await execute(`UPDATE lab_sessions SET reviewed = 1 WHERE id = ?`, [id(formData)]);
  refreshAll();
}

// ── Kiosk device ────────────────────────────────────────────

export async function enableKioskAction(_prev, formData) {
  const mentor = await requireMentor();
  const name = text(formData, "name") || "Lab kiosk";
  await enableKioskOnThisDevice(name, mentorName(mentor));
  refreshAll();
  return { message: `This browser is now "${name}". Students can sign in on it.` };
}

export async function disableKioskAction() {
  await requireMentor();
  await disableKioskOnThisDevice();
  refreshAll();
}
