import { createHash, randomBytes } from "node:crypto";

/** A long random token for a cookie. */
export function newToken() {
  return randomBytes(32).toString("base64url");
}

/** What we store in the database instead of the token itself. */
export function hashToken(token) {
  return createHash("sha256").update(String(token)).digest("hex");
}
