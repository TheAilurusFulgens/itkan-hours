import Link from "next/link";
import Nav from "@/components/Nav";
import { MEDAL, StarBadge } from "@/components/Star";
import { leaderboard, parseRange, RANGES } from "@/lib/hours";

export const dynamic = "force-dynamic";
export const metadata = { title: "Leaderboard · ITKAN Hours" };

// A gap this small (in hours) to the person above is highlighted as a close race.
const CLOSE_RACE_HOURS = 2;
// Below this share of the top hours a bar is too short to hold a name, so the name
// goes after it instead.
const NAME_INSIDE_FROM = 0.45;

const hrs = (h) => h.toFixed(1);

/** The text after a bar: how far this student is from passing the person above. */
function GapNote({ row, above }) {
  if (!above) return <span className="lb-gap">Leading the team</span>;
  if (above.rank === row.rank) return <span className="lb-gap">Tied with {above.first_name}</span>;
  // From the rounded hours people see, so 93.6 vs 93.5 reads 0.1, never 0.0.
  const gap = (Math.round(above.hours * 10) - Math.round(row.hours * 10)) / 10;
  const text = (
    <>
      <b>{hrs(gap)}</b> to pass {above.first_name}
    </>
  );
  return gap < CLOSE_RACE_HOURS ? <span className="lb-gap lb-close">{text}</span> : <span className="lb-gap">{text}</span>;
}

function Row({ row, above, max, lastTop }) {
  const top = row.rank <= 3;
  const f = row.hours / max;
  const g = above && above.rank !== row.rank ? above.hours / max : f;
  const inside = f >= NAME_INSIDE_FROM;
  const label = (
    <>
      <Link href={`/students/${row.id}`} className="lb-name">
        {row.first_name} <span className="lb-last">{row.last_name}</span>
        <span className="lb-initial">{row.last_name.charAt(0)}.</span>
      </Link>
      {row.in_lab_since && <span className="pill live white lb-inlab" title="In the lab now"><span className="lb-inlab-text">In lab</span></span>}
      <span className="lb-hours">{hrs(row.hours)}</span>
    </>
  );
  return (
    <li className={`${top ? "top" : ""}${lastTop ? " podium-end" : ""}`}>
      <span className="lb-rank">
        {top ? <StarBadge label={row.rank} tone={MEDAL[row.rank]} size={52} fontSize={19} /> : row.rank}
      </span>
      <div className="lb-lane" style={{ "--f": f, "--g": g }}>
        {g > f && <div className="lb-goal" />}
        <div className="lb-bar" style={{ background: top ? MEDAL[row.rank] : undefined }}>{inside && label}</div>
        <div className="lb-after">
          {!inside && label}
          <GapNote row={row} above={above} />
        </div>
      </div>
    </li>
  );
}

export default async function LeaderboardPage({ searchParams }) {
  const range = parseRange((await searchParams).range);
  const rows = await leaderboard(RANGES[range].since());
  const ranked = rows.filter((r) => r.hours > 0);
  const none = rows.filter((r) => r.hours <= 0);
  const max = ranked[0]?.hours ?? 1;
  const lastTopIndex = ranked.findLastIndex((r) => r.rank <= 3);
  const period = range === "season" ? "this season" : RANGES[range].label.toLowerCase();

  return (
    <>
      <Nav current="leaderboard" />
      <main className="page" style={{ gap: 40 }}>
        <header className="page-head" style={{ alignItems: "flex-end" }}>
          <div className="stack" style={{ gap: 10 }}>
            <h1 className="lb-title">Leaderboard</h1>
            <p className="muted" style={{ margin: 0, fontSize: 17 }}>Hours in the lab {period}. Only finished visits count.</p>
          </div>
          <nav className="segmented" aria-label="Time range">
            {Object.entries(RANGES).map(([key, r]) => (
              <Link key={key} href={`/leaderboard?range=${key}`} aria-current={range === key ? "page" : undefined}>
                {r.label}
              </Link>
            ))}
          </nav>
        </header>

        {rows.length === 0 && <div className="card empty">No students yet. A mentor can add them from the dashboard.</div>}
        {rows.length > 0 && ranked.length === 0 && (
          <div className="card empty">No finished visits {period} yet. The first one to sign out takes the top spot.</div>
        )}

        {ranked.length > 0 && (
          <section aria-label="Rankings" className="stack" style={{ gap: 14 }}>
            <div className="lb-legend">
              <i aria-hidden="true" />
              Hours left to pass the person above
            </div>
            <ol className="lb">
              {ranked.map((r, i) => (
                <Row
                  key={r.id}
                  row={r}
                  above={i > 0 ? ranked[i - 1] : null}
                  max={max}
                  lastTop={i === lastTopIndex && i < ranked.length - 1}
                />
              ))}
            </ol>
            {none.length > 0 && (
              <p className="lb-rest">
                No hours {period} yet: {none.map((r) => `${r.first_name} ${r.last_name}`).join(", ")}.
              </p>
            )}
          </section>
        )}
      </main>
    </>
  );
}
