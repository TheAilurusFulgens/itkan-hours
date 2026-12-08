// Hours totals and the leaderboard.
//
// A session counts toward hours when it is finished (has a time_out) and isn't excluded.
// It belongs to whichever period its sign-in time falls in.

import { query, queryOne } from "./db";
import { HOUR_MS } from "./labSessions";
import { startOfMonth, startOfSeason, startOfWeek } from "./time";

export const RANGES = {
  season: { label: "Season", since: () => startOfSeason() },
  month: { label: "This month", since: () => startOfMonth() },
  week: { label: "This week", since: () => startOfWeek() },
};

export function parseRange(value) {
  return Object.hasOwn(RANGES, value) ? value : "season";
}

const COUNTED = `ls.time_out IS NOT NULL AND ls.excluded = 0 AND ls.time_in >= ?`;

/** Active students ranked by hours since `sinceMs`. Ties share a rank (1, 2, 2, 4). */
export async function leaderboard(sinceMs) {
  const rows = await query(
    `SELECT s.id, s.first_name, s.last_name,
            COALESCE(SUM(CASE WHEN ${COUNTED} THEN ls.time_out - ls.time_in END), 0) AS ms,
            COUNT(CASE WHEN ${COUNTED} THEN 1 END) AS sessions,
            MAX(CASE WHEN ls.time_out IS NULL THEN ls.time_in END) AS in_lab_since
       FROM students s LEFT JOIN lab_sessions ls ON ls.student_id = s.id
      WHERE s.active = 1
      GROUP BY s.id
      ORDER BY ms DESC, s.last_name, s.first_name`,
    [sinceMs, sinceMs]
  );
  let rank = 0;
  let previous = null;
  return rows.map((r, i) => {
    const hours = Number(r.ms) / HOUR_MS;
    const rounded = Math.round(hours * 10);
    if (rounded !== previous) rank = i + 1;
    previous = rounded;
    return { ...r, hours, sessions: Number(r.sessions), rank };
  });
}

/**
 * Where a student stands this season after a visit, and where they stood before it.
 * `visit` is the lab_sessions row they just finished (with `hours`), or null.
 * Returns null for a student who isn't on the leaderboard (removed from the roster).
 */
export async function seasonStanding(studentId, visit) {
  const seasonStart = startOfSeason();
  const board = await leaderboard(seasonStart);
  const me = board.find((r) => r.id === studentId);
  if (!me) return null;

  // Compare in tenths of an hour, as the leaderboard shows them.
  const tenths = (h) => Math.round(h * 10);
  const counted = visit?.time_out != null && !visit.excluded && visit.time_in >= seasonStart;
  const before = counted ? me.hours - visit.hours : me.hours;
  const others = board.filter((r) => r.id !== studentId);
  const name = (r) => ({ first_name: r.first_name, last_name: r.last_name, hours: r.hours });

  // Ahead of them before this visit, behind them now. Closest first (the board is sorted).
  const passed = others.filter((r) => tenths(r.hours) > tenths(before) && tenths(r.hours) < tenths(me.hours)).map(name);
  const ahead = others.filter((r) => tenths(r.hours) > tenths(me.hours));
  const nextUp = ahead.at(-1);

  return {
    hours: me.hours,
    rank: me.rank,
    rankBefore: 1 + others.filter((r) => tenths(r.hours) > tenths(before)).length,
    passed,
    nextUp: nextUp ? { ...name(nextUp), gap: nextUp.hours - me.hours } : null,
  };
}

export async function studentTotals(studentId) {
  const sum = async (since) =>
    Number(
      (await queryOne(
        `SELECT COALESCE(SUM(time_out - time_in), 0) AS ms, COUNT(*) AS n
           FROM lab_sessions ls WHERE ls.student_id = ? AND ${COUNTED}`,
        [studentId, since]
      )).ms
    ) / HOUR_MS;
  const season = await sum(startOfSeason());
  const week = await sum(startOfWeek());
  const { n } = await queryOne(
    `SELECT COUNT(*) AS n FROM lab_sessions ls WHERE ls.student_id = ? AND ${COUNTED}`,
    [studentId, startOfSeason()]
  );
  return { season, week, sessions: Number(n) };
}

/** Hours per week for the last `weeks` weeks, oldest first. */
export async function weeklyHours(studentId, weeks = 8) {
  const thisWeek = startOfWeek();
  const result = [];
  for (let i = weeks - 1; i >= 0; i--) {
    // Step back a few days at a time so daylight-saving weeks still land on Monday.
    const start = startOfWeek(thisWeek - i * 7 * 86400000 + 3 * 86400000);
    const end = i === 0 ? Infinity : startOfWeek(thisWeek - (i - 1) * 7 * 86400000 + 3 * 86400000);
    const row = await queryOne(
      `SELECT COALESCE(SUM(time_out - time_in), 0) AS ms FROM lab_sessions
        WHERE student_id = ? AND time_out IS NOT NULL AND excluded = 0 AND time_in >= ? AND time_in < ?`,
      [studentId, start, end === Infinity ? Number.MAX_SAFE_INTEGER : end]
    );
    result.push({ start, hours: Number(row.ms) / HOUR_MS });
  }
  return result;
}

export async function recentSessions(studentId, limit = 50) {
  const rows = await query(
    `SELECT * FROM lab_sessions WHERE student_id = ? ORDER BY time_in DESC LIMIT ?`,
    [studentId, limit]
  );
  return rows.map((s) => ({ ...s, hours: s.time_out == null ? null : (s.time_out - s.time_in) / HOUR_MS }));
}

/** The visit a student signed out of most recently (by when it ended, not when it began). */
export async function lastFinishedVisit(studentId) {
  const s = await queryOne(
    `SELECT * FROM lab_sessions WHERE student_id = ? AND time_out IS NOT NULL ORDER BY time_out DESC LIMIT 1`,
    [studentId]
  );
  return s ? { ...s, hours: (s.time_out - s.time_in) / HOUR_MS } : null;
}

/** Team totals for today, for the mentor dashboard. */
export async function todaySummary(startOfToday) {
  const row = await queryOne(
    `SELECT COUNT(DISTINCT student_id) AS students,
            COALESCE(SUM(CASE WHEN time_out IS NOT NULL AND excluded = 0 THEN time_out - time_in END), 0) AS ms
       FROM lab_sessions WHERE time_in >= ?`,
    [startOfToday]
  );
  return { students: Number(row.students), hours: Number(row.ms) / HOUR_MS };
}
