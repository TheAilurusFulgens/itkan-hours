import { redirect } from "next/navigation";
import { loginAction } from "@/app/actions/auth";
import ActionForm from "@/components/ActionForm";
import Nav from "@/components/Nav";
import { getMentor } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Mentor login · ITKAN Hours" };

export default async function LoginPage({ searchParams }) {
  if (await getMentor()) redirect("/mentor");
  const { changed } = await searchParams;
  return (
    <>
      <Nav />
      <main className="page narrow" style={{ maxWidth: 440 }}>
        <h1>Mentor login</h1>
        {changed && <div className="alert success">Password changed. Log in with your new password.</div>}
        <div className="card">
          <ActionForm action={loginAction}>
            <div className="field">
              <label htmlFor="phone">Phone number</label>
              <input id="phone" name="phone" type="tel" autoComplete="tel" placeholder="(312) 555-0123" required />
            </div>
            <div className="field">
              <label htmlFor="password">Password</label>
              <input id="password" name="password" type="password" autoComplete="current-password" required />
            </div>
            <button className="btn primary" type="submit">Log in</button>
          </ActionForm>
        </div>
        <p className="muted small">Forgot your password? Ask another mentor to set a new one from the Mentors page.</p>
      </main>
    </>
  );
}
