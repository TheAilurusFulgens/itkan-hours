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
- **The kiosk only works on devices a mentor has approved**, so nobody can sign in from home.

## Run it on your computer

You need [Node.js](https://nodejs.org) 22.12 or newer.

```bash
npm install
cp .env.example .env.local      # then set SMS_DEV_MODE=true for local testing
npm run seed-dev                # optional: demo students, sessions and a demo mentor
npm run dev
```

Open http://localhost:3000. The demo mentor's login is at the top of
`scripts/seed-dev.mjs`. To start with an empty database instead, skip `seed-dev` and run
`npm run create-mentor` to make your own account.

The local database is the file `itkan-hours.db`. Delete it to start over.

**Testing texts locally:** with `SMS_DEV_MODE=true`, you can fake an incoming text from a
mentor. Replies are printed in the terminal instead of being sent.

```bash
curl -X POST localhost:3000/api/sms -H 'Content-Type: application/json' \
  -d '{"data":{"event_type":"message.received","payload":{"direction":"inbound","from":{"phone_number":"+15550100001"},"text":"WHO"}}}'
```

## Put it online

See **[DEPLOY.md](DEPLOY.md)** for step-by-step instructions for hosting (Vercel), the
database (Turso) and the team phone number (Telnyx).

## Where things are

| Path | What it does |
|---|---|
| `app/page.js`, `components/Kiosk.js` | Lab kiosk |
| `app/leaderboard/`, `app/students/[id]/` | Public leaderboard and student pages |
| `app/mentor/…` | Mentor dashboard, students, mentors, session editing, CSV export |
| `app/actions/` | Server actions (everything a form submits) |
| `app/api/sms/` | Telnyx webhook |
| `app/api/cron/auto-signout/` | Nightly auto sign-out |
| `lib/db.js` | Database tables |
| `lib/labSessions.js` | Signing in and out |
| `lib/hours.js` | Leaderboard and hour totals |
| `lib/smsCommands.js`, `lib/telnyx.js` | Text commands, and Telnyx sending and verification |
| `lib/autoSignout.js` | The team's rule for forgotten sign-outs |
| `lib/auth.js`, `lib/kiosk.js` | Mentor login and approving kiosk devices |
