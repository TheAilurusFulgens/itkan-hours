import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteSessionAction, updateSessionAction } from "@/app/actions/mentor";
import ActionForm from "@/components/ActionForm";
import ConfirmButton from "@/components/ConfirmButton";
import Nav from "@/components/Nav";
import { requireMentor } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { formatDate, toLocalInput } from "@/lib/time";

export const dynamic = "force-dynamic";
export const metadata = { title: "Edit session · ITKAN Hours" };

export default async function EditSessionPage({ params }) {
  await requireMentor();
  const rawId = (await params).id;
  const sessionId = /^\d{1,9}$/.test(rawId) ? Number(rawId) : null;
  const s = sessionId
    ? await queryOne(
        `SELECT ls.*, st.first_name, st.last_name FROM lab_sessions ls JOIN students st ON st.id = ls.student_id WHERE ls.id = ?`,
        [sessionId]
      )
    : null;
  if (!s) notFound();

  return (
    <>
      <Nav />
      <main className="page narrow">
        <Link href={`/students/${s.student_id}`}>← {s.first_name} {s.last_name}</Link>
        <h1>Edit session · {formatDate(s.time_in)}</h1>
        {s.signout_method === "auto" && (
          <div className="alert warn">This student wasn't signed out, so the system signed them out automatically. Fix the sign-out time if you know it.</div>
        )}
        <div className="card">
          <ActionForm action={updateSessionAction}>
            <input type="hidden" name="id" value={s.id} />
            <div className="form-grid">
              <div className="field">
                <label htmlFor="time_in">Signed in</label>
                <input id="time_in" name="time_in" type="datetime-local" defaultValue={toLocalInput(s.time_in)} required />
              </div>
              <div className="field">
                <label htmlFor="time_out">Signed out <span className="hint">(empty = still in lab)</span></label>
                <input id="time_out" name="time_out" type="datetime-local" defaultValue={toLocalInput(s.time_out)} />
              </div>
            </div>
            <div className="field">
              <label htmlFor="notes">Notes</label>
              <textarea id="notes" name="notes" rows={3} defaultValue={s.notes ?? ""} />
            </div>
            <label className="checkbox">
              <input type="checkbox" name="excluded" defaultChecked={!!s.excluded} />
              Don't count these hours
            </label>
            <div><button className="btn primary" type="submit">Save</button></div>
          </ActionForm>
        </div>
        <form action={deleteSessionAction}>
          <input type="hidden" name="id" value={s.id} />
          <ConfirmButton message="Delete this session? This can't be undone." className="btn danger small">Delete session</ConfirmButton>
        </form>
      </main>
    </>
  );
}
