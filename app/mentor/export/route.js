// Downloads everyone's hours as a spreadsheet-friendly CSV.

import { getMentor } from "@/lib/auth";
import { leaderboard, parseRange, RANGES } from "@/lib/hours";

export const dynamic = "force-dynamic";

const cell = (v) => {
  const s = String(v ?? "");
  // Quote everything; a leading = + - @ (or tab / carriage return) is prefixed so
  // spreadsheets don't run it as a formula.
  return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};

export async function GET(request) {
  if (!(await getMentor())) return new Response("Log in as a mentor first.", { status: 401 });
  const range = parseRange(new URL(request.url).searchParams.get("range"));
  const rows = await leaderboard(RANGES[range].since());
  const lines = [
    ["Rank", "Last Name", "First Name", "Hours", "Sessions"],
    ...rows.map((r) => [r.rank, r.last_name, r.first_name, r.hours.toFixed(2), r.sessions]),
  ].map((row) => row.map(cell).join(","));
  const date = new Date().toISOString().slice(0, 10);
  return new Response(lines.join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="itkan-hours-${range}-${date}.csv"`,
    },
  });
}
