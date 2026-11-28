# Putting ITKAN Hours online

| Piece | Service | Cost |
|---|---|---|
| Website (pages, login, kiosk, text webhook, nightly job) | **Netlify** (free plan) | Free |
| Database (PostgreSQL) | **Railway** (Hobby plan) | about $5/month, which includes $5 of usage |
| Team phone number for texting | **Telnyx** | about $1/month for the number, the 10DLC campaign (about $12.25 up front, then $0.75/month), and fractions of a cent per text |

Do the steps in order. **Start Step 0 now**, because phone approval takes days to weeks and
the website doesn't need it. Until it's approved, mentors sign students out from the
dashboard on their phones.

---

## Step 0. Phone number registration (start today)

Telnyx portal → **Messaging → 10DLC**:

- **Brand.** Use your organization if the team has an EIN. Otherwise create a
  **Sole Proprietor** brand: one adult's name and address, plus a code sent to their mobile.
- **Campaign.** Answer the form with:
  - **Description:** "ITKAN Robotics is a high-school FIRST Robotics team. Adult mentors text
    student sign-in codes to this number to sign students out of our lab. The system replies
    with a confirmation such as 'Maryam K. signed out after 3.4 hours.' Only mentors
    registered by team administrators can use the number. We never send marketing messages."
  - **Opt-in:** "Mentors are added by a team administrator and start every conversation by
    texting the number themselves. The system only replies to messages it receives from
    registered mentors."
  - **Sample messages:**
    - "Maryam K. signed out after 3.4 hours."
    - "Signed out 4 students: Zayd H., Sara R., Yusuf A., Omar D."
    - "4518: no student with that code."
  - **Website:** the team website. If you don't have one, use the Netlify address from Step 3.
- **Assign your number to the campaign** once the campaign is approved.

The $10 application fee is non-refundable, so check every answer before you submit.

---

## Step 1. Put the code on GitHub

From the project folder:

```bash
git add -A
```

```bash
git commit -m "ITKAN Hours v1"
```

```bash
git push --set-upstream origin main
```

The secret files are in `.gitignore`, so they won't be uploaded: `.env.local`,
`telnyx_backup.txt` and anything in `.env*.local`.

---

## Step 2. Create the database (Railway)

1. Sign in at **railway.com** with GitHub and choose the **Hobby** plan.
2. **New Project → Deploy PostgreSQL** (or, in an existing project, **+ Create → Database →
   PostgreSQL**).
3. Click the Postgres service → **Variables** tab → copy **`DATABASE_PUBLIC_URL`**. It looks
   like `postgresql://postgres:<password>@<something>.proxy.rlwy.net:<port>/railway`.
   - Use the **public** URL, not `DATABASE_URL`. Railway's `DATABASE_URL` only works inside
     Railway's private network, and Netlify is outside it.
   - **Treat this URL like a password.** It contains the database password.

You don't need to create any tables. The app creates them the first time it connects.

---

## Step 3. Put the website online (Netlify)

1. Sign in at **netlify.com** with GitHub.
2. **Add new project → Import an existing project → GitHub** → pick `itkan-hours`. Netlify
   reads `netlify.toml` and detects Next.js, so leave the build settings as they are.
3. Before deploying (or right after, then redeploy), go to **Project configuration →
   Environment variables** and add these. Leave the scope as **All scopes**, because the
   functions need them too.

| Key | Value |
|---|---|
| `DATABASE_URL` | the **public** Railway URL from Step 2 |
| `TEAM_TIME_ZONE` | `America/Chicago` (or your zone) |
| `SEASON_START` | `2026-09-01` |
| `AUTO_SIGNOUT_PENALTY_HOURS` | `2` |
| `CRON_SECRET` | a long random string (make one below) |
| `SMS_DEV_MODE` | `false` |
| `TELNYX_API_KEY` | from Telnyx (Step 6). Leave it out until then. |
| `TELNYX_PUBLIC_KEY` | from Telnyx (Step 6). Leave it out until then. |
| `TELNYX_PHONE_NUMBER` | your Telnyx number as `+1XXXXXXXXXX` |

To make a random `CRON_SECRET`:

```bash
openssl rand -hex 32
```

4. **Deploy.** When it finishes you'll get an address like `random-name-123.netlify.app`.
   - To get a nicer address, go to **Project configuration → General → Change project name**.
     For example `itkan-hours` gives `itkan-hours.netlify.app`.
   - Open the site, and the kiosk page should load.
5. **Check the nightly auto sign-out.**
   - Go to **Logs → Functions**. You should see `auto-signout` marked **Scheduled**.
   - It runs at 07:00 UTC, which is 1 AM Central in winter. Click **Run now** once to test
     it. With nobody signed in, the log shows `{"signedOut":[]}`.

---

## Step 4. Create your mentor account on the live database

The live database starts empty. From the project folder on your computer, run this with
**your** Railway public URL pasted in:

```bash
DATABASE_URL="postgresql://postgres:<password>@<host>.proxy.rlwy.net:<port>/railway" npm run create-mentor
```

- Choose a **new, strong password**, not the one you used for local testing.
- Then log in at `https://<your-site>.netlify.app/login`.
- `npm run seed-dev` refuses to run against Railway, so demo data can't end up on the
  live site.

---

## Step 5. Set up the lab

1. **Mentors page:** add the other mentors. Give each one a starting password in person and
   ask them to change it (click their name, top right).
2. **Students page:** add students. Each student's code is the last 4 digits of their phone.
3. **Kiosk:** on the lab computer or tablet, open the site and log in. On the dashboard,
   click **Use this browser as the kiosk**, then **log out**. The kiosk keeps working. Use a
   normal browser window, not private or incognito.

Students can now sign in, and mentors can sign them out from the dashboard on their phones.

---

## Step 6. Connect Telnyx texting

1. **Keys:** Telnyx portal → **Account Settings → Keys & Credentials**.
   - Create an **API key**. That's `TELNYX_API_KEY`.
   - Copy the **Public Key**. That's `TELNYX_PUBLIC_KEY`.
2. **Messaging profile (your "itkan" profile):**
   - Go to **Messaging → Programmable Messaging** and click ✏️ on `itkan`.
   - **Inbound webhook URL:** `https://<your-site>.netlify.app/api/sms`
   - Webhook API version: **v2**.
   - Leave the failover URL blank. Save.
3. **Add the three `TELNYX_*` variables in Netlify**, then go to **Deploys → Trigger deploy →
   Deploy project**. New variables only take effect after a redeploy.
4. **Test it:** from your mentor phone, text `WHO` to the team number.
   - **Before the 10DLC campaign is approved,** incoming texts usually still work, but
     replies don't send. The sign-out still happens, so check the dashboard.
   - **After approval,** replies come through.

**If nothing happens, check these in order:**
- **Telnyx → Messaging → Debugging:** did the text arrive? What did the webhook return?
  - **401:** `TELNYX_PUBLIC_KEY` is wrong, or you didn't redeploy after adding it.
  - **404:** the webhook URL is wrong. It must end in `/api/sms`.
- **Netlify → Logs → Functions:** look for `Telnyx send failed`. That usually means the
  number isn't approved yet, or there's a typo in the key or number.
- **Mentors page:** is your number on it? Unknown numbers get no reply on purpose.

---

## Later

- **Updating the site.** Every `git push` to `main` redeploys automatically:

  ```bash
  git add -A
  git commit -m "Describe the change"
  git push
  ```

- **Backups.** Check the Postgres service's **Backups** tab in Railway. The dashboard's
  **Export hours (CSV)** button also gives you a copy of everyone's totals any time.
- **New season.** Change `SEASON_START` in Netlify, then trigger a deploy. Older hours stay
  in the database.
- **Database password leaked?** Go to Railway → Postgres → **Variables**, regenerate the
  password, and paste the new public URL into Netlify's `DATABASE_URL`.
