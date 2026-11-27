import Link from "next/link";
import { logoutAction } from "@/app/actions/auth";
import { getMentor } from "@/lib/auth";
import { config } from "@/lib/config";

/** Top navigation. `current` is "leaderboard" | "mentor" | "students" | "mentors". */
export default async function Nav({ current }) {
  const mentor = await getMentor();
  const link = (href, key, label) => (
    <Link href={href} className="link" aria-current={current === key ? "page" : undefined}>
      {label}
    </Link>
  );
  return (
    <nav className="nav" aria-label="Main">
      <Link href="/" className="brand">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/itkan-logo.png" alt="" />
        <span>{config.siteTitle}</span>
      </Link>
      {link("/", "kiosk", "Sign in")}
      {link("/leaderboard", "leaderboard", "Leaderboard")}
      {mentor && link("/mentor", "mentor", "Dashboard")}
      {mentor && link("/mentor/students", "students", "Students")}
      {mentor && link("/mentor/mentors", "mentors", "Mentors")}
      <div className="right">
        {mentor ? (
          <>
            <Link href="/mentor/password" className="muted small">
              {mentor.first_name} {mentor.last_name}
            </Link>
            <form action={logoutAction}>
              <button className="btn small" type="submit">Log out</button>
            </form>
          </>
        ) : (
          <Link href="/login" className="btn small">Mentor login</Link>
        )}
      </div>
    </nav>
  );
}
