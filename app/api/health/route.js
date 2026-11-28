// GET /api/health: checks the database connection and says what's wrong, in plain words.
// Never returns the URL or password; only what kind of problem it is.

import { queryOne } from "@/lib/db";

export const dynamic = "force-dynamic";

function describeUrlProblem(raw) {
  if (!raw) return "DATABASE_URL is not set in the hosting settings (Netlify → Project configuration → Environment variables), or the site wasn't redeployed after adding it.";
  if (raw.includes("${{")) return "DATABASE_URL still contains Railway's ${{...}} placeholders. Copy the real value: Railway → Postgres → Variables → DATABASE_PUBLIC_URL → eye icon.";
  let url;
  try {
    url = new URL(raw);
  } catch {
    return "DATABASE_URL isn't a valid URL. It should start with postgresql://";
  }
  if (!/^postgres(ql)?:$/.test(url.protocol)) return "DATABASE_URL should start with postgresql://";
  if (url.hostname.endsWith(".railway.internal")) return "DATABASE_URL uses Railway's private address (*.railway.internal). Use DATABASE_PUBLIC_URL (*.proxy.rlwy.net) instead.";
  if (["localhost", "127.0.0.1"].includes(url.hostname) && process.env.NETLIFY) return "DATABASE_URL points at localhost. On Netlify it must be Railway's DATABASE_PUBLIC_URL.";
  return null;
}

export async function GET() {
  const urlProblem = describeUrlProblem(process.env.DATABASE_URL);
  if (urlProblem) return Response.json({ database: "not configured", fix: urlProblem }, { status: 500 });
  try {
    await queryOne("SELECT 1 AS ok");
    return Response.json({ database: "ok" });
  } catch (err) {
    const hints = {
      ENOTFOUND: "The database host name doesn't exist. Check that Railway's TCP proxy is on and copy DATABASE_PUBLIC_URL again.",
      ECONNREFUSED: "Nothing answered at that address and port. Check the port in DATABASE_PUBLIC_URL and that the Postgres service is running.",
      ETIMEDOUT: "The connection timed out. Check Railway's TCP proxy and that the Postgres service is running.",
      "28P01": "The database rejected the password. Copy DATABASE_PUBLIC_URL again (the password may have changed).",
      "3D000": "The database name at the end of the URL doesn't exist. It's usually /railway.",
    };
    return Response.json(
      { database: "error", code: err.code ?? null, fix: hints[err.code] ?? "Unexpected error; check Netlify → Logs → Functions." },
      { status: 500 }
    );
  }
}
