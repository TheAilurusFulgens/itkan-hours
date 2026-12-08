// Runs nightly (see netlify/functions/auto-signout.mjs) and closes sessions nobody signed out.
// Protected by CRON_SECRET so random visitors can't trigger it.

import { timingSafeEqual } from "node:crypto";
import { config } from "@/lib/config";
import { autoSignOutForgotten } from "@/lib/labSessions";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const auth = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${config.cronSecret}`);
  if (!config.cronSecret || auth.length !== expected.length || !timingSafeEqual(auth, expected)) {
    return new Response("Unauthorized", { status: 401 });
  }
  const signedOut = await autoSignOutForgotten();
  return Response.json({ signedOut });
}
