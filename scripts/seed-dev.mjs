// Fills the LOCAL database with a demo mentor, students and a few weeks of sessions,
// so you can click around without typing everything in. Never run this against production.
//
//   npm run seed-dev
//
// Demo mentor login:  phone (555) 010-0001   password  itkan-demo-123

import { existsSync } from "node:fs";
import bcrypt from "bcryptjs";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const dbHost = new URL(process.env.DATABASE_URL || "postgres://localhost/itkan_hours").hostname;
if (!["localhost", "127.0.0.1", "::1", ""].includes(dbHost)) {
  console.error(`Refusing to seed: DATABASE_URL points at ${dbHost}, not this computer.`);
  process.exit(1);
}
const { closeDb, execute, queryOne } = await import("../lib/db.js");

const DEMO_MENTOR = { first: "Demo", last: "Mentor", phone: "+15550100001", password: "itkan-demo-123" };
const STUDENTS = [
  ["Maryam", "Khan", "+15550104518"], ["Ibrahim", "Siddiqui", "+15550101177"], ["Fatima", "Ahmed", "+15550103094"],
  ["Zayd", "Hussain", "+15550102660"], ["Sara", "Rahman", "+15550105233"], ["Yusuf", "Ali", "+15550100941"],
  ["Omar", "Daud", "+15550106012"], ["Aisha", "Malik", "+15550107345"],
];

if (await queryOne(`SELECT id FROM students LIMIT 1`)) {
  console.log("Database already has students; not seeding again. To start over: dropdb itkan_hours && createdb itkan_hours");
  await closeDb();
  process.exit(0);
}

await execute(`INSERT INTO mentors (first_name, last_name, phone, password_hash, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (phone) DO NOTHING`, [
  DEMO_MENTOR.first, DEMO_MENTOR.last, DEMO_MENTOR.phone, await bcrypt.hash(DEMO_MENTOR.password, 10), Date.now(),
]);

const HOUR = 3600000;
const DAY = 24 * HOUR;
const now = Date.now();
let seed = 7;
const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

for (const [i, [first, last, phone]] of STUDENTS.entries()) {
  const { id } = await queryOne(
    `INSERT INTO students (first_name, last_name, phone, code, created_at) VALUES (?, ?, ?, ?, ?) RETURNING id`,
    [first, last, phone, phone.slice(-4), now - 60 * DAY]
  );
  // Past sessions on most days over the last 6 weeks; keener students come more often.
  for (let d = 42; d >= 1; d--) {
    if (random() > 0.75 - i * 0.05) continue;
    const start = now - d * DAY - 4 * HOUR + Math.floor(random() * HOUR);
    const length = Math.round((2 + random() * 3.5) * HOUR);
    await execute(
      `INSERT INTO lab_sessions (student_id, time_in, time_out, signed_out_by, signout_method) VALUES (?, ?, ?, ?, ?)`,
      [id, start, start + length, "Demo Mentor", random() > 0.4 ? "sms" : "web"]
    );
  }
  // Half the team is in the lab right now.
  if (i % 2 === 0) {
    await execute(`INSERT INTO lab_sessions (student_id, time_in) VALUES (?, ?)`, [id, now - (1 + i * 0.3) * HOUR]);
  }
}

// One forgotten sign-out and one suspiciously long session, to show "Needs review".
const omar = await queryOne(`SELECT id FROM students WHERE first_name = 'Omar'`);
await execute(
  `INSERT INTO lab_sessions (student_id, time_in, time_out, signed_out_by, signout_method) VALUES (?, ?, ?, 'Automatic', 'auto')`,
  [omar.id, now - 2 * DAY - 6 * HOUR, now - 2 * DAY]
);
const aisha = await queryOne(`SELECT id FROM students WHERE first_name = 'Aisha'`);
await execute(
  `INSERT INTO lab_sessions (student_id, time_in, time_out, signed_out_by, signout_method) VALUES (?, ?, ?, 'Demo Mentor', 'web')`,
  [aisha.id, now - 5 * DAY - 20 * HOUR, now - 5 * DAY]
);

console.log(`Seeded ${STUDENTS.length} students and a demo mentor (see the top of scripts/seed-dev.mjs for the login).`);
await closeDb();
