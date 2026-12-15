# Offpeak

Offpeak is a Melbourne dining prototype that helps restaurants attract diners during quieter service windows. Diners discover time-limited offers, claim a unique code, have the restaurant prepare a bill, review the discount, and complete a simulated payment. Restaurants can apply, manage their venue, create timed offers, and track earnings; administrators approve or reject restaurant applications.

## Live project

- Live app: https://offpeak.vikasnambiar01.workers.dev
- Private source repository: https://github.com/TimJoy55/offpeak

Cloudflare Workers and a separate remote D1 database are provisioned, migrated, and deployed. The public app URL is intended for judge access.

## Core features

- Separate diner sign-up and login using a simulated phone verification code; no SMS is sent.
- Interactive Melbourne restaurant discovery with search, cuisine filters, and Melbourne-time filters for available-now and later-today offers.
- A compact featured-offer carousel that ranks a small set of relevant offers; the catalogue below it retains all matching offers.
- Time-bounded offers, claim capacity, unique claim codes, claim status, and duplicate-claim protection.
- Restaurant application, administrator approval/rejection, venue editing, offer creation with an optional image attachment, and pause/resume controls.
- Staff bill preparation, diner bill review/correction, simulated declined-payment and successful-payment paths, receipts, and transaction history.
- Restaurant and administrator dashboards with earnings, activity, and offer-management views.
- Diner rewards: one point per whole AUD dollar paid; 500 points can be exchanged for $10 dining credit.

## Offer-economics planner

The restaurant offer-economics planner is Offpeak's differentiator. An owner supplies a target number of additional diners, an expected original bill, estimated variable cost per diner, and discount percentage. Offpeak transparently calculates the discounted bill, platform commission, restaurant receipts, estimated contribution per diner, and total estimated contribution. It also compares discount options and can prefill a draft offer.

These are transparent owner-input estimates only. The planner is not AI forecasting, does not use restaurant performance data, and does not promise profit or demand.

## Judge demo access

- Diner sign-up: choose **Sign up**, enter a test phone number and a display name, then enter the demo code displayed in the app. No real SMS is sent. Use a new test number for a fresh account.
- Diner login: choose **Log in** and enter a phone number that has already signed up.
- Restaurant: `owner@offpeak.demo` / `OffpeakDemo26!`
- Administrator: `admin@offpeak.demo` / `OffpeakAdmin26!`

The seeded demo offers are temporary. If they have expired, sign in with the restaurant demo account, open the Restaurant dashboard, and create a new offer for an approved restaurant with a future start and end time. Times are stored as UTC and shown in Melbourne time; the offer form accepts device-local date/time input and converts it explicitly.

## Accounting model

Amounts are stored as integer AUD cents. The diner discount is rounded once to cents. The platform commission is 10% of the discounted bill; the restaurant receives the remaining 90% of that discounted amount. Dining credit is platform-funded, so it does not reduce restaurant earnings. Points are earned only on the amount the diner actually pays after any credit is used.

This is a hackathon accounting model, not a payment, settlement, payout, refund, or tax system.

## Run locally

Requirements: Node.js 22.13 or newer (Node 24 used in the hosted build) and npm.

In PowerShell, use `npm.cmd` because this workstation's execution policy blocks `npm.ps1`:

```powershell
npm.cmd ci
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --persist-to .wrangler/state --config dist/server/wrangler.json --file drizzle/0000_careful_major_mapleleaf.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --persist-to .wrangler/state --config dist/server/wrangler.json --file drizzle/0001_add_offer_image.sql
npm.cmd start
```

In a second PowerShell window, run the API-backed tests against the running local Worker:

```powershell
$env:OFFPEAK_BASE_URL='http://127.0.0.1:8787'
npm.cmd test
```

Apply each local migration only once per state directory. Do not use local state as production data.

## Deploy

Deploys are automatic. Cloudflare Workers Builds is connected to this repository, and every push to `main` builds and deploys two Workers that share the `offpeak-production` D1 database:

- `offpeak`, the public URL https://offpeak.vikasnambiar01.workers.dev
- `offpeak-melbourne-2026`, which also builds a preview for every pull request. Previews use the production database too, so anything done on a preview writes to live data.

Database migrations are not applied by the build. Run any new migration against the remote database (below) before merging the code that needs it.

To deploy by hand instead: the production Worker configuration is `wrangler.production.jsonc` and targets the provisioned remote D1 database. From this repository:

```powershell
npm.cmd run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --remote --config wrangler.production.jsonc --file drizzle/0001_add_offer_image.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js deploy --config wrangler.production.jsonc
```

The `0001_add_offer_image.sql` migration is required before deploying the image-attachment change. It adds a nullable column and must be executed once against the intended remote D1 database.

For Cloudflare Workers Builds, use `npm run build` as the build command and the same Node/Wrangler command above as the production deploy command. Do not use the generated `dist/server/wrangler.json` for production because it contains the local development binding.

## Reset demo data

The integration tests create restaurants, diners, offers and payments. If they were run against the production Worker, those records show up in discovery. `scripts/demo-data/` holds two SQL files for clearing them:

- `preview-test-data.sql` is read-only. It counts what would be removed and lists the restaurants that would be deleted and kept.
- `reset-demo-data.sql` deletes restaurants whose owner email ends in `@example.com` (every test restaurant), diners named the way the tests name them (for example `Primary Diner 1234`), and everything that hangs off them. It then gives Little Naples, Saffron Social and The Dumpling Room a fresh 30-day offer if they have no open one. The demo owner and admin accounts are kept. Running it twice changes nothing the second time.

Always run the preview first and check the list of restaurants to delete:

```powershell
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --remote --config wrangler.production.jsonc --file scripts/demo-data/preview-test-data.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --remote --config wrangler.production.jsonc --file scripts/demo-data/reset-demo-data.sql
```

Swap `--remote --config wrangler.production.jsonc` for `--local --persist-to .wrangler/state --config dist/server/wrangler.json` to try it on local data. Deletes cannot be undone, so take a D1 backup first (`wrangler d1 time-travel info offpeak-production` shows the restore point). Point integration tests at a local Worker, not production, to keep the live data clean.

## Technology

- React 19, TypeScript, Vinext, Vite, Tailwind CSS, shadcn/Radix UI, and Lucide.
- Cloudflare Workers, Cloudflare D1 (SQLite), Drizzle ORM, and Wrangler.
- No live payment provider, SMS provider, or AI API is required at runtime.

## AI and third-party disclosures

- Main AI tools: ChatGPT and Codex, used for product planning, interface and backend development, documentation, and pricing research.
- Material third-party components: the supplied Sites starter; React, Vinext/Vite, Tailwind CSS, shadcn/Radix UI, Lucide, Cloudflare Workers/D1, Drizzle ORM, and the dependencies recorded in `package.json` and `package-lock.json`.
- The currently used remote photographs have verified Unsplash source pages and are marked free to use under the Unsplash License: Pizza — Kouji Tsuru, https://unsplash.com/photos/a-pizza-sitting-on-top-of-a-white-plate-on-a-table-EEw_euikNrw; Curry — Filipp Romanovski, https://unsplash.com/photos/a-table-topped-with-bowls-of-soup-and-rice-ltIJawWqI-w; Dumplings — Huzaifa Bukhari, https://unsplash.com/photos/a-wooden-bowl-filled-with-dumplings-and-vegetables-NxpzvLb0ZWU. Attribution is included voluntarily. The Unsplash License permits broad use, including commercial use, but does not remove the need to consider third-party rights depicted in an image.

The restaurants are fictional demo venues and are not affiliated with the photographs.

## Verification status

- **Unit verified:** discovery-filter and offer-economics planner tests, including planner rounding, validation, negative-contribution handling, comparisons, and draft-offer mapping. The mocked wallet lock-release regression is also a unit test.
- **API integration verified locally:** the current 17-test suite covers restaurant onboarding/approval, offer creation, claim/capacity, billing, declined-payment retry, duplicate guards, 10% commission, restaurant earnings, points, redemption, credit use, time zones and role isolation.
- **Browser verified locally:** diner sign-up/code verification/claim hand-off; restaurant sign-in and device-local date/hour/minute selection; administrator sign-in/dashboard access.
- **User-reported browser verification:** payment, commission, loyalty redemption, credit use, navigation, and logout on an earlier hosted UI.
- **Still unverified on the current rendered UI:** showcase/pointer animation quality, responsive presentation, and browser file-picker upload through to discovery. Local checks also do not prove the documented public Worker currently serves this build.

See [hackathon readiness](docs/hackathon-readiness.md) for the evidence classification and final manual checklist.

## Limitations

- Simulated phone verification and payments only; no real SMS, payment collection, payouts, refunds, reservations, geolocation, fraud controls, or production rate limiting.
- One owner login manages restaurant activity; granular staff invitations are not implemented.
- Restaurant and admin email identifiers are stored in the current `users.phone` field; there is no separate restaurant contact-phone field.
- Offer photos are optional inline JPEG, PNG, or WebP attachments capped at 500 KB. This prototype stores them in D1; a production service should use object storage and moderation instead.
- Showcase animations and final browser UI need manual confirmation.
- Production test/demo records should be reviewed and cleaned before a polished judge presentation.

## Background IP

- Team name: **Offpeak**
- Participant: **Vikas Pradeep Nambiar** (`vikasnambiar01@gmail.com`)
- Contact: **+61 434696079**
- Background IP declaration: **The participant declares no Background IP.**
