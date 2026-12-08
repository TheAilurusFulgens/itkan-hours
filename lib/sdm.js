// Checks the one-time code an NTAG 424 DNA tag adds to its link on every tap
// ("Secure Unique NFC" / Secure Dynamic Messaging, NXP application note AN12196).
//
// The tag's link looks like:
//   https://itkan-hours.netlify.app/tap/in?picc_data=EF963FF7…&cmac=94EED9EE65337086
//
//   picc_data  16 bytes, AES-encrypted: the tag's 7-byte unique ID (UID) and a 3-byte
//              counter that goes up by one on every tap.
//   cmac       8-byte signature over that tap, made with a key stored inside the tag.
//
// Only a tag holding our keys can make a signature that checks out, and because the
// counter is inside the signature, an old link (a screenshot, a text) can't be reused:
// we remember the highest counter seen for each tag and refuse anything not higher.

import { createCipheriv, createDecipheriv } from "node:crypto";

const ZERO_IV = Buffer.alloc(16);

function aesEcb(key, block) {
  const c = createCipheriv("aes-128-ecb", key, null);
  c.setAutoPadding(false);
  return Buffer.concat([c.update(block), c.final()]);
}

// ── AES-CMAC (RFC 4493). Node's crypto has AES but not CMAC. ──

function shiftLeft(buf) {
  const out = Buffer.alloc(16);
  for (let i = 0; i < 16; i++) out[i] = ((buf[i] << 1) | (i < 15 ? buf[i + 1] >> 7 : 0)) & 0xff;
  return out;
}

function subkeys(key) {
  const L = aesEcb(key, Buffer.alloc(16));
  const K1 = shiftLeft(L);
  if (L[0] & 0x80) K1[15] ^= 0x87;
  const K2 = shiftLeft(K1);
  if (K1[0] & 0x80) K2[15] ^= 0x87;
  return { K1, K2 };
}

/** AES-128-CMAC of `message` (a Buffer). Returns 16 bytes. */
export function aesCmac(key, message) {
  const { K1, K2 } = subkeys(key);
  const blocks = Math.max(1, Math.ceil(message.length / 16));
  const complete = message.length > 0 && message.length % 16 === 0;

  const last = Buffer.alloc(16);
  message.copy(last, 0, (blocks - 1) * 16);
  if (!complete) last[message.length - (blocks - 1) * 16] = 0x80; // pad: 1 bit then zeros
  const sub = complete ? K1 : K2;
  for (let i = 0; i < 16; i++) last[i] ^= sub[i];

  let x = Buffer.alloc(16);
  for (let b = 0; b < blocks; b++) {
    const block = b === blocks - 1 ? last : message.subarray(b * 16, b * 16 + 16);
    const y = Buffer.alloc(16);
    for (let i = 0; i < 16; i++) y[i] = x[i] ^ block[i];
    x = aesEcb(key, y);
  }
  return x;
}

// ── NTAG 424 DNA SUN message ──

/** Parses a 32-hex-digit key. Returns a 16-byte Buffer or null. */
export function parseKey(hex) {
  const clean = String(hex ?? "").trim();
  return /^[0-9a-fA-F]{32}$/.test(clean) ? Buffer.from(clean, "hex") : null;
}

/** Decrypts picc_data. Returns { uid, counter } or null if it doesn't decode. */
export function decryptPiccData(metaKey, piccHex) {
  if (!/^[0-9a-fA-F]{32}$/.test(piccHex ?? "")) return null;
  const d = createDecipheriv("aes-128-cbc", metaKey, ZERO_IV);
  d.setAutoPadding(false);
  const plain = Buffer.concat([d.update(Buffer.from(piccHex, "hex")), d.final()]);

  // First byte says what's inside: bit 7 = UID included, bit 6 = counter included,
  // low 4 bits = UID length (always 7 on this tag).
  const tag = plain[0];
  const hasUid = (tag & 0x80) !== 0;
  const hasCounter = (tag & 0x40) !== 0;
  const uidLength = tag & 0x0f;
  if (!hasUid || !hasCounter || uidLength !== 7) return null; // wrong key, or tag set up without UID + counter

  const uid = plain.subarray(1, 8);
  const counterBytes = plain.subarray(8, 11); // little-endian
  const counter = counterBytes[0] | (counterBytes[1] << 8) | (counterBytes[2] << 16);
  return { uid: uid.toString("hex").toUpperCase(), counter, uidBytes: uid, counterBytes };
}

/** The 8-byte signature the tag should have produced, as 16 uppercase hex digits. */
export function expectedCmac(fileKey, uidBytes, counterBytes, macInput = Buffer.alloc(0)) {
  // Session key for this one tap, derived from the tag's key, its UID and the counter.
  const sv2 = Buffer.concat([Buffer.from("3CC300010080", "hex"), uidBytes, counterBytes]);
  const sessionKey = aesCmac(fileKey, sv2);
  const full = aesCmac(sessionKey, macInput);
  // The tag sends every other byte (bytes 1, 3, 5, … 15) of the 16-byte CMAC.
  const short = Buffer.alloc(8);
  for (let i = 0; i < 8; i++) short[i] = full[i * 2 + 1];
  return short.toString("hex").toUpperCase();
}

/**
 * Checks a tap. `params` holds picc_data and cmac from the link; `keys` holds the two
 * 16-byte keys. Returns { ok: true, uid, counter } or { ok: false, reason }.
 *
 * The signature can cover nothing (the usual setup) or the text in the link from the
 * start of picc_data up to and including "&cmac=" (TagWriter's default offsets). We
 * accept either so the tag works however its "MAC input offset" was set.
 */
export function verifySunMessage(params, keys) {
  const picc = String(params.picc_data ?? "");
  const cmac = String(params.cmac ?? "").toUpperCase();
  if (!picc || !cmac) return { ok: false, reason: "missing" };
  if (!/^[0-9A-F]{16}$/.test(cmac)) return { ok: false, reason: "malformed" };

  const data = decryptPiccData(keys.meta, picc);
  if (!data) return { ok: false, reason: "undecryptable" };

  const inputs = [Buffer.alloc(0), Buffer.from(`${picc}&cmac=`, "ascii")];
  const good = inputs.some((input) => timingSafeEqualHex(expectedCmac(keys.file, data.uidBytes, data.counterBytes, input), cmac));
  if (!good) return { ok: false, reason: "bad-signature", uid: data.uid };

  return { ok: true, uid: data.uid, counter: data.counter };
}

/**
 * Like verifySunMessage, but reads picc_data and cmac straight from the link's raw query
 * string and forgives a tag whose offsets were set one character off in TagWriter (the
 * tag's code then overwrites the "=" or starts one character late, so the normal
 * ?picc_data=…&cmac=… parsing fails with "missing" or "malformed").
 *
 * It tries each 32-digit window of the hex after "picc_data" and each 16-digit window of
 * the hex after "cmac" (at most 3 × 3), and accepts one only if its signature checks out.
 * A forger gains nothing: each guess still has to match a 64-bit signature.
 */
export function verifyTapQuery(rawQuery, keys) {
  const query = String(rawQuery ?? "").slice(0, 300);
  const picc = hexWindows(query, "picc_data", 32);
  const cmac = hexWindows(query, "cmac", 16);
  if (!picc.length || !cmac.length) return { ok: false, reason: picc.length || cmac.length ? "malformed" : "missing" };

  // Report the most telling failure if nothing checks out.
  const rank = { malformed: 0, undecryptable: 1, "bad-signature": 2 };
  let worst = { ok: false, reason: "malformed" };
  for (const p of picc) {
    for (const c of cmac) {
      const result = verifySunMessage({ picc_data: p, cmac: c }, keys);
      if (result.ok) return result;
      if ((rank[result.reason] ?? 0) > (rank[worst.reason] ?? 0)) worst = result;
    }
  }
  return worst;
}

/** Every `length`-digit run of hex right after `name` (with or without "="), up to 2 digits of slack. */
function hexWindows(query, name, length) {
  const match = query.match(new RegExp(`${name}=?([0-9a-fA-F]{${length},${length + 2}})`));
  if (!match) return [];
  const hex = match[1];
  const windows = [];
  for (let i = 0; i + length <= hex.length; i++) windows.push(hex.slice(i, i + length));
  return windows;
}

function timingSafeEqualHex(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Makes the picc_data and cmac a tag would produce. Used by tests and by
 * scripts/fake-tap.mjs to try the site without a real tag.
 */
export function makeSunMessage(keys, uidHex, counter) {
  const uidBytes = Buffer.from(uidHex, "hex");
  const counterBytes = Buffer.from([counter & 0xff, (counter >> 8) & 0xff, (counter >> 16) & 0xff]);
  const plain = Buffer.alloc(16);
  plain[0] = 0xc7; // UID + counter included, UID length 7
  uidBytes.copy(plain, 1);
  counterBytes.copy(plain, 8);
  const c = createCipheriv("aes-128-cbc", keys.meta, ZERO_IV);
  c.setAutoPadding(false);
  const picc_data = Buffer.concat([c.update(plain), c.final()]).toString("hex").toUpperCase();
  return { picc_data, cmac: expectedCmac(keys.file, uidBytes, counterBytes) };
}
