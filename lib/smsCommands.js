// What mentors can text to the team number:
//   4518             sign out the student whose code is 4518
//   4518 1177 2660   sign out several students
//   ALL              sign out everyone in the lab
//   WHO              list who's in the lab right now
//
// Texts from numbers that aren't an active mentor get no reply (replies cost money,
// and we don't want to confirm the number to strangers).

import { queryOne } from "./db";
import { findActiveStudentByCode, getOpenSession, openSessions, signOutEveryone, signOutSession } from "./labSessions";
import { normalizePhone } from "./phone";

/** Returns the reply text, or null to send nothing. */
export async function handleMentorText(fromPhone, body) {
  const phone = normalizePhone(fromPhone);
  const mentor = phone ? await queryOne(`SELECT * FROM mentors WHERE phone = ? AND active = 1`, [phone]) : null;
  if (!mentor) return null;
  const by = `${mentor.first_name} ${mentor.last_name}`;
  const text = String(body ?? "").trim();
  const command = text.toUpperCase();

  if (command === "ALL" || command === "GTFO") {
    const done = await signOutEveryone({ by, method: "sms" });
    if (done.length === 0) return "Nobody is signed in.";
    return `Signed out ${done.length} student${done.length === 1 ? "" : "s"}: ${done
      .map((s) => `${s.first_name} ${s.last_name[0]}.`)
      .join(", ")}`;
  }

  if (command === "WHO") {
    const open = await openSessions();
    if (open.length === 0) return "Nobody is in the lab.";
    return `In the lab (${open.length}): ${open.map((s) => `${s.first_name} ${s.last_name[0]}. ${s.code}`).join(", ")}`;
  }

  const tokens = text.split(/[\s,]+/).filter(Boolean);
  if (tokens.length === 0) return "Text a student's 4-digit code, several codes, ALL, or WHO.";

  const lines = [];
  for (const token of tokens) {
    const student = await findActiveStudentByCode(token);
    if (!student) {
      lines.push(`${token}: no student with that code.`);
      continue;
    }
    const open = await getOpenSession(student.id);
    const closed = open && (await signOutSession(open.id, { by, method: "sms" }));
    lines.push(
      closed
        ? `${student.first_name} ${student.last_name} signed out after ${closed.hours.toFixed(1)} hours.`
        : `${student.first_name} ${student.last_name} is not signed in.`
    );
  }
  return lines.join("\n");
}
