// Runs nightly (see netlify/functions/auto-signout.mjs) and closes sessions nobody signed out.
// Protected by CRON_SECRET so random visitors can't trigger it.

import { config } from "@/lib/config";
import { autoSignOutForgotten } from "@/lib/labSessions";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const auth = request.headers.get("authorization");
  if (!config.cronSecret || auth !== `Bearer ${config.cronSecret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const signedOut = await autoSignOutForgotten();
  return Response.json({ signedOut });
}
