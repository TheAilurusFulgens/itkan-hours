"use server";

// The /tap page's buttons: "type your code" (first tap on a new phone), "Sign out"
// (after checking "I have cleaned my area") and "this isn't my phone" (unlink).

import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { execute } from "@/lib/db";
import { findActiveStudentByCode } from "@/lib/labSessions";
import {
  browserLabel,
  confirmTapSignOut,
  DEVICE_COOKIE,
  DEVICE_COOKIE_OPTIONS,
  finishTap,
  getTap,
  linkDevice,
  MAX_CODE_ATTEMPTS,
  TAP_COOKIE,
  unlinkDevice,
} from "@/lib/nfc";
import { isRateLimited, RATE_LIMITED_CODE, recordFailure } from "@/lib/rateLimit";
import { hashToken } from "@/lib/tokens";

export async function tapCodeAction(_prev, formData) {
  const store = await cookies();
  const tap = await getTap(store.get(TAP_COOKIE)?.value);
  if (!tap) return { error: "Tap the tag with your phone first." };
  if (tap.status === "expired") redirect("/tap"); // the page explains it
  if (tap.status !== "pending") redirect("/tap");

  if (await isRateLimited("code")) return { error: RATE_LIMITED_CODE };
  const student = await findActiveStudentByCode(formData.get("code"));
  if (!student) {
    await recordFailure("code");
    const attempts = tap.attempts + 1;
    if (attempts >= MAX_CODE_ATTEMPTS) {
      await execute(`UPDATE nfc_taps SET attempts = ?, status = 'refused', result = 'too many wrong codes' WHERE id = ?`, [attempts, tap.id]);
      redirect("/tap");
    }
    await execute(`UPDATE nfc_taps SET attempts = ? WHERE id = ?`, [attempts, tap.id]);
    return { error: "We couldn't find that code. Check the last 4 digits of your phone number." };
  }

  // Remember this phone so the next tap needs no code.
  const ua = (await headers()).get("user-agent") ?? "";
  const deviceToken = await linkDevice(student.id, browserLabel(ua));
  store.set(DEVICE_COOKIE, deviceToken, DEVICE_COOKIE_OPTIONS());

  await finishTap(tap, student, hashToken(deviceToken));
  revalidatePath("/", "layout");
  redirect("/tap");
}

export async function tapSignOutAction(_prev, formData) {
  if (formData.get("cleaned") !== "yes") return { error: "Check the box once your area is clean." };
  const store = await cookies();
  const tap = await getTap(store.get(TAP_COOKIE)?.value);
  // Timed out, already signed out, or no tap: the page explains which.
  if (tap?.status !== "confirm") redirect("/tap");
  await confirmTapSignOut(tap);
  revalidatePath("/", "layout");
  redirect("/tap");
}

export async function forgetPhoneAction() {
  const store = await cookies();
  await unlinkDevice(store.get(DEVICE_COOKIE)?.value);
  store.delete(DEVICE_COOKIE);
  store.delete(TAP_COOKIE);
  redirect("/tap?forgot=1");
}
