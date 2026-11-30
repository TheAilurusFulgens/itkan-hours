// What mentors can text to the team number:
//   Ahmad            sign out Ahmad (add a last initial, "Ahmad G", if two share the name)
//   4518             sign out the student whose code is 4518
//   Ahmad, Sara 1177 sign out several students (names and codes can be mixed)
//   ALL              sign out everyone in the lab
//   WHO              list who's in the lab right now
//
// Texts from numbers that aren't an active mentor get no reply (replies cost money,
// and we don't want to confirm the number to strangers).

import { query, queryOne } from "./db";
import { getOpenSession, openSessions, signOutEveryone, signOutSession } from "./labSessions";
import { normalizePhone } from "./phone";
import { resolveStudents } from "./studentLookup";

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

  if (!text) return "Text a student's first name or 4-digit code, several at once, ALL, or WHO.";

  const students = await query(`SELECT * FROM students WHERE active = 1`);
  const lines = [];
  const seen = new Set();
  for (const match of resolveStudents(text, students)) {
    if (match.error) {
      lines.push(match.error);
      continue;
    }
    const { student } = match;
    if (seen.has(student.id)) continue; // "Ahmad 4518" naming the same student twice
    seen.add(student.id);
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
