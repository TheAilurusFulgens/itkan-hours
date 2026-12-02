// The lab kiosk. A device a mentor has approved signs students in with no location
// check. Any other device has to be at the lab (see geofence.js), so nobody can sign
// in from home to pad their hours. (Cheesy Hours did this with
// an IP address allow-list; a device cookie works on any host and any network.)

import { cookies } from "next/headers";
import { execute, queryOne } from "./db";
import { hashToken, newToken } from "./tokens";

const COOKIE = "itkan_kiosk";

export async function getKioskDevice() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  return queryOne(`SELECT name, created_by, created_at FROM kiosk_devices WHERE token_hash = ?`, [hashToken(token)]);
}

export async function enableKioskOnThisDevice(name, createdBy) {
  const token = newToken();
  await execute(`INSERT INTO kiosk_devices (token_hash, name, created_by, created_at) VALUES (?, ?, ?, ?)`, [
    hashToken(token), name, createdBy, Date.now(),
  ]);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 400 * 86400, // browsers cap cookies at 400 days
  });
}

export async function disableKioskOnThisDevice() {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (token) await execute(`DELETE FROM kiosk_devices WHERE token_hash = ?`, [hashToken(token)]);
  store.delete(COOKIE);
}
