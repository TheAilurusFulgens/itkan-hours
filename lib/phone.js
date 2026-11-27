// Phone number helpers. Everything is stored in E.164 (+1XXXXXXXXXX) so that
// numbers typed as "(312) 555-0123", "312.555.0123" or "+1 312 555 0123" all match.

/** Returns "+1XXXXXXXXXX" for a US/Canada number, or null if it isn't one. */
export function normalizePhone(input) {
  const digits = String(input ?? "").replace(/\D/g, "");
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  return null;
}

/** "+13125550123" -> "0123" */
export function lastFour(phone) {
  return String(phone ?? "").replace(/\D/g, "").slice(-4);
}

/** "+13125550123" -> "(312) 555-0123" */
export function formatPhone(phone) {
  const d = String(phone ?? "").replace(/\D/g, "").slice(-10);
  if (d.length !== 10) return phone ?? "";
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

/** "+13125550123" -> "•••• 0123" for places where the full number isn't needed. */
export function maskPhone(phone) {
  return `•••• ${lastFour(phone)}`;
}
