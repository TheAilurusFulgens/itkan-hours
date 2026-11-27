import Link from "next/link";
import Nav from "@/components/Nav";
import { leaderboard, parseRange, RANGES } from "@/lib/hours";

export const dynamic = "force-dynamic";
export const metadata = { title: "Leaderboard · ITKAN Hours" };

export default async function LeaderboardPage({ searchParams }) {
  const range = parseRange((await searchParams).range);
  const rows = await leaderboard(RANGES[range].since());
  const top = rows.slice(0, 3).filter((r) => r.hours > 0);
  const rest = rows.slice(top.length);
  const max = Math.max(rows[0]?.hours ?? 0, 0.01);

  return (
    <>
      <Nav current="leaderboard" />
      <main className="page">
        <div className="page-head">
          <div className="stack" style={{ gap: 4 }}>
            <h1>Leaderboard</h1>
            <p className="muted" style={{ margin: 0 }}>Hours in the lab. Only finished sessions count.</p>
          </div>
          <nav className="segmented" aria-label="Time range">
            {Object.entries(RANGES).map(([key, r]) => (
              <Link key={key} href={`/leaderboard?range=${key}`} aria-current={range === key ? "page" : undefined}>
                {r.label}
              </Link>
            ))}
          </nav>
        </div>

        {rows.length === 0 && <div className="card empty">No students yet. A mentor can add them from the dashboard.</div>}

        {top.length > 0 && (
          <div className="podium">
            {top.map((r) => (
              <div className="card" key={r.id}>
                <div className="row" style={{ justifyContent: "space-between" }}>
                  <span className={`rank-badge rank-${r.rank}`}>{r.rank}</span>
                  <span className="muted small">{r.sessions} sessions</span>
                </div>
                <div>
                  <Link href={`/students/${r.id}`} style={{ fontSize: 18, fontWeight: 600, textDecoration: "none" }}>
                    {r.first_name} {r.last_name}
                  </Link>
                  <div className="big-hours">
                    {r.hours.toFixed(1)}
                    <span className="muted" style={{ fontSize: 18, fontWeight: 500 }}> hrs</span>
                  </div>
                </div>
                <div className="bar" aria-hidden="true"><div style={{ width: `${(r.hours / max) * 100}%` }} /></div>
              </div>
            ))}
          </div>
        )}

        {rest.length > 0 && (
          <div className="table-wrap">
            <table style={{ minWidth: 560 }}>
              <thead>
                <tr>
                  <th scope="col" style={{ width: 70 }}>Rank</th>
                  <th scope="col">Student</th>
                  <th scope="col" className="num">Hours</th>
                  <th scope="col" className="num">Sessions</th>
                  <th scope="col" className="num">Avg / session</th>
                </tr>
              </thead>
              <tbody>
                {rest.map((r) => (
                  <tr key={r.id}>
                    <td className="muted" style={{ fontFamily: "var(--font-head)", fontWeight: 600 }}>{r.rank}</td>
                    <td>
                      <Link href={`/students/${r.id}`} style={{ textDecoration: "none", fontWeight: 500 }}>
                        {r.first_name} {r.last_name}
                      </Link>
                      {r.in_lab_since && <span className="pill" style={{ marginLeft: 8 }}>In lab</span>}
                    </td>
                    <td className="num" style={{ fontWeight: 600 }}>{r.hours.toFixed(1)}</td>
                    <td className="num muted">{r.sessions}</td>
                    <td className="num muted">{r.sessions ? `${(r.hours / r.sessions).toFixed(1)} h` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </>
  );
}
