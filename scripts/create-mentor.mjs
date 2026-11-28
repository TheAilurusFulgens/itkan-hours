// Creates a mentor account from the terminal. Use it once to make the first mentor;
// after that, mentors add each other from the Mentors page.
//
//   npm run create-mentor
//
// Uses DATABASE_URL from .env.local (your local database). To create a mentor on the
// live Railway database instead, put its public URL in front of the command:
//   DATABASE_URL="postgresql://...proxy.rlwy.net:PORT/railway" npm run create-mentor

import { existsSync } from "node:fs";
import { stdin, stdout } from "node:process";
import readline from "node:readline/promises";
import bcrypt from "bcryptjs";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const { closeDb, execute, queryOne } = await import("../lib/db.js");
const { formatPhone, normalizePhone } = await import("../lib/phone.js");

// When answers are piped in (not typed), read them all up front, one per line.
const piped = stdin.isTTY ? null : (await new Response(stdin).text()).split(/\r?\n/);
const rl = piped
  ? { question: async (q) => (stdout.write(q + "\n"), piped.shift() ?? ""), close() {} }
  : readline.createInterface({ input: stdin, output: stdout });

async function askHidden(question) {
  if (piped) return rl.question(question);
  stdout.write(question);
  const original = rl._writeToOutput;
  rl._writeToOutput = () => {}; // don't echo what's typed
  const answer = await rl.question("");
  rl._writeToOutput = original;
  stdout.write("\n");
  return answer;
}

const first = (await rl.question("First name: ")).trim();
const last = (await rl.question("Last name: ")).trim();
const phone = normalizePhone(await rl.question("Phone number: "));
if (!first || !last || !phone) {
  console.error("Need a first name, last name and a 10-digit US phone number.");
  process.exit(1);
}
const password = await askHidden("Password (at least 8 characters): ");
if (password.length < 8) {
  console.error("Password is too short.");
  process.exit(1);
}
rl.close();

const hash = await bcrypt.hash(password, 10);
const existing = await queryOne(`SELECT id FROM mentors WHERE phone = ?`, [phone]);
if (existing) {
  await execute(
    `UPDATE mentors SET first_name = ?, last_name = ?, password_hash = ?, active = 1, failed_logins = 0, locked_until = NULL WHERE id = ?`,
    [first, last, hash, existing.id]
  );
  console.log(`Updated ${first} ${last}, ${formatPhone(phone)}.`);
} else {
  await execute(`INSERT INTO mentors (first_name, last_name, phone, password_hash, created_at) VALUES (?, ?, ?, ?, ?)`, [
    first, last, phone, hash, Date.now(),
  ]);
  console.log(`Created mentor ${first} ${last}, ${formatPhone(phone)}. Log in at /login.`);
}
await closeDb();
