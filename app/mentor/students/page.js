import Link from "next/link";
import { addStudentAction, setStudentActiveAction, updateStudentAction } from "@/app/actions/mentor";
import ActionForm from "@/components/ActionForm";
import Nav from "@/components/Nav";
import PhoneInput from "@/components/PhoneInput";
import { requireMentor } from "@/lib/auth";
import { query } from "@/lib/db";
import { formatPhone } from "@/lib/phone";

export const dynamic = "force-dynamic";
export const metadata = { title: "Students · ITKAN Hours" };

function StudentFields({ student }) {
  const key = student?.id ?? "new";
  return (
    <div className="form-grid">
      <div className="field">
        <label htmlFor={`first-${key}`}>First name</label>
        <input id={`first-${key}`} name="first_name" type="text" defaultValue={student?.first_name} required />
      </div>
      <div className="field">
        <label htmlFor={`last-${key}`}>Last name</label>
        <input id={`last-${key}`} name="last_name" type="text" defaultValue={student?.last_name} required />
      </div>
      <div className="field">
        <label htmlFor={`phone-${key}`}>Student's phone</label>
        <PhoneInput id={`phone-${key}`} name="phone" defaultValue={student?.phone ?? ""} autoComplete="off" required />
      </div>
      <div className="field">
        <label htmlFor={`code-${key}`}>
          Sign-in code <span className="hint">{student ? "" : "(optional)"}</span>
        </label>
        <input
          id={`code-${key}`} name="code" type="text" inputMode="numeric" maxLength={4} pattern="\d{4}"
          defaultValue={student?.code} placeholder="Last 4 of phone"
          aria-describedby={`code-hint-${key}`}
        />
        <span id={`code-hint-${key}`} className="hint">Only needed if two students' phones end in the same 4 digits.</span>
      </div>
    </div>
  );
}

export default async function StudentsPage() {
  await requireMentor();
  const students = await query(`SELECT * FROM students ORDER BY active DESC, last_name, first_name`);
  const active = students.filter((s) => s.active);
  const removed = students.filter((s) => !s.active);

  return (
    <>
      <Nav current="students" />
      <main className="page" style={{ maxWidth: 960 }}>
        <h1>Students <span className="muted" style={{ fontWeight: 500 }}>· {active.length}</span></h1>

        <section className="card">
          <h2>Add a student</h2>
          <ActionForm action={addStudentAction} resetOnSuccess>
            <StudentFields />
            <div><button className="btn primary" type="submit">Add student</button></div>
          </ActionForm>
        </section>

        <section className="table-wrap">
          {active.length === 0 ? (
            <div className="empty">No students yet.</div>
          ) : (
            <table style={{ minWidth: 560 }}>
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Code</th>
                  <th scope="col">Phone</th>
                  <th scope="col"><span className="sr-only">Edit</span></th>
                </tr>
              </thead>
              <tbody>
                {active.map((s) => (
                  <tr key={s.id}>
                    <td><Link href={`/students/${s.id}`} style={{ fontWeight: 500, textDecoration: "none" }}>{s.first_name} {s.last_name}</Link></td>
                    <td style={{ fontVariantNumeric: "tabular-nums", fontWeight: 600 }}>{s.code}</td>
                    <td className="muted">{formatPhone(s.phone)}</td>
                    <td style={{ width: "45%" }}>
                      <details>
                        <summary style={{ cursor: "pointer", color: "var(--brand)", fontWeight: 600 }}>Edit</summary>
                        <div className="stack" style={{ marginTop: 12 }}>
                          <ActionForm action={updateStudentAction}>
                            <input type="hidden" name="id" value={s.id} />
                            <StudentFields student={s} />
                            <div><button className="btn primary small" type="submit">Save</button></div>
                          </ActionForm>
                          <ActionForm action={setStudentActiveAction} confirm={`Remove ${s.first_name} ${s.last_name} from the roster? Their hours are kept.`}>
                            <input type="hidden" name="id" value={s.id} />
                            <input type="hidden" name="active" value="0" />
                            <div><button className="btn danger small" type="submit">Remove from roster</button></div>
                          </ActionForm>
                        </div>
                      </details>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        {removed.length > 0 && (
          <details className="card">
            <summary style={{ cursor: "pointer", fontWeight: 600 }}>Removed students ({removed.length})</summary>
            <ul className="stack" style={{ listStyle: "none", padding: 0 }}>
              {removed.map((s) => (
                <li key={s.id} className="row" style={{ justifyContent: "space-between" }}>
                  <Link href={`/students/${s.id}`}>{s.first_name} {s.last_name}</Link>
                  <ActionForm action={setStudentActiveAction} className="row">
                    <input type="hidden" name="id" value={s.id} />
                    <input type="hidden" name="active" value="1" />
                    <button className="btn small" type="submit">Restore</button>
                  </ActionForm>
                </li>
              ))}
            </ul>
          </details>
        )}
      </main>
    </>
  );
}
