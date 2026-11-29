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

/**
 * The (up to) 10 digits of a US number, without the country code.
 * "+1 (214) 555-0123" -> "2145550123"; a leading 1 is only dropped when there are 11 digits.
 */
export function nationalDigits(input) {
  let d = String(input ?? "").replace(/\D/g, "");
  if (d.length === 11 && d.startsWith("1")) d = d.slice(1);
  return d.slice(0, 10);
}

/**
 * Formats however much of a number has been typed so far:
 * "9" -> "(9", "21455" -> "(214) 55", "2145550123" -> "(214) 555-0123".
 */
export function formatPartialPhone(digits) {
  const d = String(digits ?? "").replace(/\D/g, "").slice(0, 10);
  if (d.length === 0) return "";
  if (d.length <= 3) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

/** "+13125550123" -> "(312) 555-0123". Never shows the +1. */
export function formatPhone(phone) {
  const d = nationalDigits(phone);
  return d.length === 10 ? formatPartialPhone(d) : (phone ?? "");
}

/** "+13125550123" -> "•••• 0123" for places where the full number isn't needed. */
export function maskPhone(phone) {
  return `•••• ${lastFour(phone)}`;
}
