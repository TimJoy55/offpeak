# Offpeak

A Melbourne Hackathon 2026 prototype connecting restaurant capacity with diners seeking off-peak discounts.

## Status

Application source is written. **Not deployment-ready yet.** Local `npm run typecheck`, `npm run lint`, `npm run build`, local D1 migration, worker startup, and the API-backed integration suite now succeed in this workspace. The app has not been browser-tested end to end in this environment and has not been deployed, so do not describe this revision as a completed submission.

## Team

Solo participant: Vikas Nambiar. Confirm the exact registered name and email before submission.

## Features implemented in source

- Phone-number and simulated one-time-code diner sign-up/login; profile and rewards.
- Restaurant discovery, cuisine/search filters, offer details, capacity limits and unique claim codes.
- Separate restaurant and admin login screens with server-side authorization.
- Restaurant applications, approval/rejection, detail editing, timed offers and pause/resume.
- Staff-confirmed bills, diner review, correction requests, simulated successful and failed payments.
- 10% commission on discounted bill; restaurant earnings and platform activity.
- $1 paid = 1 point, 500 points = $10 future credit, transaction history.
- D1-backed accounts, sessions, offers, claims, payments and credit exchanges.

## Technology

React 19, TypeScript, Vinext, Vite, Tailwind CSS, shadcn/Radix UI, Lucide, Cloudflare Workers, D1 SQLite and Drizzle ORM. Versions are recorded in `package.json` and the supplied lockfile. No payment, SMS, or AI API is required at runtime.

## Run locally

Use Node.js 24 (minimum 22.13). npm remains the starter's declared manager.

Fresh-clone verification order:

1. Install dependencies: `npm ci`
2. Static checks: `npm run typecheck` then `npm run lint`
3. Build the worker bundle: `npm run build`
4. Apply the checked-in Drizzle migration to the local D1 database once:
   `node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --persist-to .wrangler/state --config dist/server/wrangler.json --file drizzle/0000_careful_major_mapleleaf.sql`
5. Start the local API worker in terminal A: `npm start`
6. In terminal B, run the integration suite against the live worker:
   PowerShell: `$env:OFFPEAK_BASE_URL='http://127.0.0.1:8787'; npm test`

The integration tests require the running API from step 5; they are not a pure unit-test suite. The tracked migration set currently consists of `drizzle/0000_careful_major_mapleleaf.sql` plus `drizzle/meta/_journal.json` and `drizzle/meta/0000_snapshot.json`.

Do not apply the same migration repeatedly to the same local state directory. For isolated verification, use a different `--persist-to` path such as `.wrangler/state-readiness-20260913` so your existing development database remains untouched. When schema changes are made, regenerate migrations with `npm run db:generate` and commit the updated `drizzle/` SQL and metadata.

`.openai/hosting.json` declares the logical `DB` binding for the reserved Sites project. The built app is a Cloudflare Worker with a D1 binding, so a generic static or Next.js host is not supported. Use the production Worker template, `wrangler.production.jsonc`, after creating a separate remote D1 database.

## Deployment preparation

Do not use `.wrangler/state` or either isolated test state for production. A new remote D1 database starts empty, so no automated-test records are copied.

1. Authenticate Wrangler with a Cloudflare account that can manage Workers and D1, using an interactive login or a secret CI token with only the required account permissions. The app itself has no runtime environment variables or secrets.
2. Build: `npm run build`
3. Create a new Oceania-hosted D1 database and add its binding to the production template. Choose a unique database name if the example is already taken:
   `node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 create offpeak-production --location oc --binding DB --update-config --config wrangler.production.jsonc`
4. Apply the checked-in migration to that new remote database exactly once:
   `node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute offpeak-production --remote --file drizzle/0000_careful_major_mapleleaf.sql`
5. Deploy the built Worker and static assets:
   `node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js deploy --config wrangler.production.jsonc`
6. Open the `workers.dev` URL printed by Wrangler. Its first request initializes the demo accounts, three fictional restaurants, and temporary offers in the new remote D1 database.

The default Worker URL is public. The GitHub repository can remain private; a public app URL is appropriate for judge access. Do not add Cloudflare Access unless judges are separately provisioned, because it would block unauthenticated diner sign-in.

## Live application

Not deployed. A private Site identity has been reserved; its source repository is not the private GitHub repository required by the hackathon. A judge-accessible deployment and separate private GitHub repository are still needed.

## Judge accounts (temporary demo credentials only)

- Diner: enter any test phone number such as `+61400000001` and a display name. The generated demo verification code is shown in the UI and expires after five minutes. No real SMS is sent.
- Restaurant: `owner@offpeak.demo` / `OffpeakDemo26!`
- Administrator: `admin@offpeak.demo` / `OffpeakAdmin26!`

The initial database seeds three fictional restaurants with temporary offers. They expire 24 hours after the first request initializes the hosted database. For judging after expiry, sign in as the restaurant demo account, open Restaurant dashboard, and create an approved restaurant's new offer with a future device-local start/end window. All timestamps are stored as UTC ISO strings and displayed in Melbourne time; offer form inputs explicitly use the device timezone.

These are intentionally disclosed demo accounts, not production credentials. They must not be reused for a real service. New restaurant passwords use salted PBKDF2. Server sessions use random tokens with only hashes persisted, `HttpOnly` cookies, and expiry. Simulated diner verification intentionally does not establish ownership of a real phone number.

## Product and accounting decisions

All money is stored in integer AUD cents. Discounted bill is rounded once to cents. Commission is 10% of the discounted bill, before loyalty credit; the restaurant receives the other 90%. Loyalty credit is platform-funded, so it does not reduce restaurant earnings. Gross commission minus funded credit is the platform's net contribution before other costs; it can be negative on a redemption. Points are whole dollars actually paid after credit, rounded down per transaction. No points on credit-funded amounts.

These credit and rounding policies are prototype assumptions because the guide does not specify them. One claim per diner per offer. Claims can be made before a window starts; staff can only prepare the bill during the window. A claim snapshots its discount and expiry. Pausing an offer stops new claims; existing claims remain redeemable. Payment must complete before expiry.

Payments are immutable receipts with a unique claim ID. Account balances are derived from transactions and redemption records. Conditional SQL inserts protect capacity, duplicate payment, and loyalty balance checks. Financial operations do not trust client-supplied totals. The diner supplies the last-reviewed bill amount so a changed bill requires review.

## Main AI tools used

ChatGPT / Codex for product planning, interface and backend code, documentation, and pricing checks. An AI asset-search assistant located candidate food photography. No prompts need to be submitted under the final instructions.

## Third-party assets

Photos are remote Unsplash candidates and require loading and reuse verification before submission:
- Pizza: Kouji Tsuru, https://unsplash.com/photos/a-pizza-sitting-on-top-of-a-white-plate-on-a-table-EEw_euikNrw
- Dumplings: Huzaifa Bukhari, https://unsplash.com/photos/a-wooden-bowl-filled-with-dumplings-and-vegetables-NxpzvLb0ZWU
- Curry: https://images.unsplash.com/photo-1690915475414-9aaecfd3ba74 ; photographer/source attribution still to verify.

Restaurants are fictional sample data, not affiliated with the photographs or real venues.

## Known limitations / remaining work

- Browser QA is still required; this workspace verified the API journey and local worker startup, not end-to-end browser interaction.
- Remote photography was found but could not be downloaded or visually verified here.
- No real SMS, money movement, payouts, refunds, reservations, geolocation, fraud service, or production rate limiting.
- Demo admin credentials are publicly documented; this is a judging prototype only.
- One owner login manages restaurant activity; granular staff invitations are not implemented.
- Restaurant/admin accounts currently use the `users.phone` field as an email login identifier, and there is no separate restaurant contact-phone field yet.
- No deployed URL, GitHub organiser invitation, final submission commit, or form submission yet.
- Optional WebMCP offer filtering is feature-detected; no supported validation context was available.

## Background IP

No participant-owned pre-existing application was provided. The project uses the supplied Sites starter and third-party open-source libraries; disclose these rather than claiming every file was authored from scratch. Confirm the participant's Background IP declaration before submitting.
