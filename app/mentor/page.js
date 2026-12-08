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
import { StarWatermark } from "@/components/Star";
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
              <h1 className="row" style={{ gap: 14 }}>In the lab now <span className="count">{open.length}</span></h1>
              <div className="row" style={{ gap: 8 }}>
                <Link className="btn" href="/mentor/sessions/new">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
                  Add visit
                </Link>
                {open.length > 0 && (
                  <>
                    <form action={signOutAllAction}>
                      <ConfirmButton className="btn dark" message={`Sign out all ${open.length} students now?`}>Sign out everyone</ConfirmButton>
                    </form>
                    <form action={signOutAllUncountedAction}>
                      <ConfirmButton
                        className="btn"
                        message={`Sign out all ${open.length} students WITHOUT counting today's hours? You can count a visit again from its edit page.`}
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
                <table style={{ minWidth: 600 }}>
                  <thead>
                    <tr>
                      <th scope="col">Student</th>
                      <th scope="col">Code</th>
                      <th scope="col">In</th>
                      <th scope="col">So far</th>
                      <th scope="col"><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {open.map((s) => (
                      <tr key={s.id}>
                        <td>
                          <span className="who">
                            <span className="avatar" aria-hidden="true">{s.first_name[0]}{s.last_name[0]}</span>
                            <Link href={`/students/${s.student_id}`}>{s.first_name} {s.last_name}</Link>
                          </span>
                        </td>
                        <td className="mono muted">{s.code}</td>
                        <td className="mono muted">{formatTime(s.time_in)}</td>
                        <td className="mono" style={{ fontWeight: 500, fontSize: 15 }}>{formatDuration((now - s.time_in) / HOUR_MS)}</td>
                        <td className="num">
                          <div className="row" style={{ justifyContent: "flex-end", flexWrap: "nowrap", gap: 6 }}>
                            <form action={signOutAction}>
                              <input type="hidden" name="id" value={s.id} />
                              <button className="btn primary small" type="submit">Sign out</button>
                            </form>
                            <form action={signOutUncountedAction}>
                              <input type="hidden" name="id" value={s.id} />
                              <button
                                className="btn small ghost"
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

            <h2 className="row" style={{ marginTop: 20, gap: 10 }}>
              Needs review {review.length > 0 && <span className="pill warn mono">{review.length}</span>}
            </h2>
            {review.length === 0 ? (
              <p className="muted" style={{ margin: 0 }}>Nothing to review.</p>
            ) : (
              <div className="stack" style={{ gap: 10 }}>
                {review.map((s) => {
                  const hours = (s.time_out - s.time_in) / HOUR_MS;
                  return (
                    <div key={s.id} className="review">
                      <span className="what">
                        <strong>{s.first_name} {s.last_name}</strong>{" "}
                        {s.signout_method === "auto"
                          ? `wasn't signed out on ${formatDate(s.time_in)}. Signed out overnight, counted ${hours.toFixed(1)} hrs.`
                          : `has a ${hours.toFixed(1)} hr visit on ${formatDate(s.time_in)}. That looks too long.`}
                      </span>
                      <span className="row" style={{ gap: 6 }}>
                        <Link className="btn small" href={`/mentor/sessions/${s.id}`}>Fix times</Link>
                        <form action={markReviewedAction}>
                          <input type="hidden" name="id" value={s.id} />
                          <button className="btn small ghost" type="submit">It's correct</button>
                        </form>
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            <h2 style={{ marginTop: 20 }}>Tag taps</h2>
            {taps.length === 0 ? (
              <p className="muted" style={{ margin: 0 }}>No one has tapped a tag yet.</p>
            ) : (
              <div className="table-wrap">
                <table style={{ minWidth: 560 }}>
                  <thead>
                    <tr>
                      <th scope="col">When</th>
                      <th scope="col">Student</th>
                      <th scope="col">What happened</th>
                    </tr>
                  </thead>
                  <tbody>
                    {taps.map((t) => {
                      const tone = t.status === "done" && t.ok ? "" : t.status === "refused" || t.status === "expired" || t.status === "done" ? " warn" : " gray";
                      return (
                        <tr key={t.id}>
                          <td className="mono muted" style={{ whiteSpace: "nowrap", fontSize: 13 }}>{formatDate(t.created_at)} {formatTime(t.created_at)}</td>
                          <td style={{ fontWeight: 500, whiteSpace: "nowrap" }}>{t.first_name ? `${t.first_name} ${t.last_name}` : <span className="muted">—</span>}</td>
                          <td className={tone ? "muted" : ""}>
                            <span className="status">
                              <span className={`dot${tone}`} aria-hidden="true" />
                              {TAP_STATUS[t.status]?.(t) ?? t.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <aside className="side">
            <div className="card dark">
              <StarWatermark size={220} style={{ right: -70, top: -70, opacity: 0.18 }} />
              <h2 style={{ fontSize: 17 }}>Today</h2>
              <div className="tile-stats" style={{ marginTop: 18 }}>
                <div><span className="label">Students</span><span className="value">{today.students}</span></div>
                <div><span className="label">Team hours</span><span className="value" style={{ color: "var(--mint)" }}>{today.hours.toFixed(1)}</span></div>
              </div>
            </div>

            <div className="card">
              <div className="row" style={{ justifyContent: "space-between" }}>
                <h2 style={{ fontSize: 17 }}>Sign out by text</h2>
                {config.telnyx.phoneNumber ? <span className="pill live">On</span> : <span className="pill warn">Not set up</span>}
              </div>
              <p className="muted" style={{ margin: "12px 0 0", fontSize: 14 }}>
                Text{" "}
                <strong style={{ color: "var(--ink)" }}>{config.telnyx.phoneNumber ? formatPhone(config.telnyx.phoneNumber) : "the team number"}</strong>{" "}
                from a mentor&apos;s phone. Send several at once if you like.
              </p>
              <dl className="commands">
                <dt><span className="keycap">4518</span></dt><dd>Sign out one student by code</dd>
                <dt><span className="keycap">Ahmad G</span></dt><dd>or by first name, plus a last initial if two share it</dd>
                <dt><span className="keycap">ALL</span></dt><dd>Sign out everyone</dd>
                <dt><span className="keycap">WHO</span></dt><dd>See who&apos;s in the lab</dd>
              </dl>
              <ul className="list-plain small" style={{ paddingTop: 14, borderTop: "1px solid var(--line-soft)" }}>
                {mentors.map((m) => (
                  <li key={m.phone}>
                    <span>{m.first_name} {m.last_name}</span>
                    <span className="muted mono" style={{ fontSize: 12 }}>{maskPhone(m.phone)}</span>
                  </li>
                ))}
              </ul>
              <Link href="/mentor/mentors" className="small" style={{ display: "inline-block", fontWeight: 600 }}>Manage mentors</Link>
            </div>

            <div className="card">
              <div className="row" style={{ justifyContent: "space-between" }}>
                <h2 style={{ fontSize: 17 }}>Lab kiosk</h2>
                {kiosk && <span className="pill live">This browser</span>}
              </div>
              {kiosk ? (
                <>
                  <p className="muted" style={{ margin: "12px 0 0", fontSize: 14 }}>
                    This browser is the kiosk <strong style={{ color: "var(--ink)" }}>{kiosk.name}</strong>. Students can sign in here
                    without a location check. Turned on by {kiosk.created_by}.
                  </p>
                  <form action={disableKioskAction}>
                    <button className="btn small ghost" type="submit">Turn off kiosk here</button>
                  </form>
                </>
              ) : (
                <ActionForm action={enableKioskAction}>
                  <p className="muted" style={{ margin: 0, fontSize: 14 }}>
                    Open this page on the lab computer and turn it on there. The kiosk signs students in without a location
                    check; students&apos; own phones only work at the lab.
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
              <h2 style={{ fontSize: 17 }}>Linked phones <span className="muted mono" style={{ fontSize: 14, fontWeight: 400 }}>{phones.length}</span></h2>
              <p className="muted" style={{ margin: "8px 0 0", fontSize: 14 }}>
                A phone is linked the first time a student taps a tag and types their code. After that, one tap signs them in.
              </p>
              {phones.length > 0 && (
                <ul className="list-plain">
                  {phones.map((p) => (
                    <li key={p.token_hash}>
                      <span>
                        {p.first_name} {p.last_name}{" "}
                        <span className="muted">· {PHONE_LABEL[p.browser?.split("-")[0]] ?? "phone"}, {formatDate(p.last_used_at)}</span>
                      </span>
                      <form action={unlinkPhoneAction}>
                        <input type="hidden" name="device" value={p.token_hash} />
                        <ConfirmButton className="btn-link" message={`Unlink this phone from ${p.first_name} ${p.last_name}? They'll type their code again on their next tap.`}>
                          Unlink
                        </ConfirmButton>
                      </form>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <a className="btn" href="/mentor/export" style={{ minHeight: 46 }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></svg>
              Export hours (CSV)
            </a>
          </aside>
        </div>
      </main>
    </>
  );
}
