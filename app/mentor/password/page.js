import { changePasswordAction } from "@/app/actions/auth";
import ActionForm from "@/components/ActionForm";
import Nav from "@/components/Nav";
import { MIN_PASSWORD_LENGTH, requireMentor } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Change password · ITKAN Hours" };

export default async function PasswordPage() {
  await requireMentor();
  return (
    <>
      <Nav />
      <main className="page narrow" style={{ maxWidth: 440 }}>
        <h1>Change your password</h1>
        <div className="card">
          <ActionForm action={changePasswordAction}>
            <div className="field">
              <label htmlFor="current">Current password</label>
              <input id="current" name="current" type="password" autoComplete="current-password" required />
            </div>
            <div className="field">
              <label htmlFor="next">New password</label>
              <input id="next" name="next" type="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} required />
              <span className="hint">At least {MIN_PASSWORD_LENGTH} characters.</span>
            </div>
            <div className="field">
              <label htmlFor="confirm">New password again</label>
              <input id="confirm" name="confirm" type="password" autoComplete="new-password" required />
            </div>
            <button className="btn primary" type="submit">Change password</button>
          </ActionForm>
        </div>
        <p className="muted small">This logs you out on every device.</p>
      </main>
    </>
  );
}
