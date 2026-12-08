"use server";

import { redirect } from "next/navigation";
import { endAllSessionsFor, hashPassword, logIn, logOut, MIN_PASSWORD_LENGTH, requireMentor } from "@/lib/auth";
import { execute, queryOne } from "@/lib/db";
import { isRateLimited, RATE_LIMITED_LOGIN, recordFailure } from "@/lib/rateLimit";
import bcrypt from "bcryptjs";

export async function loginAction(_prev, formData) {
  if (await isRateLimited("login")) return { error: RATE_LIMITED_LOGIN };
  const result = await logIn(formData.get("phone"), formData.get("password"));
  if (!result.ok) {
    await recordFailure("login");
    return { error: result.error };
  }
  redirect("/mentor");
}

export async function logoutAction() {
  await logOut();
  redirect("/");
}

export async function changePasswordAction(_prev, formData) {
  const mentor = await requireMentor();
  const current = String(formData.get("current") ?? "");
  const next = String(formData.get("next") ?? "");
  const confirm = String(formData.get("confirm") ?? "");

  const row = await queryOne(`SELECT password_hash FROM mentors WHERE id = ?`, [mentor.id]);
  if (!(await bcrypt.compare(current, row.password_hash))) return { error: "Your current password is wrong." };
  if (next.length < MIN_PASSWORD_LENGTH) return { error: `Use at least ${MIN_PASSWORD_LENGTH} characters.` };
  if (next !== confirm) return { error: "The new passwords don't match." };

  await execute(`UPDATE mentors SET password_hash = ? WHERE id = ?`, [await hashPassword(next), mentor.id]);
  await endAllSessionsFor(mentor.id); // logs out other devices too
  redirect("/login?changed=1");
}
