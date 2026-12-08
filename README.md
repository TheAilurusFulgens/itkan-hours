# ITKAN Hours

Lab hours tracking for **ITKAN Robotics**. It's a JavaScript (Next.js) rewrite of the lab
sign-in, sign-out and leaderboard parts of Team 254's
[Cheesy Hours](https://github.com/Team254/cheesy-hours).

## How it works

- **Students sign in** on the lab kiosk with the **last 4 digits of their phone number**.
  They can't sign themselves out.
- **Mentors sign students out** in one of two ways:
  - from the dashboard, or
  - by **texting** the team number. A text can be one code (`4518`), several codes
    (`4518 1177`), `ALL` to sign out everyone, or `WHO` to see who's in the lab.
- **Forgotten sign-outs** are closed by a nightly job and flagged under "Needs review" on
  the dashboard.
- **The leaderboard** ranks students by hours for the season, this month or this week.
- **Mentors log in** with their full phone number and a password. Any mentor can add or
  remove students and other mentors.
- **Students tap their phone on the NFC tag** at the lab: one tap signs them in; the next shows their time and a Sign out button that asks them to confirm they cleaned their area. The first tap on a new phone asks for their 4-digit code once. Every tap's link works once only, and an unfinished tap expires after 10 minutes. Setup: [TAGS.md](TAGS.md).
- **Students sign in on the lab kiosk or their own phone.** The kiosk is a device a mentor approved. A phone only works when its location is within 150 m of the lab (`LAB_RADIUS_METERS`), so nobody can sign in from home.

## Run it on your computer

You need [Node.js](https://nodejs.org) 22.12 or newer and PostgreSQL. On a Mac, install
Postgres with `brew install postgresql@16 && brew services start postgresql@16`.

```bash
npm install
createdb itkan_hours            # an empty local database
cp .env.example .env.local      # then set SMS_DEV_MODE=true for local testing
npm run seed-dev                # optional: demo students, sessions and a demo mentor
npm run dev
```

Open http://localhost:3000. The demo mentor's login is at the top of
`scripts/seed-dev.mjs`. To start with an empty database instead, skip `seed-dev` and run
`npm run create-mentor` to make your own account.

The app creates its tables on first use. To start over:
`dropdb itkan_hours && createdb itkan_hours`.

**Testing texts locally:** with `SMS_DEV_MODE=true`, you can fake an incoming text from a
mentor. Replies are printed in the terminal instead of being sent.

```bash
curl -X POST localhost:3000/api/sms -H 'Content-Type: application/json' \
  -d '{"data":{"event_type":"message.received","payload":{"direction":"inbound","from":{"phone_number":"+15550100001"},"text":"WHO"}}}'
```

## Put it online

See **[DEPLOY.md](DEPLOY.md)** for step-by-step instructions for the website (Netlify), the
database (PostgreSQL on Railway) and the team phone number (Telnyx).

## Where things are

| Path | What it does |
|---|---|
| `app/page.js`, `components/Kiosk.js` | Lab kiosk |
| `app/leaderboard/`, `app/students/[id]/` | Public leaderboard and student pages |
| `app/mentor/…` | Mentor dashboard, students, mentors, session editing, CSV export |
| `app/actions/` | Server actions (everything a form submits) |
| `app/api/sms/` | Telnyx webhook |
| `app/api/cron/auto-signout/`, `netlify/functions/auto-signout.mjs` | Nightly auto sign-out, and the Netlify schedule that triggers it |
| `lib/db.js` | Database tables and the PostgreSQL connection |
| `lib/labSessions.js` | Signing in and out |
| `lib/hours.js` | Leaderboard and hour totals |
| `lib/smsCommands.js`, `lib/telnyx.js` | Text commands, and Telnyx sending and verification |
| `lib/autoSignout.js` | The team's rule for forgotten sign-outs |
| `lib/auth.js`, `lib/kiosk.js` | Mentor login and approving kiosk devices |
| `app/tap/`, `lib/nfc.js`, `lib/sdm.js` | NFC tag sign-in/out, and checking each tap's one-time code |
| `scripts/fake-tap.mjs` | Makes a tag's link so you can test without a tag |
