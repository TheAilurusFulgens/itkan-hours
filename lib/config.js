// Team-wide settings, read from environment variables (see .env.example).

export const config = {
  teamName: "ITKAN Robotics",
  siteTitle: "ITKAN Hours",
  timeZone: process.env.TEAM_TIME_ZONE || "America/Chicago",
  seasonStart: process.env.SEASON_START || null, // "YYYY-MM-DD" or null for all time
  autoSignoutPenaltyHours: Number(process.env.AUTO_SIGNOUT_PENALTY_HOURS ?? 2),

  // The lab (1701 10th St, Plano). Students can sign in from their own phone within
  // radiusMeters of this point. 150 m covers the building and parking lot.
  lab: {
    lat: Number(process.env.LAB_LAT || 33.01288),
    lng: Number(process.env.LAB_LNG || -96.6889),
    radiusMeters: Number(process.env.LAB_RADIUS_METERS || 150),
    // Reject locations fuzzier than this (phones indoors are usually 10-65 m).
    maxAccuracyMeters: Number(process.env.LAB_MAX_ACCURACY_METERS || 300),
  },

  // NTAG 424 DNA tags on the lab wall (see TAGS.md). Both keys are 32 hex digits and
  // must match the keys inside the tags. Brand-new tags use all zeros.
  nfc: {
    metaKey: process.env.NFC_META_KEY || "00000000000000000000000000000000",
    fileKey: process.env.NFC_FILE_KEY || "00000000000000000000000000000000",
    // How long a student has to finish a tap (e.g. type their code the first time).
    tapMinutes: Number(process.env.NFC_TAP_MINUTES || 10),
  },

  // A session longer than this is flagged in "Needs review" on the mentor dashboard.
  suspectSessionHours: 12,

  // Mentor logins
  sessionDays: 30,
  maxFailedLogins: 5,
  lockoutMinutes: 15,

  telnyx: {
    apiKey: process.env.TELNYX_API_KEY || "",
    publicKey: process.env.TELNYX_PUBLIC_KEY || "",
    phoneNumber: process.env.TELNYX_PHONE_NUMBER || "",
  },
  smsDevMode: process.env.SMS_DEV_MODE === "true",
  cronSecret: process.env.CRON_SECRET || "",
};
