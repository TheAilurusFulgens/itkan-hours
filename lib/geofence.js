// "Is this phone at the lab?" Students can sign in from their own phone when the
// location their browser reports is close enough to the lab.
//
// The browser reports a point plus an accuracy circle (in meters). We accept it when
// the point is within the lab radius AND the accuracy is good enough that the point
// means something. A phone that only knows "somewhere in Plano" (accuracy 5 km) could
// be anywhere, so it's turned away with a hint to turn on precise location.
//
// Note: the location comes from the student's browser, so a determined student with
// developer tools could fake it. This stops casual "sign in from home", not a hacker.

import { config } from "./config.js";

const EARTH_RADIUS_M = 6371008.8;
const toRad = (deg) => (deg * Math.PI) / 180;

/** Great-circle distance in meters between two { lat, lng } points (haversine). */
export function distanceMeters(a, b) {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Reads lat/lng/accuracy sent by the sign-in form. Returns null if missing or nonsense. */
export function readLocation(formData) {
  const lat = Number(formData.get("lat"));
  const lng = Number(formData.get("lng"));
  const accuracy = Number(formData.get("accuracy"));
  if (![lat, lng, accuracy].every(Number.isFinite)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180 || accuracy < 0) return null;
  return { lat, lng, accuracy };
}

/**
 * Phones indoors often report a point that drifts 50-100 m from where they really are,
 * with an accuracy circle to match. We give up to this much of that circle as slack,
 * so a student inside the building isn't turned away because the dot landed across
 * the street. (Capped, so a fuzzy 3 km location can't stretch the fence to 3 km.)
 */
const MAX_ACCURACY_SLACK_M = 100;

/**
 * Returns { ok: true } or { ok: false, reason, error }.
 * `reason` tells the sign-in page which fix-it steps to show:
 *   "missing"     the browser sent no location
 *   "approximate" the phone only shared a rough location (Precise Location is off)
 *   "far"         the location is clearly not at the lab
 */
export function checkAtLab(location) {
  const { lab } = config;
  if (!location) {
    return { ok: false, reason: "missing", error: "We need your location to sign you in from your phone." };
  }
  if (location.accuracy > lab.maxAccuracyMeters) {
    return {
      ok: false,
      reason: "approximate",
      error: "Your phone only shared an approximate location, so we can't tell if you're at the lab.",
      accuracy: location.accuracy,
    };
  }
  const meters = distanceMeters(location, lab);
  const slack = Math.min(location.accuracy, MAX_ACCURACY_SLACK_M);
  if (meters - slack > lab.radiusMeters) {
    const miles = meters / 1609.344;
    return {
      ok: false,
      reason: "far",
      error: `You need to be at the lab to sign in. Your phone says you're about ${
        miles < 0.2 ? `${Math.round(meters)} m` : `${miles.toFixed(1)} miles`
      } away.`,
      meters,
      accuracy: location.accuracy,
    };
  }
  return { ok: true, meters };
}
