<div align="center">

# OwoWrapped

**Your money. Your story. Naija style.**

A year-in-review for Nigerian bank statements, shown as a short story you tap through.
Everything runs in your browser. Your statement is never uploaded.

![React 19](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![Vite 8](https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white)
![Tailwind CSS 4](https://img.shields.io/badge/Tailwind_CSS-4-38bdf8?logo=tailwindcss&logoColor=white)
![Client-side only](https://img.shields.io/badge/processing-100%25_in_browser-c6ff3d)
![Status: preview](https://img.shields.io/badge/status-preview-ff8a1f)

<img src="docs/screenshots/landing.png" alt="OwoWrapped landing page: 'Money came. Money went. Where did it go?'" width="900">

</div>

> **No BVN. No PIN. No OTP. No signup. Your bank statement never leaves your browser. We do not store your financial data.**

---

## Contents

- [Why OwoWrapped](#why-owowrapped)
- [Screenshots](#screenshots)
- [Features](#features)
- [How it works](#how-it-works)
- [Supported files](#supported-files)
- [Privacy architecture](#privacy-architecture)
- [How the numbers are worked out](#how-the-numbers-are-worked-out)
- [Tech stack and architecture](#tech-stack-and-architecture)
- [Getting started](#getting-started)
- [Testing](#testing)
- [Deploying to Vercel](#deploying-to-vercel)
- [Bank compatibility and limitations](#bank-compatibility-and-limitations)
- [Contributing](#contributing)
- [License and disclaimer](#license-and-disclaimer)

## Why OwoWrapped

Most Nigerians get their banking history as a long PDF or spreadsheet: hundreds of rows of transfers, POS payments, airtime top-ups and SMS alert charges. It's hard to see the year as a whole. Apps that do the summarising for you usually want a bank login, your BVN or an account.

OwoWrapped takes the statement you already have and turns it into a nine-chapter story: what came in, what went out, where it went, your small-small spending, your most frequent transfer partner, and a money personality with the reason you got it. The analysis is written in TypeScript and runs entirely on your device. There is no server to send your data to.

## Screenshots

All screenshots use the built-in **fictional demo** or the **synthetic test fixtures** in this repo. No real person's data is shown.

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/story-big-picture.png" alt="The Big Picture chapter: total money in and out for the year" width="250"><br><sub><b>The Big Picture</b>: raw and adjusted totals</sub></td>
    <td align="center"><img src="docs/screenshots/story-money-don-go.png" alt="Money Don Go chapter: spending by category" width="250"><br><sub><b>Money Don Go</b>: spending by category</sub></td>
    <td align="center"><img src="docs/screenshots/story-small-small.png" alt="Small Small chapter: debits under five thousand naira" width="250"><br><sub><b>Small Small</b>: little debits that add up</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/story-always-online.png" alt="Always Online chapter: airtime, data and subscriptions" width="250"><br><sub><b>Always Online</b>: data, airtime and subscriptions</sub></td>
    <td align="center"><img src="docs/screenshots/story-personality.png" alt="Money personality chapter: Data Minister" width="250"><br><sub><b>Money personality</b>, with the rule that picked it</sub></td>
    <td align="center"><img src="docs/screenshots/story-final-verdict.png" alt="Final Verdict chapter shown as a receipt" width="250"><br><sub><b>Final Verdict</b>: the year as a receipt</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/share-studio.png" alt="Share studio with amounts hidden by default" width="250"><br><sub><b>Share studio</b>: amounts hidden by default</sub></td>
    <td align="center"><img src="docs/screenshots/share-card.png" alt="Exported 1080 by 1920 share card" width="250"><br><sub><b>Exported card</b>: 1080 × 1920 PNG</sub></td>
    <td align="center"><img src="docs/screenshots/import-preview.png" alt="Import preview with totals, running balance check and transaction list" width="250"><br><sub><b>Import preview</b>: check the numbers before you play</sub></td>
  </tr>
</table>

## Features

- **Nine-chapter story**: The Big Picture, Alert Season, Money Don Go, Small Small, Your Money Bestie, Always Online, The Hustle, Your Money Personality and Final Verdict. Tap, swipe or use the arrow keys. Most chapters slide; a few turn like a page, fold open like a receipt or open with a circular reveal, and the personality card flips over. Reduced-motion settings get simple fades.
- **Ten money personalities**, kept secret until the end of your story. The reveal shows the exact numbers behind your result, and each personality's rule is published on the methodology page.
- **Roast mode** (optional): playful lines built only from counts that were actually found in your statement.
- **Several statements at once**: up to 12 files across banks. Overlapping periods from the same account are counted once, and transfers between your own accounts can be excluded after you review them.
- **Share cards** in Story (9:16) and Square (1:1) formats, made on your device. Names, account numbers and references never appear on a card, and amounts are hidden unless you turn them on.
- **Original sound**: a synthesised Afro-inspired groove and sound effects made with the Web Audio API. Nothing plays until you choose "Play with sound", and you can mute at any time.
- **Fictional demo** so you can try the whole experience without a statement.
- **Accessible by default**: keyboard navigation, pause and resume, reduced-motion support and readable contrast.

## How it works

```
 Choose files ──▶ Detect file type ──▶ Extract the table ──▶ Find the header ──▶ Normalise rows
   (PDF/CSV/XLSX)    (magic bytes)       (worker / PDF.js)     (or map columns)     (integer kobo)
                                                                                          │
   Story ◀── Personality & roast ◀── Statistics ◀── Transfer review ◀── Preview & checks ◀┘
```

1. **Pick your bank and add statements.** The file type is checked from its contents, not its name.
2. **The table is extracted on your device.** CSV and XLSX files are parsed in a background worker. PDFs are read with PDF.js, which rebuilds the table from the position of each piece of text.
3. **Rows are normalised.** Dates are read day-first, amounts become whole kobo, and each row is labelled money in or money out.
4. **You check the preview.** For each file you see the period, the raw money in and out, the detected bank, any warnings and whether the running balance adds up. If the columns aren't recognised, you map them yourself.
5. **You review own-account transfers** when you've added more than one account.
6. **The story plays.** Exit, "Start over & clear" or reloading the page drops everything from memory.

## Supported files

| Format | Details |
| --- | --- |
| **PDF** | Text-based statements, up to 300 pages. **Password-protected PDFs are supported**: the password is used only to open the file in your tab, then cleared. It is never stored or sent. |
| **CSV** | UTF-8 and UTF-16; the delimiter (comma, semicolon, tab) is detected automatically. |
| **XLSX** | Uses the first sheet with a recognisable transaction header. Archives are checked before decompression and refused above 120 MB uncompressed or 2,000 entries. |
| **Not supported** | Scanned or image-only PDFs (no OCR) and legacy `.xls`. |

The reader understands these column layouts:
- Date / Narration / Debit / Credit / Balance.
- A single signed Amount column.
- Amount with a DR/CR or Type column.
- `CR`/`DR` markers and parentheses for negative amounts.
- Status columns.

It also handles wrapped narrations, repeated page headers, opening and closing balance rows, Excel serial dates, and statements listed newest-first.

Limits: 15 MB per file, 12 files, 25,000 transactions per file and 50,000 in total.

## Privacy architecture

OwoWrapped is a static site. It has no backend, database, accounts or bank connection.

| | |
| --- | --- |
| **Processing** | Parsing and analysis run in the browser tab and its workers. PDF.js, Papa Parse, read-excel-file and all fonts are bundled with the site and served from its own domain. |
| **Storage** | Statement data and results live only in memory. Nothing financial goes into localStorage, sessionStorage, IndexedDB, cookies, the Cache API or URLs. The only value that can be stored is an analytics choice you make on the privacy page. |
| **Network** | A Content Security Policy allows connections only to the site's own origin (`connect-src 'self'`). It is sent as an HTTP header and as a `<meta>` tag. |
| **Untrusted input** | Statement text is rendered only as text, never as HTML. Error messages never include statement content. Nothing financial is written to the console. |
| **Account numbers** | If a header shows an account number, it is immediately turned into a one-way fingerprint in memory. The fingerprint is used only to tell whether two files belong to the same account. |
| **Analytics** | Cookieless, anonymous page views of `/`, `/privacy` and `/methodology` only, with no popup. On by default for most visitors. Off until opted in on the privacy page when the device's time zone is in Europe (checked locally, never sent). Always off with Global Privacy Control or Do Not Track. Paused completely while a statement is being imported or results are on screen. No custom events are sent, and it can be turned off on the privacy page. |

These guarantees are covered by automated tests (see [Testing](#testing)). During each import and story run, the browser tests record every request, console message and storage area and check that no statement content leaks.

## How the numbers are worked out

- **Exact money.** Amounts are parsed from text straight into integer kobo, with no floating point. All totals are integer sums. Currencies are never added together, and a statement counts as non-naira only when its header or a column title says so (for example `Currency: USD` or `Amount (USD)`).
- **Raw vs adjusted.** *Raw* totals count every unique row. *Adjusted* totals then leave out duplicates, failed or pending rows, paired reversals, and the own-account transfers you accepted. The story shows both.
- **Duplicates.**
  - Within one file, a row is a duplicate only when both the row and its running balance (or reference) repeat, so two genuine identical purchases are kept.
  - Across files, rows are merged only for the same bank with clear evidence that it's the same account: matching account fingerprints, or several identical rows covering most of the overlapping dates.
  - Files with different account numbers are never merged.
- **Failed, pending and reversed rows.**
  - Rows marked failed, declined or pending, by narration or Status column, stay in raw totals and are left out of adjusted totals. The exception is when the running balance shows the money actually moved.
  - A reversal credit is paired with a same-amount debit from 0–14 days earlier, and both are excluded.
- **Running-balance check.** Wherever a balance is printed, each row is checked against the previous balance. Any mismatches are reported in the preview.
- **Direction is never guessed.** An unsigned amount is never assumed to be money in. Direction comes from Debit/Credit columns, a type column, signs, CR/DR markers or the running balance. Rows where none of these apply are skipped and reported.
- **Categories** come from clear keywords such as "airtime", "stamp duty" or "Netflix". Anything else stays *Uncategorized*.
- **Coverage.** The period counted is the statement period printed on each file, or first to last transaction if there is none. Gaps between files are not counted, and partly covered months are marked as such.

The full methodology is published in the app at `/methodology`.

## Tech stack and architecture

| Area | Tools |
| --- | --- |
| UI | React 19, TypeScript (strict), Tailwind CSS 4, Motion, Lucide icons |
| Parsing | PDF.js (local worker), Papa Parse, read-excel-file (Web Worker build) |
| Output | html-to-image for share cards, Web Audio API for sound |
| Build and tests | Vite 8, Vitest, Playwright |
| Hosting | Vercel (static), privacy-preserving Vercel Web Analytics (page views only) |

```
src/
  lib/                     pure, deterministic engine (unit-tested)
    money.ts               text → integer kobo; formatting
    dates.ts               Nigerian date formats, day-first inference, coverage
    categorize.ts          keyword rules → categories
    banks.ts               bank registry and header-only detection
    parsers/
      importFile.ts        validation, file sniffing, outcomes
      tabular.ts           header detection, column mapping, rows → transactions
      pdf.ts, pdfLayout.ts PDF.js extraction and table reconstruction
      extractCsv.ts        Papa Parse and spreadsheet cell normalisation
      zipGuard.ts          XLSX size check before decompression
    adjust.ts              duplicates, reversals, failed rows, transfer matching, reconciliation
    analyze.ts             all statistics (raw vs adjusted, monthly, categories, streaks)
    personality.ts         ten rule-based money personalities
    roast.ts, share.ts     roast lines and the only fields a share card may show
    demo.ts                seeded fictional demo statements
  workers/                 CSV/XLSX parsing off the main thread
  audio/                   Web Audio engine
  chapters/, components/   story chapters, import flow, share studio, info pages
  analytics.ts             anonymous page views: allow-list, opt-out signals, opt-in regions
e2e/                       Playwright browser tests
tests/                     Vitest unit tests and synthetic fixtures
scripts/                   fixture generator and a local vercel.json server
```

## Getting started

**Requirements:** Node.js `^20.19.0` or `>=22.12.0`. No environment variables or API keys are needed.

```bash
git clone https://github.com/ladicodes/OwoWrapped.git
cd OwoWrapped
npm install
npm run dev            # http://localhost:5173
```

No statement handy? Click **Try a demo** on the homepage.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Type-check and build the production bundle into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run typecheck` | Type-check only |
| `npm test` | Run the unit tests |
| `npm run test:e2e` | Run the browser tests against the production build |
| `node scripts/make-fixtures.mjs` | Regenerate the synthetic PDF, XLSX and CSV fixtures |

## Testing

```bash
npm test                                  # unit tests (Vitest)
npx playwright install chromium           # first time only
npm run build && npm run test:e2e         # browser tests against the production build
PW_SERVER=vercel npm run test:e2e         # same tests with vercel.json headers and rewrites applied locally
```

**Unit tests (63)** cover:
- Money parsing and rounding, dates and categories.
- CSV, PDF-layout and XLSX parsing.
- Raw vs adjusted totals against hand-checked expected values.
- Running-balance reconciliation.
- Failed, pending and reversed rows; newest-first files.
- Duplicate detection across same-bank accounts.
- Currency separation, the XLSX zip-bomb guard, the analytics filter and opt-in regions.
- Share-card redaction and personality rules.

**Browser tests** run in Chromium on a desktop and a mobile (Pixel 7) profile. They cover:
- Importing synthetic CSV, PDF and XLSX statements.
- Manual column mapping and malformed files.
- Password-protected PDFs: wrong password, correct password, cancel, and the password not being kept anywhere.
- The full demo story, roast and share export (PNG size and contents).
- Audio lifecycle, and analytics: on by default with no popup, paused during processing, opt-in for European time zones, off with Global Privacy Control, and the opt-out control.
- Routing, and horizontal overflow at 375, 390, 768 and 1440 px.
- Security headers, caching and rewrites from `vercel.json` (with `PW_SERVER=vercel`).

Every test run records network traffic, console output and browser storage and fails on any statement content.

Latest local run (6 December 2026):

| Suite | Result |
| --- | --- |
| Type-check and production build | Pass |
| Unit tests | 63 / 63 passed |
| Browser tests (`vite preview`) | 27 passed, 13 skipped by design (desktop-only, mobile-only or server-specific) |
| Browser tests (`PW_SERVER=vercel`) | 28 passed, 12 skipped by design |
| `npm audit` | 0 vulnerabilities |

All fixtures in `tests/fixtures/` are synthetic. The locked PDF fixture uses a test-only password that is written in `scripts/make-fixtures.mjs`.

## Deploying to Vercel

The project deploys as a static site. `vercel.json` sets the build command, the `dist` output folder, page rewrites, immutable caching for hashed assets, and security headers:
- Content-Security-Policy
- X-Content-Type-Options
- Referrer-Policy
- X-Frame-Options
- Permissions-Policy
- Cross-Origin-Opener-Policy

1. Import the repository in Vercel. The framework (Vite), build command and output directory are already set in `vercel.json`.
2. Optional: enable **Web Analytics** in the project settings. Only anonymous page views of public pages are counted, as described under [Privacy architecture](#privacy-architecture).
3. Deploy a preview, then work through [docs/manual-testing-checklist.md](docs/manual-testing-checklist.md) on real devices before promoting it to production.

Or from the command line: `npx vercel` for a preview, then `npx vercel --prod`.

## Bank compatibility and limitations

**No bank-specific layout has been verified against a real statement yet.**

Every bank uses the same generic reader:
- GTBank, Access Bank, Zenith Bank, FirstBank, UBA
- OPay, PalmPay, Kuda, Moniepoint, Sterling / OneBank
- any other bank

A bank is detected only from the statement header, and only when exactly one bank matches. If a layout isn't recognised, the app asks you to map the columns.

A bank will be marked as verified only once a sanitised fixture and a test for its layout exist.

Other known limitations:
- PDF table reconstruction is heuristic. Unusual layouts (rotated pages, tables without a header row) may need manual mapping or may not import.
- Categories and counterparties come from keyword rules, so many rows end up as *Uncategorized* or *Transfers*.
- There is no OCR, no `.xls` support and no currency conversion. Non-naira statements are shown in their own currency.
- Timestamps aren't used, so there is no time-of-day analysis.
- The synthesised music sounds different across devices, and the iOS silent switch mutes it.

## Contributing

Contributions are welcome, especially layout support for more banks.

1. Open an issue describing the problem or the statement **layout**: column titles, date format, and how debits and credits are shown. **Never attach, paste or screenshot a real bank statement**, even a partly redacted one.
2. For a new layout, add a synthetic fixture (see `scripts/make-fixtures.mjs`) and a test in `tests/`.
3. Run `npm run build`, `npm test` and `npm run test:e2e` before opening a pull request.
4. Keep the engine in `src/lib` pure and deterministic, keep money in integer kobo, and never log or store statement content.

Real statements used for local testing belong in a `statements/` folder, which `.gitignore` excludes.

## License and disclaimer

No open-source license has been added yet, so all rights are reserved by the author for now. Please open an issue if you'd like to reuse the code.

OwoWrapped is an independent project. It is not affiliated with, endorsed or sponsored by any bank, fintech or Spotify. It is for entertainment only. It is not financial advice or a credit assessment, and results may be inaccurate.
