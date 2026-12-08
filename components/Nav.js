import Link from "next/link";
import { logoutAction } from "@/app/actions/auth";
import { getMentor } from "@/lib/auth";
import { config } from "@/lib/config";

/** The logo on a white tile, so it reads on light and dark backgrounds. */
export function LogoTile({ className = "logo-tile" }) {
  return (
    <span className={className}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/itkan-logo.png" alt="" />
    </span>
  );
}

/** Top navigation. `current` is "kiosk" | "leaderboard" | "mentor" | "students" | "mentors". */
export default async function Nav({ current }) {
  const mentor = await getMentor();
  const link = (href, key, label) => (
    <Link href={href} aria-current={current === key ? "page" : undefined}>
      {label}
    </Link>
  );
  return (
    <nav className="nav" aria-label="Main">
      <Link href="/" className="brand">
        <LogoTile />
        <span>{config.siteTitle}</span>
      </Link>
      <div className="links">
        {link("/", "kiosk", "Sign in")}
        {link("/leaderboard", "leaderboard", "Leaderboard")}
        {mentor && link("/mentor", "mentor", "Dashboard")}
        {mentor && link("/mentor/students", "students", "Students")}
        {mentor && link("/mentor/mentors", "mentors", "Mentors")}
      </div>
      <div className="right">
        {mentor ? (
          <>
            <Link href="/mentor/password">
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
