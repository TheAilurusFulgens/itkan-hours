import Link from "next/link";
import { notFound } from "next/navigation";
import Nav from "@/components/Nav";
import { StarBadge } from "@/components/Star";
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
      <main className="page" style={{ maxWidth: 1000, gap: 28 }}>
        <header className="row" style={{ gap: 18 }}>
          <StarBadge label={`${student.first_name[0]}${student.last_name[0]}`} fill="var(--brand-soft)" color="var(--avatar-ink)" size={76} fontSize={20} />
          <div className="stack" style={{ gap: 6 }}>
            <h1 style={{ fontSize: "clamp(30px, 6vw, 42px)" }}>{student.first_name} {student.last_name}</h1>
            <span className="muted">
              On the team since {formatDate(student.created_at)}
              {mentor && <> · Code <span className="mono">{student.code}</span></>}
              {!student.active && " · Removed from roster"}
            </span>
          </div>
          <div className="row" style={{ marginLeft: "auto" }}>
            {open && <span className="pill live" style={{ fontSize: 14, padding: "8px 12px" }}>In the lab since {formatTime(open.time_in)}</span>}
            {mentor && <Link className="btn" href={`/mentor/sessions/new?student=${student.id}`}>Add visit</Link>}
          </div>
        </header>

        <div className="grid-stats">
          <div className="stat dark"><span className="label">Season hours</span><span className="value">{totals.season.toFixed(1)}</span></div>
          <div className="stat"><span className="label">Rank</span><span className="value">{rank && student.active ? `#${rank}` : "—"}</span></div>
          <div className="stat"><span className="label">Visits</span><span className="value">{totals.sessions}</span></div>
          <div className="stat"><span className="label">This week</span><span className="value">{totals.week.toFixed(1)}</span></div>
        </div>

        <section className="card">
          <h2 style={{ fontSize: 19 }}>Hours per week</h2>
          <div style={{ overflowX: "auto", marginTop: 18 }}>
            <div
              className="weeks"
              role="img"
              aria-label={`Hours per week for the last 8 weeks: ${weeks.map((w) => w.hours.toFixed(1)).join(", ")}`}
            >
              {weeks.map((w, i) => (
                <div key={w.start} className={i === weeks.length - 1 ? "current" : undefined}>
                  <span>{w.hours.toFixed(1)}</span>
                  <span className="col" style={{ height: `${(w.hours / maxWeek) * 140}px` }} />
                  <span>{new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(w.start + 43200000)}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="stack">
          <h2 style={{ fontSize: 19 }}>Lab visits</h2>
          <div className="table-wrap">
            {sessions.length === 0 ? (
              <div className="empty">No visits yet.</div>
            ) : (
              <table style={{ minWidth: 640 }}>
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">In</th>
                    <th scope="col">Out</th>
                    <th scope="col" className="num">Hours</th>
                    <th scope="col" style={{ paddingLeft: 24 }}>Signed out by</th>
                    {mentor && <th scope="col"><span className="sr-only">Actions</span></th>}
                  </tr>
                </thead>
                <tbody>
                  {sessions.map((s) => (
                    <tr key={s.id} style={s.excluded ? { opacity: 0.55 } : undefined}>
                      <td style={{ fontWeight: 600, whiteSpace: "nowrap" }}>{formatDate(s.time_in)}</td>
                      <td className="mono muted">{formatTime(s.time_in)}</td>
                      <td className="mono muted">{s.time_out ? formatTime(s.time_out) : "—"}</td>
                      <td className="num mono" style={{ fontWeight: 500, fontSize: 15 }}>
                        {s.hours == null ? <span className="pill live">In lab</span> : s.hours.toFixed(1)}
                        {s.excluded ? <span className="pill gray" style={{ marginLeft: 6, fontFamily: "var(--font-body)" }}>Not counted</span> : null}
                      </td>
                      <td className="muted" style={{ paddingLeft: 24 }}>
                        {s.signout_method === "auto" ? (
                          <span className="pill warn">Automatic</span>
                        ) : s.signed_out_by ? (
                          `${METHOD_LABEL[s.signout_method] ?? ""}${s.signout_method === "manual" ? " " : " · "}${s.signed_out_by}`
                        ) : (
                          "—"
                        )}
                      </td>
                      {mentor && (
                        <td className="num"><Link href={`/mentor/sessions/${s.id}`} style={{ fontWeight: 600, textDecoration: "none" }}>Edit</Link></td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </main>
    </>
  );
}
