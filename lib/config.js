// Team-wide settings, read from environment variables (see .env.example).

export const config = {
  teamName: "ITKAN Robotics",
  siteTitle: "ITKAN Hours",
  timeZone: process.env.TEAM_TIME_ZONE || "America/Chicago",
  seasonStart: process.env.SEASON_START || null, // "YYYY-MM-DD" or null for all time
  autoSignoutPenaltyHours: Number(process.env.AUTO_SIGNOUT_PENALTY_HOURS ?? 2),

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
