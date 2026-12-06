# OwoWrapped manual testing checklist

Run this on a **Vercel preview deployment** before public launch. Record results in your own tracker, not in this repo.

## Ground rules for real statements

- Only use statements you own, or that the owner has given you for testing.
- Keep real files **outside this repository**. `statements/` is gitignored for local use, but never commit, upload, screenshot or paste real statements or their numbers anywhere, including issue trackers and chat.
- When filing a bug, describe the *layout* (column titles, date format, how amounts and direction are shown), not the contents. If a fixture is needed, rebuild it with fake values in `scripts/make-fixtures.mjs`.
- Mark a bank as `verified` in `src/lib/banks.ts` only after a sanitised fixture and a test for that layout exist.

## 1. Real statement checks (for each bank × format you have)

Banks: GTBank · Access · Zenith · FirstBank · UBA · OPay · PalmPay · Kuda · Moniepoint · Sterling/OneBank.
Formats: PDF · CSV · XLSX.

| # | Check | Pass if |
|---|---|---|
| 1.1 | Import with the right bank selected | No error, or a clear "map columns" prompt |
| 1.2 | Transaction count | Matches the number of transaction rows on the statement (ignore opening/closing/total lines) |
| 1.3 | Money in / out (raw) in the preview | Matches the statement's total credits/debits **to the kobo**, where the statement prints totals |
| 1.4 | Running-balance line | "Running balance checks out" appears, or the mismatch count is explained by the statement itself |
| 1.5 | Period | Matches the statement period printed in the header |
| 1.6 | Multi-line narrations | Wrapped descriptions are joined to the right row, not dropped |
| 1.7 | Multi-page PDF | Rows on page 2+ are present; repeated headers are not counted as transactions |
| 1.8 | Direction | Spot-check 10 rows: debits are out and credits are in, including any CR/DR or minus-sign layouts |
| 1.9 | Failed / pending / reversed rows (wallet exports with a Status column) | Appear in raw totals, excluded from adjusted; the warning lists their counts |
| 1.10 | Reversal pairs | A failed transfer plus its reversal is excluded from both money in and money out |
| 1.11 | Newest-first exports | Directions and the balance check are still correct |
| 1.12 | Password-protected PDF | Wrong password → "did not work"; correct → imports; Cancel removes it |
| 1.13 | Scanned PDF | Clear "no OCR" message, no crash |
| 1.14 | Detected bank | Correct bank or "Not detected"; never a wrong bank from a narration |

## 2. Multiple statements

| # | Check | Pass if |
|---|---|---|
| 2.1 | Same account, overlapping periods (e.g. Jan–Jun + Apr–Dec) | Overlap counted once; the Big Picture note shows the duplicate count |
| 2.2 | Two **different** accounts at the **same** bank | No duplicates removed between them |
| 2.3 | Two banks with transfers between your own accounts | The transfer review lists the pairs; ticked pairs are left out of money in and out |
| 2.4 | Non-overlapping periods with a gap | Gap months show as partial (hatched) and aren't counted as covered days |
| 2.5 | Domiciliary (USD) statement | Shown in USD, never added to naira totals |

## 3. iOS Safari (latest and one version back; iPhone SE size and Pro Max size)

- [ ] Homepage: no horizontal scroll, hero and buttons fully visible, FAQ opens.
- [ ] File picker opens from **Files** and **iCloud Drive**. A PDF saved from a bank app imports.
- [ ] Password PDF prompt is usable with the keyboard open.
- [ ] Story: swipe left/right, tap left/right halves, hold to pause, progress bars move.
- [ ] Safe areas: controls are not under the notch or home bar, portrait and landscape.
- [ ] **Sound**: nothing plays before tapping "Play with sound"; mute and volume work; with the silent switch on, behaviour is acceptable; locking the screen or switching apps pauses the sound; Exit stops it.
- [ ] Reduced motion (Settings → Accessibility → Motion) shows static numbers and fades.
- [ ] Share card: the **Share** button opens the iOS share sheet with a PNG; Save Image works; WhatsApp/Instagram receive the image.
- [ ] Amounts hidden by default; turning on "Show rounded money totals" adds only rounded totals.
- [ ] Reload during the story: the data is gone and you're back at the homepage.

## 4. Android Chrome (one mid-range device, one low-end 2–3 GB RAM device)

- [ ] Same visual checks as iOS at 360px and 412px widths.
- [ ] File picker: Downloads, Drive and the bank app's "share to" flow if available.
- [ ] A 300-page or 10 MB PDF imports without the tab crashing (low-end device).
- [ ] Back button: from the methodology page it returns to the same chapter; from the story it doesn't strand you on a blank screen.
- [ ] Sound starts only after a tap; mute works; sound stops when you switch apps.
- [ ] Share uses the Android share sheet; Download PNG works as a fallback.

## 5. Privacy and analytics on the preview URL

- [ ] DevTools → Network: import a statement and play the story. Only requests to the preview's own domain; **no** requests to `/_vercel/insights/*` while importing or viewing results.
- [ ] No analytics popup appears on any page.
- [ ] Default (non-European time zone, Vercel Web Analytics enabled): page views appear in the dashboard for `/`, `/privacy` and `/methodology` only.
- [ ] Device time zone set to a European city: no `/_vercel/insights/*` request until "Allow" is clicked on the privacy page.
- [ ] Browser with Global Privacy Control on (e.g. Brave, or Firefox with GPC enabled): no insights requests; the privacy page says the browser asked not to be tracked.
- [ ] "Turn off" on the privacy page: no further page-view requests.
- [ ] Application tab: localStorage is empty, or holds only `owowrapped.analytics-consent` after a choice on the privacy page; no cookies, IndexedDB or Cache Storage entries.
- [ ] Response headers on `/` and `/privacy`: `content-security-policy` (incl. `frame-ancestors 'none'`), `x-content-type-options`, `referrer-policy: no-referrer`, `x-frame-options: DENY`, `permissions-policy`, `strict-transport-security` (added by Vercel).
- [ ] Console: no CSP violations and no statement content.
- [ ] Privacy notice visible on homepage, import screen, analysing screen, story start, first chapter (mobile) and final verdict.

## Sign-off

Public launch needs all of these:
- at least 3 real statements per bank you claim, passing sections 1 and 2;
- section 3 on a real iPhone;
- section 4 on a real Android phone;
- section 5 on the preview URL.
