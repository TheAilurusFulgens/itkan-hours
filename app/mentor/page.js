import Link from "next/link";
import {
  disableKioskAction,
  enableKioskAction,
  markReviewedAction,
  signOutAction,
  signOutAllAction,
  signOutAllUncountedAction,
  signOutUncountedAction,
  unlinkPhoneAction,
} from "@/app/actions/mentor";
import ActionForm from "@/components/ActionForm";
import ConfirmButton from "@/components/ConfirmButton";
import Nav from "@/components/Nav";
import { requireMentor } from "@/lib/auth";
import { config } from "@/lib/config";
import { query } from "@/lib/db";
import { todaySummary } from "@/lib/hours";
import { getKioskDevice } from "@/lib/kiosk";
import { HOUR_MS, openSessions, sessionsNeedingReview } from "@/lib/labSessions";
import { linkedDevices, recentTaps, SIGN_OUT_MINUTES } from "@/lib/nfc";
import { formatPhone, maskPhone } from "@/lib/phone";
import { formatDate, formatDuration, formatTime, startOfDay } from "@/lib/time";

export const dynamic = "force-dynamic";
export const metadata = { title: "Mentor dashboard · ITKAN Hours" };

const PHONE_LABEL = { ios: "iPhone", android: "Android" };

// How each tap shows in the "Tag taps" log.
const TAP_STATUS = {
  done: (t) => t.result,
  pending: () => "Waiting for their code",
  confirm: () => "Signed in; seeing the Sign out button",
  expired: (t) => (t.first_name ? `Saw the Sign out button but didn't press it within ${SIGN_OUT_MINUTES} minutes` : `Didn't finish within ${config.nfc.tapMinutes} minutes`),
  refused: (t) =>
    ({
      reused: "Refused: link was already used (old or shared link)",
      "bad-signature": "Refused: not one of our tags, or wrong keys",
      undecryptable: "Refused: not one of our tags, or wrong keys",
      missing: "Refused: link without the tag's code",
      malformed: "Refused: link without the tag's code",
      "no-keys": "Refused: tag keys not set on the server",
      "too many wrong codes": "Refused: too many wrong codes",
    })[t.result] ?? `Refused: ${t.result}`,
};

export default async function MentorDashboard() {
  await requireMentor();
  const now = Date.now();
  const [open, review, today, mentors, kiosk, taps, phones] = await Promise.all([
    openSessions(),
    sessionsNeedingReview(),
    todaySummary(startOfDay()),
    query(`SELECT first_name, last_name, phone FROM mentors WHERE active = 1 ORDER BY first_name`),
    getKioskDevice(),
    recentTaps(15),
    linkedDevices(),
  ]);

  return (
    <>
      <Nav current="mentor" />
      <main className="page">
        <div className="columns">
          <section className="main">
            <div className="page-head">
              <h1>In the lab now <span className="muted" style={{ fontWeight: 500 }}>· {open.length}</span></h1>
              <div className="row">
                <Link className="btn" href="/mentor/sessions/new">+ Add session</Link>
                {open.length > 0 && (
                  <>
                    <form action={signOutAllAction}>
                      <ConfirmButton message={`Sign out all ${open.length} students now?`}>Sign out everyone</ConfirmButton>
                    </form>
                    <form action={signOutAllUncountedAction}>
                      <ConfirmButton
                        className="btn"
                        message={`Sign out all ${open.length} students WITHOUT counting today's hours? You can count a session again from its edit page.`}
                      >
                        Sign out everyone, don't count
                      </ConfirmButton>
                    </form>
                  </>
                )}
              </div>
            </div>

            <div className="table-wrap">
              {open.length === 0 ? (
                <div className="empty">Nobody is signed in.</div>
              ) : (
                <table style={{ minWidth: 520 }}>
                  <thead>
                    <tr>
                      <th scope="col">Student</th>
                      <th scope="col">Code</th>
                      <th scope="col">Signed in</th>
                      <th scope="col">So far</th>
                      <th scope="col"><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {open.map((s) => (
                      <tr key={s.id}>
                        <td><Link href={`/students/${s.student_id}`} style={{ fontWeight: 500, textDecoration: "none" }}>{s.first_name} {s.last_name}</Link></td>
                        <td className="muted">{s.code}</td>
                        <td className="muted">{formatTime(s.time_in)}</td>
                        <td style={{ fontWeight: 600 }}>{formatDuration((now - s.time_in) / HOUR_MS)}</td>
                        <td className="num">
                          <div className="row" style={{ justifyContent: "flex-end", flexWrap: "nowrap" }}>
                            <form action={signOutAction}>
                              <input type="hidden" name="id" value={s.id} />
                              <button className="btn primary small" type="submit">Sign out</button>
                            </form>
                            <form action={signOutUncountedAction}>
                              <input type="hidden" name="id" value={s.id} />
                              <button
                                className="btn small"
                                type="submit"
                                aria-label={`Sign out ${s.first_name} ${s.last_name} without counting hours`}
                              >
                                Don't count
                              </button>
                            </form>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <h2 style={{ marginTop: 12 }}>Needs review</h2>
            {review.length === 0 ? (
              <p className="muted" style={{ margin: 0 }}>Nothing to review.</p>
            ) : (
              <div className="stack" style={{ gap: 10 }}>
                {review.map((s) => {
                  const hours = (s.time_out - s.time_in) / HOUR_MS;
                  return (
                    <div key={s.id} className="alert warn row" style={{ justifyContent: "space-between" }}>
                      <span style={{ flex: "1 1 260px" }}>
                        <strong>{s.first_name} {s.last_name}</strong>{" "}
                        {s.signout_method === "auto"
                          ? `wasn't signed out on ${formatDate(s.time_in)}. Signed out automatically, counted ${hours.toFixed(1)} hrs.`
                          : `has a ${hours.toFixed(1)} hr session on ${formatDate(s.time_in)}. That looks too long.`}
                      </span>
                      <span className="row">
                        <Link className="btn small" href={`/mentor/sessions/${s.id}`}>Fix times</Link>
                        <form action={markReviewedAction}>
                          <input type="hidden" name="id" value={s.id} />
                          <button className="btn small" type="submit">It's correct</button>
                        </form>
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            <h2 style={{ marginTop: 12 }}>Tag taps</h2>
            {taps.length === 0 ? (
              <p className="muted" style={{ margin: 0 }}>No one has tapped a tag yet.</p>
            ) : (
              <div className="table-wrap">
                <table style={{ minWidth: 520 }}>
                  <thead>
                    <tr>
                      <th scope="col">When</th>
                      <th scope="col">Action</th>
                      <th scope="col">Student</th>
                      <th scope="col">What happened</th>
                    </tr>
                  </thead>
                  <tbody>
                    {taps.map((t) => (
                      <tr key={t.id}>
                        <td className="muted" style={{ whiteSpace: "nowrap" }}>{formatDate(t.created_at)} {formatTime(t.created_at)}</td>
                        <td>{t.status !== "done" ? <span className="muted">—</span> : t.action === "out" ? "Sign out" : "Sign in"}</td>
                        <td>{t.first_name ? `${t.first_name} ${t.last_name}` : <span className="muted">—</span>}</td>
                        <td className={t.status === "done" && t.ok ? "" : "muted"}>{TAP_STATUS[t.status]?.(t) ?? t.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <aside className="side">
            <div className="card">
              <h2 style={{ fontSize: 18 }}>Today</h2>
              <div className="grid-stats" style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>
                <div className="stat" style={{ background: "var(--bg)", border: 0 }}><span className="muted small">Students</span><span className="value">{today.students}</span></div>
                <div className="stat" style={{ background: "var(--bg)", border: 0 }}><span className="muted small">Team hours</span><span className="value">{today.hours.toFixed(1)}</span></div>
              </div>
            </div>

            <div className="card">
              <div className="row" style={{ justifyContent: "space-between" }}>
                <h2 style={{ fontSize: 18 }}>Text sign-out</h2>
                {config.telnyx.phoneNumber ? <span className="pill">Active</span> : <span className="pill warn">Not set up</span>}
              </div>
              <p className="muted small" style={{ margin: 0 }}>
                Text a student's first name (add a last initial if two share it, like "Ahmad G") or 4-digit code to{" "}
                <strong style={{ color: "var(--ink)" }}>{config.telnyx.phoneNumber ? formatPhone(config.telnyx.phoneNumber) : "the team number"}</strong>.
                Send several at once, <strong style={{ color: "var(--ink)" }}>ALL</strong> to sign out
                everyone, or <strong style={{ color: "var(--ink)" }}>WHO</strong> to see who's in.
              </p>
              <ul className="stack small" style={{ listStyle: "none", padding: 0, gap: 6 }}>
                {mentors.map((m) => (
                  <li key={m.phone} className="row" style={{ justifyContent: "space-between" }}>
                    <span>{m.first_name} {m.last_name}</span>
                    <span className="muted">{maskPhone(m.phone)}</span>
                  </li>
                ))}
              </ul>
              <Link href="/mentor/mentors" className="small" style={{ fontWeight: 600 }}>Manage mentors</Link>
            </div>

            <div className="card">
              <h2 style={{ fontSize: 18 }}>Lab kiosk</h2>
              {kiosk ? (
                <>
                  <p className="small" style={{ margin: 0 }}>
                    This browser is <strong>{kiosk.name}</strong>. Students can sign in on it. Turned on by {kiosk.created_by}.
                  </p>
                  <form action={disableKioskAction}>
                    <button className="btn small" type="submit">Turn off kiosk on this browser</button>
                  </form>
                </>
              ) : (
                <ActionForm action={enableKioskAction}>
                  <p className="muted small" style={{ margin: 0 }}>
                    Open this page on the lab computer and turn it on there. The kiosk signs students in without a location check; students' own phones only work at the lab.
                  </p>
                  <div className="field">
                    <label htmlFor="kiosk-name">Device name</label>
                    <input id="kiosk-name" name="name" type="text" defaultValue="Lab laptop" />
                  </div>
                  <button className="btn" type="submit">Use this browser as the kiosk</button>
                </ActionForm>
              )}
            </div>

            <div className="card">
              <h2 style={{ fontSize: 18 }}>Linked phones <span className="muted" style={{ fontWeight: 500 }}>· {phones.length}</span></h2>
              <p className="muted small" style={{ margin: 0 }}>
                A phone is linked the first time a student taps a tag and types their code. After that, one tap signs them in, and the next lets them sign out.
              </p>
              {phones.length > 0 && (
                <ul className="stack small" style={{ listStyle: "none", padding: 0, gap: 6 }}>
                  {phones.map((p) => (
                    <li key={p.token_hash} className="row" style={{ justifyContent: "space-between", flexWrap: "nowrap" }}>
                      <span>
                        {p.first_name} {p.last_name}{" "}
                        <span className="muted">· {PHONE_LABEL[p.browser?.split("-")[0]] ?? "phone"}, used {formatDate(p.last_used_at)}</span>
                      </span>
                      <form action={unlinkPhoneAction}>
                        <input type="hidden" name="device" value={p.token_hash} />
                        <ConfirmButton className="btn small" message={`Unlink this phone from ${p.first_name} ${p.last_name}? They'll type their code again on their next tap.`}>
                          Unlink
                        </ConfirmButton>
                      </form>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <a className="btn" href="/mentor/export">Export hours (CSV)</a>
          </aside>
        </div>
      </main>
    </>
  );
}
