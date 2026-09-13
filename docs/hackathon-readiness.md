# Offpeak Hackathon Readiness

Audit date: 13 September 2026 (Melbourne/Sydney time)

## Scope and sources

- Organiser material considered:
  the attached challenge guide plus the user-supplied requirement summary for this verification stage.
- Submission-phase tasks intentionally excluded from this stage:
  deployment, private repository sharing, organiser invitation, final push, and form submission.
- Data-preservation rule followed:
  verification used isolated local D1 state instead of the existing default `.wrangler/state` database.
- Limitation:
  browser automation was not available in this Codex session, so browser claims below are separated from API evidence.

## Test environment used

- Build: `npm run build`
- Isolated local D1 path: `.wrangler/state-planner-verify`
- Migration applied once to isolated state:
  `drizzle/0000_careful_major_mapleleaf.sql`
- Local verification worker:
  `http://127.0.0.1:8788`
- Integration test target:
  `OFFPEAK_BASE_URL=http://127.0.0.1:8788`
- Focused planner unit test:
  `node --test tests/offer-planner.test.mjs`
- Data preservation outcome:
  the existing default local database was not reset or deleted
- Residual sample data:
  the isolated readiness database now contains seeded demo data plus test-created restaurants, offers, claims, payments, and redemptions

## What is API-verified

| Requirement | Status | Evidence |
| --- | --- | --- |
| Diner code-login flow | `API verified` | `tests/offpeak.integration.test.mjs` signs diners in through `sendCode` and `verifyCode` against the live worker. |
| Restaurant registration, admin approval, and offer creation | `API verified` | Integration tests register new restaurants, approve them as admin, reject pending offer creation before approval, and create approved offers. |
| Offer discovery, claim, sold-out enforcement, pause/resume, and expiry guards | `API verified` | Integration tests verify public discovery, successful claim, sold-out rejection, paused-offer rejection, resume recovery, and expired-offer rejection. |
| Bill preparation and stale-bill protection | `API verified` | Integration tests verify staff bill preparation, diner review state, and stale `expectedBill` rejection when the restaurant updates the amount. |
| Payment failure retry, duplicate-payment guard, and persisted financial totals | `API verified` | The ready-bill payment test simulates a declined payment before charging, retries successfully, then confirms a later duplicate pay attempt creates no extra receipt and no extra financial effects. |
| Loyalty earning, single 500-point redemption, later credit spend, and contested credit use | `API verified` | Integration tests assert persisted balances and transaction totals after earn, redeem, later credit use, and concurrent attempts to spend one available credit balance. |
| Restaurant/admin editing and protected-data scoping | `API verified` | Integration tests verify owner edit, admin edit, restaurant-to-restaurant access denial, diner-to-restaurant access denial, foreign billing denial, and diner isolation on claims and payments. |
| Parallel-request guards | `API verified` | Integration tests run parallel claim, pay, and redeem requests and assert final stored counts and totals rather than relying on response status alone. |
| Offer-time submission and display basis | `API verified` | A focused regression runs device-local conversion in `America/New_York`, verifies the resulting UTC instant, confirms Melbourne display time, and rejects timezone-less API timestamps. |
| Wallet-lock replacement release | `API verified` | A focused regression confirms an expired holder's release cannot remove a replacement lock; database-level conditional balance and duplicate-payment writes remain the correctness guards if a lease expires. |

## What is unit-verified in local code

| Feature | Status | Evidence |
| --- | --- | --- |
| Offer planner example economics | `Unit verified` | `tests/offer-planner.test.mjs` asserts the documented `$50` bill, `30%` discount, `$15` variable cost, `10` diners case produces `$35` discounted bill, `$3.50` commission, `$31.50` restaurant receipts, `$16.50` contribution per diner, and `$165` total contribution. |
| Offer planner cent rounding | `Unit verified` | `tests/offer-planner.test.mjs` checks non-round dollar inputs and confirms the planner uses the same cent rounding as `totals()` for discounted bill, commission, and restaurant net. |
| Offer planner invalid inputs and negative contribution | `Unit verified` | `tests/offer-planner.test.mjs` rejects invalid diner counts, invalid money values, invalid discounts, and confirms negative contribution is explicitly flagged rather than labelled profit. |
| Planner-to-offer prefill mapping | `Unit verified` | `tests/offer-planner.test.mjs` verifies the planner's selected discount and target diner count map to the publish-form `percent` and `capacity` draft values without publishing anything. |

## User-reported manual verification

The following was reported as manually tested by the project user. It is recorded separately from automated evidence and was not re-executed in this environment:

- Sold-out display.
- Simulated payment failure followed by a successful retry.
- A 40% discount with the correct 10% platform commission.
- Points redemption followed by use of the resulting dining credit.
- Role-specific navigation, dashboard refresh, Back/Forward, logout, and toast dismissal.
- Restaurant planner usability and layout still need manual browser review; this audit does not claim that review happened.

## Deployment preparation

- Supported hosting route: Cloudflare Workers using the Vinext output in `dist/server` and static assets in `dist/client`, with Cloudflare D1 bound as `DB`.
- Production configuration: `wrangler.production.jsonc` is a credential-free template. Creating the separate remote D1 database with Wrangler updates that file with the real binding ID.
- Production data: the remote database must be newly created and migrated from `drizzle/0000_careful_major_mapleleaf.sql`; do not import `.wrangler/state` or isolated test state.
- Runtime configuration: no application environment variables or secrets are required. Wrangler deployment requires authenticated Cloudflare account access or a scoped secret CI token; do not commit or print token values.
- Demo initialization: the first deployed request calls the existing idempotent seed routine, creating demo restaurant/admin accounts and three temporary offers. The offers expire 24 hours after that first initialization.
- Judge access: share the deployed `workers.dev` URL. Diners use a test phone number and displayed demo code; restaurant and admin judges use the documented demo credentials. The restaurant demo account creates fresh future offers after seeded offers expire.
- Visibility: the Worker URL is public for judge access; repository visibility remains private. Cloudflare Access is not configured.

## What is implemented but not browser-verified here

| Area | Status | Notes |
| --- | --- | --- |
| Melbourne-after-hours discovery redesign, featured-offer hero filters, and state-aware offer cards | `Not browser-verified` | Implemented in `app/page.tsx`, `lib/discovery-core.js`, and `app/globals.css`; static checks, build, and focused filter tests passed locally, but no browser session in this environment confirmed the final visuals, hover/focus behaviour, or viewport composition. |
| Restaurant dashboard visual redesign, planner composition visual, and publish drawer prefill flow | `Not browser-verified` | Existing planner arithmetic remains unit-tested and backend/API flows remain integration-tested. The new layout, animated planner composition, drawer focus flow, and mobile usability still need manual browser confirmation. |
| Restaurant application UI -> admin approval UI -> offer creation UI | `Not browser-verified` | API flow is verified, but no browser session confirmed field labels, validation copy, navigation, or visual success states. |
| Restaurant planner UI -> publish-form prefill -> explicit publish flow | `Not browser-verified` | The local planner math and prefill helper are unit-tested, but no browser session confirmed the slider, numeric input sync, scroll/jump behaviour, or responsive layout. |
| Diner discovery/claim/review/payment/rewards UI | `Not browser-verified` | API flow is verified, but not the rendered user journey or mobile layout. |
| Sold-out display, offer-time clarity, pause/resume indicators, rejection messaging | `Not browser-verified` | Logic is present and API guards were exercised, but UI wording and state presentation were not validated in-browser. |
| Restaurant phone screenshot issue | `Not reproduced` | No browser evidence confirmed the reported issue. Restaurant/admin auth still uses `users.phone` as an email identifier; this is documented here, not treated as a justification for an auth/schema rewrite. |
| Role-specific navigation, URL views, toast close controls, and transaction labels | `Not browser-verified` | Implemented in the client, but browser refresh, direct-link, Back/Forward, and role-specific presentation still require manual validation. |

## What remains untested or only code-inspected

| Area | Status | Notes |
| --- | --- | --- |
| Full browser journey across desktop and restaurant-phone layouts | `Untested in this environment` | No automation tool or installed local browser runner was available to execute it here. |
| Device-local DST transition UI | `Untested in this environment` | The form rejects skipped/repeated local times in code, but its browser copy and behaviour across real device timezones still need manual review. |
| Visual polish and accessibility details | `Untested in this environment` | Requires manual browser review. |
| Remote image licensing and fit review | `Untested in this environment` | Source links are documented, but assets were not downloaded or visually rechecked here. |

## Browser-automation limitation

- No browser automation tool was exposed to this Codex session.
- `@playwright/test` was referenced in the lockfile but not resolvable from the installed workspace packages.
- No local `msedge` or `chrome` command was available from this shell session.

Because of that limitation, this audit does not claim browser verification.

## Manual browser checklist

- Restaurant applies with a fresh email/password and sees a pending state.
- Admin approves that restaurant and the restaurant can then create, edit, pause, and resume an offer.
- Admin rejects a different restaurant and its offer disappears from public discovery.
- Diner signs in, finds the approved offer, claims it, and sees sold-out messaging when capacity is reached.
- Restaurant prepares a bill, diner reviews it, simulated payment failure leaves balances unchanged, retry succeeds, and a further pay attempt does not create a second receipt.
- Diner earns 500 points, redeems once, spends the resulting $10 credit on a later payment, and sees updated wallet totals.
- Offer cards and detail views clearly show start/end timing in Melbourne time and make expiry obvious.
- Restaurant dashboard shows actual summary cards, planner estimates, discount comparison, offer-state buckets, claim queue, and reconciled transaction breakdowns on both desktop and mobile layouts.
- Planner slider and numeric discount input stay aligned, negative contribution is visually distinct, and the copy still says these are estimates rather than forecasts or guaranteed profit.
- "Create this offer" copies the selected discount and target diner count into the publish form, then the owner still has to choose the approved restaurant if needed, set timing, review terms, and publish manually.
- Discovery hero keeps search and the first offer row visible at a typical desktop viewport, featured-offer filtering feels clear, and reduced-motion behaviour is acceptable on both desktop and mobile.
- Discovery cards distinguish live, claimed, sold-out, and upcoming states from real data, and an already-claimed diner offer shows "View my offer" instead of inviting a second claim attempt.
- Restaurant dashboard uses the compact title/action row, planner-first layout, publish drawer, and money-composition visual without obscuring bill preparation, claims, or transaction reconciliation.
- One restaurant cannot view or act on another restaurant's protected records, and diners cannot view another diner's claims or receipts.
- As each role, confirm the URL uses `?view=...`, refresh retains its authorized dashboard, Back/Forward restores views, direct protected links resolve after authentication, logout returns to Discover, and toast close buttons work.

## Remaining blockers before deployment

- Browser verification is still outstanding.
- The restaurant-phone screenshot issue is documented but not reproduced.
- Remote image provenance and fit still need a final human check before submission packaging.
- Deployment still requires a Cloudflare account with Workers and D1 access, approval to create the new remote D1 database, and approval to publish a public `workers.dev` URL.
