import { addSessionAction } from "@/app/actions/mentor";
import ActionForm from "@/components/ActionForm";
import Nav from "@/components/Nav";
import { requireMentor } from "@/lib/auth";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata = { title: "Add session · ITKAN Hours" };

export default async function NewSessionPage({ searchParams }) {
  await requireMentor();
  const preselected = String((await searchParams).student ?? "");
  const students = await query(`SELECT id, first_name, last_name FROM students WHERE active = 1 ORDER BY last_name, first_name`);

  return (
    <>
      <Nav current="mentor" />
      <main className="page narrow">
        <div className="stack" style={{ gap: 4 }}>
          <h1>Add a lab session</h1>
          <p className="muted" style={{ margin: 0 }}>For when a student forgot to sign in. Leave sign-out empty if they're still here.</p>
        </div>
        <div className="card">
          <ActionForm action={addSessionAction}>
            <div className="field">
              <label htmlFor="student_id">Student</label>
              <select id="student_id" name="student_id" defaultValue={preselected} required>
                <option value="" disabled>Choose a student</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>{s.last_name}, {s.first_name}</option>
                ))}
              </select>
            </div>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="time_in">Signed in</label>
                <input id="time_in" name="time_in" type="datetime-local" required />
              </div>
              <div className="field">
                <label htmlFor="time_out">Signed out</label>
                <input id="time_out" name="time_out" type="datetime-local" />
              </div>
            </div>
            <div className="field">
              <label htmlFor="notes">Notes</label>
              <textarea id="notes" name="notes" rows={2} placeholder="e.g. Forgot to sign in, confirmed by Mr. Hassan" />
            </div>
            <div><button className="btn primary" type="submit">Add session</button></div>
          </ActionForm>
        </div>
      </main>
    </>
  );
}
