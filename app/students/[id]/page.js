import Link from "next/link";
import { notFound } from "next/navigation";
import Nav from "@/components/Nav";
import { getMentor } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { leaderboard, recentSessions, studentTotals, weeklyHours } from "@/lib/hours";
import { getOpenSession } from "@/lib/labSessions";
import { formatDate, formatTime, startOfSeason } from "@/lib/time";

export const dynamic = "force-dynamic";

const METHOD_LABEL = { sms: "Text", web: "Web", nfc: "Tag", manual: "Entered by", auto: "Automatic" };

export default async function StudentPage({ params }) {
  const rawId = (await params).id;
  const studentId = /^\d{1,9}$/.test(rawId) ? Number(rawId) : null;
  const student = studentId ? await queryOne(`SELECT * FROM students WHERE id = ?`, [studentId]) : null;
  if (!student) notFound();

  // Removed students' pages are for mentors only.
  const viewer = await getMentor();
  if (!student.active && !viewer) notFound();

  const [mentor, totals, weeks, sessions, open, board] = await Promise.all([
    viewer,
    studentTotals(student.id),
    weeklyHours(student.id),
    recentSessions(student.id),
    getOpenSession(student.id),
    leaderboard(startOfSeason()),
  ]);
  const rank = board.find((r) => r.id === student.id)?.rank;
  const maxWeek = Math.max(...weeks.map((w) => w.hours), 1);

  return (
    <>
      <Nav />
      <main className="page" style={{ maxWidth: 900 }}>
        <div className="row" style={{ gap: 16 }}>
          <span className="avatar" style={{ width: 64, height: 64, fontSize: 22 }} aria-hidden="true">
            {student.first_name[0]}{student.last_name[0]}
          </span>
          <div>
            <h1>{student.first_name} {student.last_name}</h1>
            <div className="muted">
              {mentor && <>Code {student.code} · </>}On the team since {formatDate(student.created_at)}
              {!student.active && " · Removed from roster"}
            </div>
          </div>
          <div className="row" style={{ marginLeft: "auto" }}>
            {open && <span className="pill">In lab since {formatTime(open.time_in)}</span>}
            {mentor && (
              <Link className="btn small" href={`/mentor/sessions/new?student=${student.id}`}>Add session</Link>
            )}
          </div>
        </div>

        <div className="grid-stats">
          <div className="stat"><span className="muted small">Season hours</span><span className="value">{totals.season.toFixed(1)}</span></div>
          <div className="stat"><span className="muted small">Rank</span><span className="value">{rank && student.active ? `#${rank}` : "—"}</span></div>
          <div className="stat"><span className="muted small">Sessions</span><span className="value">{totals.sessions}</span></div>
          <div className="stat"><span className="muted small">This week</span><span className="value">{totals.week.toFixed(1)}</span></div>
        </div>

        <section className="card">
          <h2>Hours per week</h2>
          <div
            className="weeks"
            role="img"
            aria-label={`Hours per week for the last 8 weeks: ${weeks.map((w) => w.hours.toFixed(1)).join(", ")}`}
          >
            {weeks.map((w, i) => (
              <div key={w.start}>
                <span>{w.hours.toFixed(1)}</span>
                <span className={`col${i === weeks.length - 1 ? " current" : ""}`} style={{ height: `${(w.hours / maxWeek) * 100}px` }} />
                <span>{new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(w.start + 43200000)}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="table-wrap">
          <h2 style={{ padding: "18px 16px 6px" }}>Lab sessions</h2>
          {sessions.length === 0 ? (
            <div className="empty">No sessions yet.</div>
          ) : (
            <table style={{ minWidth: 600 }}>
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">In</th>
                  <th scope="col">Out</th>
                  <th scope="col" className="num">Hours</th>
                  <th scope="col">Signed out by</th>
                  {mentor && <th scope="col"><span className="sr-only">Actions</span></th>}
                </tr>
              </thead>
              <tbody>
                {sessions.map((s) => (
                  <tr key={s.id} style={s.excluded ? { opacity: 0.55 } : undefined}>
                    <td style={{ fontWeight: 500 }}>{formatDate(s.time_in)}</td>
                    <td className="muted">{formatTime(s.time_in)}</td>
                    <td className="muted">{s.time_out ? formatTime(s.time_out) : "—"}</td>
                    <td className="num" style={{ fontWeight: 600 }}>
                      {s.hours == null ? <span className="pill">In lab</span> : s.hours.toFixed(1)}
                      {s.excluded ? <span className="pill gray" style={{ marginLeft: 6 }}>Not counted</span> : null}
                    </td>
                    <td className="muted">
                      {s.signout_method === "auto"
                        ? "Automatic"
                        : s.signed_out_by
                          ? `${METHOD_LABEL[s.signout_method] ?? ""}${s.signout_method === "manual" ? " " : " · "}${s.signed_out_by}`
                          : "—"}
                    </td>
                    {mentor && (
                      <td className="num"><Link href={`/mentor/sessions/${s.id}`}>Edit</Link></td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </main>
    </>
  );
}
