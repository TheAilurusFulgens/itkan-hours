import { addMentorAction, removeMentorAction, resetMentorPasswordAction } from "@/app/actions/mentor";
import ActionForm from "@/components/ActionForm";
import Nav from "@/components/Nav";
import PhoneInput from "@/components/PhoneInput";
import { MIN_PASSWORD_LENGTH, requireMentor } from "@/lib/auth";
import { query } from "@/lib/db";
import { formatPhone } from "@/lib/phone";

export const dynamic = "force-dynamic";
export const metadata = { title: "Mentors · ITKAN Hours" };

export default async function MentorsPage() {
  const me = await requireMentor();
  const mentors = await query(`SELECT id, first_name, last_name, phone FROM mentors WHERE active = 1 ORDER BY first_name, last_name`);

  return (
    <>
      <Nav current="mentors" />
      <main className="page" style={{ maxWidth: 960 }}>
        <div className="stack" style={{ gap: 4 }}>
          <h1>Mentors</h1>
          <p className="muted" style={{ margin: 0 }}>
            Mentors log in with their phone number and password. Texts from these numbers can sign students out.
          </p>
        </div>

        <section className="card">
          <h2>Add a mentor</h2>
          <ActionForm action={addMentorAction} resetOnSuccess>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="m-first">First name</label>
                <input id="m-first" name="first_name" type="text" required />
              </div>
              <div className="field">
                <label htmlFor="m-last">Last name</label>
                <input id="m-last" name="last_name" type="text" required />
              </div>
              <div className="field">
                <label htmlFor="m-phone">Phone number</label>
                <PhoneInput id="m-phone" name="phone" autoComplete="off" required />
              </div>
              <div className="field">
                <label htmlFor="m-password">Starting password</label>
                <input id="m-password" name="password" type="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} required aria-describedby="m-password-hint" />
                <span id="m-password-hint" className="hint">At least {MIN_PASSWORD_LENGTH} characters. Tell them in person; they can change it.</span>
              </div>
            </div>
            <div><button className="btn primary" type="submit">Add mentor</button></div>
          </ActionForm>
        </section>

        <section className="table-wrap">
          <table style={{ minWidth: 560 }}>
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Phone</th>
                <th scope="col"><span className="sr-only">Manage</span></th>
              </tr>
            </thead>
            <tbody>
              {mentors.map((m) => (
                <tr key={m.id}>
                  <td style={{ fontWeight: 500 }}>
                    {m.first_name} {m.last_name}
                    {m.id === me.id && <span className="pill gray" style={{ marginLeft: 8 }}>You</span>}
                  </td>
                  <td className="muted">{formatPhone(m.phone)}</td>
                  <td style={{ width: "45%" }}>
                    <details>
                      <summary style={{ cursor: "pointer", color: "var(--brand)", fontWeight: 600 }}>Manage</summary>
                      <div className="stack" style={{ marginTop: 12 }}>
                        <ActionForm action={resetMentorPasswordAction} resetOnSuccess>
                          <input type="hidden" name="id" value={m.id} />
                          <div className="field">
                            <label htmlFor={`pw-${m.id}`}>Set a new password</label>
                            <input id={`pw-${m.id}`} name="password" type="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} required />
                          </div>
                          <div><button className="btn small" type="submit">Set password</button></div>
                        </ActionForm>
                        <ActionForm action={removeMentorAction} confirm={`Remove ${m.first_name} ${m.last_name}? They won't be able to log in or text sign-outs.`}>
                          <input type="hidden" name="id" value={m.id} />
                          <div><button className="btn danger small" type="submit">Remove mentor</button></div>
                        </ActionForm>
                      </div>
                    </details>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </main>
    </>
  );
}
