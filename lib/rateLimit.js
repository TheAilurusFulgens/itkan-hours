// Limits on wrong guesses, so nobody can try all 10,000 student codes or keep guessing
// mentor passwords. Failures are counted per network (a hash of the IP address) and,
// for student codes, across the whole site too.
//
// The lab's own kiosk isn't limited (it's at the lab, and students mistype). Phones on
// the lab Wi-Fi share one address, so the per-network limit is set loose enough for
// the odd typo.

import { headers } from "next/headers";
import { execute, queryOne } from "./db";
import { hashToken } from "./tokens";

const MINUTE = 60000;

export const LIMITS = {
  // Student codes from phones (phone sign-in and the first tag tap on a new phone).
  code: [
    { per: "network", max: 15, windowMs: 10 * MINUTE },
    { per: "all", max: 150, windowMs: 60 * MINUTE },
  ],
  // Mentor passwords (each account also locks itself after 5 wrong tries).
  login: [{ per: "network", max: 20, windowMs: 15 * MINUTE }],
};

/** A hash of the caller's IP address. Netlify puts the real one in x-nf-client-connection-ip. */
export async function networkId() {
  const h = await headers();
  const ip = h.get("x-nf-client-connection-ip") || (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  return hashToken(`ip:${ip}`);
}

/** True if this kind of attempt is blocked for now. */
export async function isRateLimited(kind) {
  const net = await networkId();
  for (const rule of LIMITS[kind]) {
    const who = rule.per === "all" ? "all" : net;
    const row = await queryOne(`SELECT COUNT(*)::int AS n FROM failed_attempts WHERE kind = ? AND who = ? AND at > ?`, [
      kind,
      who,
      Date.now() - rule.windowMs,
    ]);
    if (row.n >= rule.max) {
      console.info(`[rate limit] ${kind} blocked (${rule.per})`);
      return true;
    }
  }
  return false;
}

/** Counts one wrong code or password. */
export async function recordFailure(kind) {
  const now = Date.now();
  const net = await networkId();
  const rows = LIMITS[kind].map((rule) => (rule.per === "all" ? "all" : net));
  for (const who of rows) await execute(`INSERT INTO failed_attempts (kind, who, at) VALUES (?, ?, ?)`, [kind, who, now]);
  // Keep the table small: nothing older than a day matters.
  if (Math.random() < 0.05) await execute(`DELETE FROM failed_attempts WHERE at < ?`, [now - 24 * 60 * MINUTE]);
}

export const RATE_LIMITED_CODE = "Too many wrong codes from this network. Wait 10 minutes, or sign in on the lab kiosk.";
export const RATE_LIMITED_LOGIN = "Too many wrong passwords from this network. Wait 15 minutes and try again.";
