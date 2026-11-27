"use server";

import { revalidatePath } from "next/cache";
import { getKioskDevice } from "@/lib/kiosk";
import { signInByCode } from "@/lib/labSessions";
import { formatTime } from "@/lib/time";

export async function kioskSignInAction(_prev, formData) {
  if (!(await getKioskDevice())) {
    return { error: "This device isn't set up as the lab kiosk. Ask a mentor." };
  }
  const result = await signInByCode(formData.get("code"));
  if (!result.ok) return { error: result.error, at: Date.now() };
  revalidatePath("/");
  return {
    message: `Welcome, ${result.student.first_name}! Signed in at ${formatTime(Date.now())}.`,
    at: Date.now(), // makes every result unique so the screen re-shows the message
  };
}
