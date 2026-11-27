// Telnyx sends every text to the team number here (set this URL as the
// messaging profile's inbound webhook: https://<your-site>/api/sms).

import { handleMentorText } from "@/lib/smsCommands";
import { sendSms, verifyTelnyxWebhook } from "@/lib/telnyx";

export const dynamic = "force-dynamic";

export async function POST(request) {
  const rawBody = await request.text(); // must be the exact bytes Telnyx signed
  if (!verifyTelnyxWebhook(rawBody, request.headers)) {
    return new Response("Invalid signature", { status: 401 });
  }

  let event;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return new Response("Bad JSON", { status: 400 });
  }

  // Telnyx also sends delivery receipts for our own replies; only act on incoming texts.
  const payload = event?.data?.payload;
  if (event?.data?.event_type !== "message.received" || payload?.direction !== "inbound") {
    return Response.json({ ignored: true });
  }

  const from = payload.from?.phone_number;
  const reply = await handleMentorText(from, payload.text);
  if (reply) await sendSms(from, reply);
  return Response.json({ ok: true });
}
