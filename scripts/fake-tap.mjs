// Makes the link an NTAG 424 DNA tag would open, so you can try tag sign-in without a
// tag (or check the server's keys). Uses NFC_META_KEY / NFC_FILE_KEY from the
// environment, or the all-zero keys brand-new tags have.
//
//   node scripts/fake-tap.mjs in 5            sign-in tag, tap number 5
//   node scripts/fake-tap.mjs out 12 04AABBCCDDEEFF https://itkan-hours.netlify.app
//
// Each tap number works once; use a higher one for the next try.

import { makeSunMessage, parseKey } from "../lib/sdm.js";

const [action = "in", counter = "1", uid = action === "out" ? "04000000000002" : "04000000000001", site = "http://localhost:3000"] =
  process.argv.slice(2);
const keys = {
  meta: parseKey(process.env.NFC_META_KEY || "0".repeat(32)),
  file: parseKey(process.env.NFC_FILE_KEY || "0".repeat(32)),
};
if (!keys.meta || !keys.file) throw new Error("NFC_META_KEY and NFC_FILE_KEY must be 32 hex digits.");
const { picc_data, cmac } = makeSunMessage(keys, uid, Number(counter));
console.log(`${site}/tap/${action}?picc_data=${picc_data}&cmac=${cmac}`);
