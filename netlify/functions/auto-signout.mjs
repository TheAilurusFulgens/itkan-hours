// Netlify Scheduled Function: every night, closes lab sessions nobody signed out.
//
// It just calls the app's own /api/cron/auto-signout route with CRON_SECRET, so the
// sign-out logic lives in one place (lib/labSessions.js) and can also be run by hand:
//   curl -H "Authorization: Bearer $CRON_SECRET" https://<your-site>/api/cron/auto-signout
//
// Scheduled functions only run on the live (production) deploy, not on previews.

export default async function autoSignout() {
  const site = process.env.SITE_URL || process.env.URL; // URL is set by Netlify
  const secret = process.env.CRON_SECRET;
  if (!site || !secret) {
    console.error("auto-signout: SITE_URL/URL or CRON_SECRET is missing");
    return new Response("Not configured", { status: 500 });
  }
  const res = await fetch(`${site}/api/cron/auto-signout`, {
    headers: { Authorization: `Bearer ${secret}` },
  });
  const body = await res.text();
  console.log(`auto-signout: ${res.status} ${body}`);
  return new Response(body, { status: res.status });
}

// 10:00 UTC = 4 AM Central (winter) / 5 AM Central (summer). Cron times are always UTC.
// Late on purpose: if this runs while students are still at the lab, it signs them out and
// their tap on the way home signs them back in. Forgotten visits are still only counted
// until 1 AM (lib/autoSignout.js).
export const config = { schedule: "0 10 * * *" };
