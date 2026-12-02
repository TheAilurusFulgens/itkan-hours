"use server";

import { revalidatePath } from "next/cache";
import { checkAtLab, readLocation } from "@/lib/geofence";
import { getKioskDevice } from "@/lib/kiosk";
import { signInByCode } from "@/lib/labSessions";
import { formatTime } from "@/lib/time";

export async function kioskSignInAction(_prev, formData) {
  // The approved lab kiosk always works. Any other device (a student's own phone)
  // has to send a location near the lab.
  if (!(await getKioskDevice())) {
    const where = checkAtLab(readLocation(formData));
    if (!where.ok) return { error: where.error, at: Date.now() };
  }
  const result = await signInByCode(formData.get("code"));
  if (!result.ok) return { error: result.error, at: Date.now() };
  revalidatePath("/");
  return {
    message: `Welcome, ${result.student.first_name}! Signed in at ${formatTime(Date.now())}.`,
    at: Date.now(), // makes every result unique so the screen re-shows the message
  };
}
