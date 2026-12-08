"use server";

import { revalidatePath } from "next/cache";
import { checkAtLab, readLocation } from "@/lib/geofence";
import { getKioskDevice } from "@/lib/kiosk";
import { signInByCode } from "@/lib/labSessions";
import { isRateLimited, RATE_LIMITED_CODE, recordFailure } from "@/lib/rateLimit";
import { formatTime } from "@/lib/time";

export async function kioskSignInAction(_prev, formData) {
  // The approved lab kiosk always works. Any other device (a student's own phone)
  // has to send a location near the lab.
  const kiosk = await getKioskDevice();
  if (!kiosk) {
    if (await isRateLimited("code")) return { error: RATE_LIMITED_CODE, at: Date.now() };
    const where = checkAtLab(readLocation(formData));
    if (!where.ok) {
      // Shows up in the Netlify function log, so mentors can see why phones are being
      // turned away. Distances only; we never log where a student actually is.
      console.info(
        `[phone sign-in] refused: ${where.reason}`,
        where.meters != null ? `distance=${Math.round(where.meters)}m` : "",
        where.accuracy != null ? `accuracy=${Math.round(where.accuracy)}m` : "",
        `browser=${String(formData.get("browser") ?? "").slice(0, 20)}`
      );
      return { error: where.error, reason: where.reason, at: Date.now() };
    }
  }
  const result = await signInByCode(formData.get("code"));
  if (!result.ok) {
    if (result.wrongCode && !kiosk) await recordFailure("code");
    return { error: result.error, at: Date.now() };
  }
  revalidatePath("/");
  return {
    message: `Welcome, ${result.student.first_name}! Signed in at ${formatTime(Date.now())}.`,
    at: Date.now(), // makes every result unique so the screen re-shows the message
  };
}
