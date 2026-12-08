# NFC tag: setting up the lab's sign-in/out tag

The lab has one **NTAG 424 DNA** tag. A student holds their phone near it and taps the
notification: if they're signed out it signs them in, and if they're signed in it signs
them out. The first time on a new phone they also type the last 4 digits of their phone
number, once.

A second tap within 2 minutes of signing in doesn't sign you out (phones sometimes read
a tag twice); the page says when a tap will sign you out instead.

## How it stays honest

- **Every tap makes a different link.** The tag adds its ID, a tap number that goes up
  by one on every tap, and a signature made with a key stored inside the tag:
  `…/tap/in?picc_data=EF963FF7…&cmac=94EED9EE…`
- **Each link works once.** The site remembers the highest tap number seen from each tag
  and refuses anything not higher, so a screenshot, a text or a reload is useless. Tapping
  the tag again makes a fresh link.
- **Nothing to forward.** After the check, the address bar just shows `/tap`. The tap
  lives in a cookie on the phone that tapped, and it expires after 10 minutes.
- **Everything is logged.** The mentor dashboard's **Tag taps** list shows every tap:
  who, which tag, and what happened, including refused ones (old or shared links,
  tags that aren't ours).

## What you need

- One NTAG 424 DNA tag (plus a spare to practice on).
- A phone with **NFC TagWriter by NXP** (free; Android or iPhone). Android is the easiest
  for writing tags.

## Programming a tag

1. Open TagWriter → **Write tags** → **New dataset** → **Link** (URL).
2. Type the URL exactly, with the zeros as placeholders (32 zeros, then 16 zeros):

   ```
   https://itkan-hours.netlify.app/tap/in?picc_data=00000000000000000000000000000000&cmac=0000000000000000
   ```
   (`/tap/out` instead of `/tap/in` makes a tag that only signs out, if you ever want a
   separate one.)
   Leave the URI type on **Custom URL**, and make sure nothing (like `?uid=`) follows
   the last zero.
3. Turn on **Configure mirroring options** (on some versions it's called **SUN** or
   **SDM**), and set:
   - **Enable SDM mirroring**: on
   - **SDM meta read access right** (the key that encrypts the tag's ID): **00**
   - **Enable UID mirroring**: on
   - **Enable SDM read counter**: on
   - **Derivation key for CMAC calculation** (SDM file read key): **00**
   - **SDM counter retrieval key**: **0F** (not used)
   - **PICC data offset**: the start of the 32 zeros after `picc_data=`
   - **SDM MAC input offset** and **SDM MAC offset**: both at the start of the 16 zeros
     after `cmac=`

   Put the cursor between the `=` and the first `0`, then press that offset's Set
   button. Offsets count from the start of the tag's memory, where the link starts at 7,
   so with the URL above they must be exactly **56** (PICC) and **94** (both MAC). For a
   `/tap/out` tag, one letter longer: 57 and 95. One off gives "missing" or
   "malformed" errors.
4. Tap **Write** and hold the tag against the top back of the phone until it says done.
5. **Test it:** lock and unlock your phone, hold it near the tag, and tap the notification.
   - If the page asks for your code, it worked. You don't have to finish; just tap again
     to check that a second tap also works.
   - Then open the mentor dashboard and look at **Tag taps**.
   - "Refused: not one of our tags, or wrong keys" means a mirroring setting is off:
     usually UID or counter mirroring isn't on, or a key number isn't 00. Rewrite and try
     again.

Menu names move around between TagWriter versions; if a step doesn't match your screen,
look for the same words near it.

## Keys (read this)

Brand-new tags have **all-zero keys**, and the site uses all zeros unless you set
`NFC_META_KEY` and `NFC_FILE_KEY`. That works, but anyone who knows how these tags work
(and knows the default key) could make fake tap links or rewrite the tags. That takes
real effort and is logged, but it's possible.

Changing the keys needs a tool that can send the tag's ChangeKey command; TagWriter
can't. If you ever do it:

1. Change key 0 (the master key) and the key used above (00), and write the new keys
   down somewhere safe. **A tag whose keys are lost can't be reprogrammed.**
2. In Netlify → Site configuration → Environment variables, set `NFC_META_KEY` and
   `NFC_FILE_KEY` to the new keys (32 hex digits each), then redeploy.

Never put the keys in the code or in a commit.

## Mounting

- Put the tag where mentors can see it, ideally behind a plastic or laminated
  "Tap to sign in / out" sign so it's hard to peel off or cover.
- Not directly on metal (unless the tag is the "anti-metal" kind).
- Tell students: the notification should always say **itkan-hours.netlify.app**. If it
  ever shows another site, someone has covered or swapped the tag.
- **iPhone:** the reader is at the top edge of the back, not the middle.

## Phones

- **iPhone XS and newer:** read tags whenever the screen is on and unlocked. Older
  iPhones need the NFC button in Control Center.
- **Android:** NFC must be on (quick settings). Some phones ship with it off.
- **Private Browsing:** the phone forgets who it belongs to, so it asks for the code on
  every tap. It still works.
- Lost phone or wrong person linked? Mentor dashboard → **Linked phones** → **Unlink**.
  On the phone itself, the **Not you?** link does the same.

## Testing without a tag

`scripts/fake-tap.mjs` makes the link a tag would open:

```bash
node scripts/fake-tap.mjs in 5
```

Each tap number works once; use a higher one next time. The script uses
`NFC_META_KEY`/`NFC_FILE_KEY` from the environment, or the all-zero keys, so it also
shows that anyone with the default keys can make a valid link.
