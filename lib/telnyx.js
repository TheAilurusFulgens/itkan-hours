// Telnyx SMS: verifying incoming webhooks and sending replies.
// Kept in one file so the rest of the app doesn't care which SMS provider we use.

import { createPublicKey, verify } from "node:crypto";
import { config } from "./config";

const SIGNATURE_TOLERANCE_SECONDS = 300;
// Turns a raw 32-byte Ed25519 public key into the DER format Node's crypto expects.
const ED25519_SPKI_PREFIX = Buffer.from("302a300506032b6570032100", "hex");

/**
 * True if the request really came from Telnyx. Telnyx signs `${timestamp}|${body}` with
 * its private key; we check that signature against the public key from the Telnyx portal.
 * Without this check, anyone who found the URL could fake a mentor's "sign out" text.
 */
export function verifyTelnyxWebhook(rawBody, headers) {
  // Dev mode skips the check for local testing only; it's ignored on Netlify so a
  // leftover SMS_DEV_MODE=true can't let anyone fake a mentor's text.
  if (config.smsDevMode && !process.env.NETLIFY) return true;
  const signature = headers.get("telnyx-signature-ed25519");
  const timestamp = headers.get("telnyx-timestamp");
  if (!signature || !timestamp || !config.telnyx.publicKey) return false;

  const age = Math.abs(Date.now() / 1000 - Number(timestamp));
  if (!Number.isFinite(age) || age > SIGNATURE_TOLERANCE_SECONDS) return false; // stops replayed requests

  try {
    const key = createPublicKey({
      key: Buffer.concat([ED25519_SPKI_PREFIX, Buffer.from(config.telnyx.publicKey, "base64")]),
      format: "der",
      type: "spki",
    });
    return verify(null, Buffer.from(`${timestamp}|${rawBody}`), key, Buffer.from(signature, "base64"));
  } catch {
    return false;
  }
}

/** Sends one text from the team number. */
export async function sendSms(to, text) {
  if (config.smsDevMode) {
    console.log(`[SMS_DEV_MODE] to ${to}: ${text}`);
    return;
  }
  const res = await fetch("https://api.telnyx.com/v2/messages", {
    method: "POST",
    headers: { Authorization: `Bearer ${config.telnyx.apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: config.telnyx.phoneNumber, to, text }),
  });
  if (!res.ok) {
    console.error(`Telnyx send failed (${res.status}):`, await res.text());
  }
}
