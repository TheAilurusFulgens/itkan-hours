// The link written on the lab's NFC tag: /tap/in?picc_data=…&cmac=… (toggles sign in/out).
// /tap/out?… always signs out, for a second tag if the lab ever wants one.
// Checks the tap, then sends the phone to /tap, which shows the result (or asks for the
// student's code the first time). The tap's token goes in a cookie, never in the
// address bar, so there's no link to forward.

import { NextResponse } from "next/server";
import { browserLabel, DEVICE_COOKIE, startTap, TAP_COOKIE, TAP_COOKIE_OPTIONS } from "@/lib/nfc";

export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
  const { action } = await params;
  if (action !== "in" && action !== "out") return new NextResponse("Not found", { status: 404 });

  const url = new URL(request.url);
  const result = await startTap({
    action,
    query: url.search, // raw, so a tag whose offsets are one character off still reads (see verifyTapQuery)
    browser: browserLabel(request.headers.get("user-agent") ?? ""),
    deviceToken: request.cookies.get(DEVICE_COOKIE)?.value,
  });

  const target = new URL("/tap", url);
  // Only a short reason code goes in the address, never text, so nobody can make our
  // page show a message of their choosing.
  if (result.reason) target.searchParams.set("error", result.reason);
  const response = NextResponse.redirect(target, 303);
  // Don't let a browser or proxy keep a copy of a one-time link's response.
  response.headers.set("Cache-Control", "no-store");
  if (result.token) response.cookies.set(TAP_COOKIE, result.token, TAP_COOKIE_OPTIONS());
  else response.cookies.delete(TAP_COOKIE);
  return response;
}
