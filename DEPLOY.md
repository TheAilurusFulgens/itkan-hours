# Putting ITKAN Hours online

There are three pieces, each on its own free or cheap service:

| Piece | Service | Cost |
|---|---|---|
| Website (pages, login, kiosk, text webhook, nightly job) | **Vercel** (Hobby plan) | Free |
| Database | **Turso** (Free plan) | Free |
| Team phone number for texting | **Telnyx** | about $1 a month for the number, about half a cent per text, and one-time registration fees (Step 0) |

Do them in this order. **Start Step 0 first**: phone registration can take days to weeks,
and the website doesn't need it to work. Students can sign in and mentors can sign them out
on the dashboard while you wait.

---

## Step 0. Start the phone number registration (do this today)

US carriers block business texts from unregistered numbers. Which registration you need
depends on one question: **does the team have an EIN (a tax ID number)?** You might have
one through the school, a booster club or a 501(c)(3). Ask your lead mentor.

| | **Has an EIN → toll-free number** (recommended) | **No EIN → local number, 10DLC Sole Proprietor** |
|---|---|---|
| Number | 8xx toll-free, $1/mo | Local area code, ~$1/mo |
| Registration | Toll-Free Verification | 10DLC Brand (Sole Proprietor) + Campaign |
| Fees | No registration fee listed; number rental only | ~$4.50 brand + ~$15 campaign vetting (one-time) + a small monthly campaign fee |
| Needs | Organization's legal name, EIN, address, website | One adult's name, address, and a mobile number for a code |

Fees change, so check Telnyx's current pages before paying.

### 0a. Create the account and buy a number
1. Sign up at **telnyx.com** and add a payment method and about $10–20 of credit.
2. **Numbers → Search & Buy Numbers.** Choose **Toll-free** (if you have an EIN) or a **local**
   number in your area code. Make sure it has **SMS** enabled, then buy it.

### 0b. Register it
In the Telnyx portal, go to **Messaging → Toll-Free Verification** (toll-free) or
**Messaging → 10DLC → Brands / Campaigns** (local number). Use these answers. They're true,
and they're what reviewers want to see:

- **Use case:** Account notifications / internal operations (not marketing).
- **Description:** "ITKAN Robotics is a high-school FIRST Robotics team. Adult mentors text
  student sign-in codes to this number to sign students out of our lab. The system replies
  with a confirmation such as 'Maryam K. signed out after 3.4 hours.' Only mentors registered
  by team administrators can use the number. We never send marketing messages."
- **Opt-in (how people agree to receive texts):** "Mentors are added by a team administrator
  and start every conversation by texting the number themselves. The system only replies to
  messages it receives from registered mentors."
- **Sample messages:**
  - "Maryam K. signed out after 3.4 hours."
  - "Signed out 4 students: Zayd H., Sara R., Yusuf A., Omar D."
  - "4518: no student with that code."
- **Volume:** under 1,000 messages a month.
- **Website:** the team website, or the Vercel address from Step 2 once you have it.
  Reviewers often reject applications without a working website.

While you wait for approval, carry on with Steps 1–5.

---

## Step 1. Put the code on GitHub

1. Create a **private** repository at github.com/new called `itkan-hours`. Don't add a
   README.
2. In the project folder:

```bash
git add -A
git commit -m "ITKAN Hours v1"
git branch -M main
git remote add origin https://github.com/<your-username>/itkan-hours.git
git push -u origin main
```

`.env.local` and the local database (`itkan-hours.db`) are in `.gitignore`, so your local
passwords and test data won't be uploaded.

---

## Step 2. Create the database (Turso)

1. Sign up at **turso.tech** (GitHub login is easiest).
2. Install the command-line tool and log in:

```bash
brew install tursodatabase/tap/turso
```

```bash
turso auth login
```

3. Create the database. Choose the location closest to your Vercel region; the default is
   fine.

```bash
turso db create itkan-hours
```

4. Get the two values the app needs, and keep them somewhere private:

```bash
turso db show itkan-hours --url
```

```bash
turso db tokens create itkan-hours
```

The first prints `libsql://itkan-hours-<you>.turso.io` (your `DATABASE_URL`). The second
prints a long token (your `DATABASE_AUTH_TOKEN`). **Treat the token like a password.**

You don't need to create any tables. The app creates them the first time it runs.

---

## Step 3. Put the website online (Vercel)

1. Sign up at **vercel.com** with your GitHub account (Hobby plan).
2. **Add New → Project**, then pick the `itkan-hours` repository. Vercel detects Next.js
   automatically.
3. Before clicking Deploy, open **Environment Variables** and add these:

| Name | Value |
|---|---|
| `DATABASE_URL` | the `libsql://…` URL from Step 2 |
| `DATABASE_AUTH_TOKEN` | the token from Step 2 |
| `TEAM_TIME_ZONE` | `America/Chicago` (or your zone) |
| `SEASON_START` | `2026-09-01` |
| `AUTO_SIGNOUT_PENALTY_HOURS` | `2` |
| `CRON_SECRET` | a long random string (make one below) |
| `SMS_DEV_MODE` | `false` |
| `TELNYX_API_KEY` | leave out for now (Step 6) |
| `TELNYX_PUBLIC_KEY` | leave out for now (Step 6) |
| `TELNYX_PHONE_NUMBER` | leave out for now (Step 6) |

To make a random `CRON_SECRET`:

```bash
openssl rand -hex 32
```

4. Click **Deploy**. After a minute you'll get an address like `itkan-hours.vercel.app`.
   Open it, and the kiosk page should load.

**The nightly auto sign-out:**
- `vercel.json` already schedules it.
- Vercel sends your `CRON_SECRET` with each run, so nobody else can trigger it.
- It runs at 07:00 UTC, which is 1 AM Central in winter.
- On the Hobby plan, Vercel picks a time within that hour, which is fine for this job.

**Optional custom address** (for example `hours.itkanrobotics.org`):
1. In Vercel, go to **Project → Settings → Domains** and add the address.
2. At your domain registrar, add the DNS record Vercel shows you.

---

## Step 4. Create your mentor account on the live site

The live site has an empty database, so nobody can log in yet. Create your account from your
computer, pointing the command at Turso. Paste your values in place of the placeholders.
Values typed on the command line take priority over `.env.local`.

```bash
DATABASE_URL="libsql://itkan-hours-<you>.turso.io" DATABASE_AUTH_TOKEN="<token>" npm run create-mentor
```

- Use a **strong, new password** here, not the one from local testing.
- Then log in at `https://<your-site>/login`.
- **Don't** run `npm run seed-dev` against Turso. It refuses anyway.

---

## Step 5. Set up the lab

1. **Add your other mentors** on the **Mentors** page. Give each one their starting password
   in person, and ask them to change it by clicking their name.
2. **Add students** on the **Students** page. Each student's code is the last 4 digits of
   their phone. If two phones end the same way, the page asks you to choose a different code.
3. **Approve the kiosk on the lab computer or tablet:**
   - Open the site there and log in.
   - On the dashboard, click **Use this browser as the kiosk**.
   - **Log out.** The kiosk keeps working without a mentor logged in.
   - Use a normal browser window, not private or incognito, so the approval is remembered.
4. **Optional:** bookmark or full-screen the site on that device. On an iPad, use
   Share → Add to Home Screen.

Students can now sign in, and mentors can sign them out from the dashboard.

---

## Step 6. Connect Telnyx (once registration is approved)

1. **API key:** Telnyx portal → **Account Settings → Keys & Credentials → API Keys** →
   Create. Save it as `TELNYX_API_KEY`.
2. **Public key:** on the same page → **Public Key** tab. Copy it as `TELNYX_PUBLIC_KEY`.
   The app uses this to check that each text really came from Telnyx.
3. **Messaging profile:**
   - Go to **Messaging → Messaging Profiles → Add new profile**.
   - Name it `ITKAN Hours`.
   - Set **Inbound webhook URL** to `https://<your-site>/api/sms` (your Vercel address or
     custom domain).
   - Webhook API version **v2**. Save.
4. **Assign the number:** **Numbers → My Numbers** → your number → set **Messaging Profile**
   to `ITKAN Hours`.
5. **In Vercel**, add these under **Project → Settings → Environment Variables**:
   - `TELNYX_API_KEY`
   - `TELNYX_PUBLIC_KEY`
   - `TELNYX_PHONE_NUMBER`, written as `+1XXXXXXXXXX`
6. **Redeploy:** **Deployments → ⋯ → Redeploy**. Environment variables only take effect after
   a redeploy.

**Test it:** from a phone that's on the Mentors page, text `WHO` to the team number. You
should get "Nobody is in the lab." or a list of who's in.

**If nothing comes back:**
- **Telnyx portal → Messaging → Message Detail Records / Debugging:** did the text arrive,
  and did the webhook return 200? A **401** means `TELNYX_PUBLIC_KEY` is wrong or you didn't
  redeploy.
- **Vercel → Project → Logs:** look for `Telnyx send failed`. That points to the API key,
  the `TELNYX_PHONE_NUMBER` format, or a number that isn't approved yet.
- **Is your phone on the Mentors page?** Texts from unknown numbers get no reply on purpose.

---

## Later: updating the site

Every `git push` to `main` redeploys automatically:

```bash
git add -A
git commit -m "Describe the change"
git push
```

**Backups:** Turso keeps point-in-time backups on its plans. You can also download a CSV of
everyone's hours from the dashboard at any time (**Export hours (CSV)**).

**New season:**
1. Change `SEASON_START` in Vercel.
2. Redeploy.

The leaderboard's "Season" view starts from that date, and older hours stay in the database.
