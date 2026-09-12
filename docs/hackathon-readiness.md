# Offpeak Hackathon Readiness

Audit date: 13 September 2026 (Melbourne/Sydney time)

## Scope and sources

- Organiser requirements used here:
  The attached Challenge & Participant Guide outline was partially accessible in this environment and matched the confirmed core requirements for diner auth, discovery, restaurant portal, admin portal, transactions, and loyalty.
- Submission-phase organiser requirements kept separate from this stage:
  private GitHub repo setup, organiser collaborator access, deployment, final commit hash, and form submission are later submission tasks, not part of the code changes below.
- User instructions for this stage:
  inspect the existing repo, preserve local data and architecture, verify/fix core functionality, record evidence here, avoid deployment/publication/commit/push.
- Limitation:
  the Final Submission Instructions PDF was not cleanly machine-extractable here, so this audit uses the confirmed requirement summary from the user request plus the accessible guide outline.

## Verification summary

Legend: `verified working`, `implemented but unverified`, `missing`, `failing`.

| Requirement | Status | Evidence |
| --- | --- | --- |
| Diner sign up/sign in with phone and verification-code style flow | `verified working` | UI and API flows exist in `app/page.tsx` and `app/api/offpeak/route.ts` (`sendCode`, `verifyCode`). Runtime verified by `tests/offpeak.integration.test.mjs` in the core-journey and role-misuse tests. |
| Diner profile / loyalty balance visibility | `verified working` | Wallet UI in `app/page.tsx`; balance calculation in `lib/server.ts` and API response in `app/api/offpeak/route.ts`. Runtime verified after successful payments and redemption in the core integration test. |
| Discovery of restaurants, discounts, validity times, and claims | `verified working` | Discovery UI in `app/page.tsx`; approved-offer query and `claim` action in `app/api/offpeak/route.ts`. Runtime verified by discovering and claiming a newly approved offer in the core integration test. |
| Restaurant portal login, registration, offer creation/management, claimed-offer activity, bill confirmation | `verified working` | Restaurant UI in `app/page.tsx`; `portalLogin`, `registerRestaurant`, `createOffer`, `toggleOffer`, and `bill` in `app/api/offpeak/route.ts`. Runtime verified across the core journey, including pending-registration rejection before approval. |
| Admin portal authorised access, application review, partner visibility, platform activity | `verified working` | Admin UI in `app/page.tsx`; `reviewRestaurant` and admin-scoped reads in `app/api/offpeak/route.ts`. Runtime verified by approving newly registered restaurants and by unauthenticated rejection coverage in the negative-path test. |
| Payment flow with 10% platform commission and 90% restaurant net | `verified working` | Money logic in `lib/business.ts`; `pay` action in `app/api/offpeak/route.ts`. Runtime verified in the core integration test with assertions on `commission` and `restaurant_net`. |
| Loyalty earning, 500-point redemption, and applying $10 credit on a later transaction | `verified working` | `balances` in `lib/server.ts`; `redeem` and `pay` in `app/api/offpeak/route.ts`; wallet UI in `app/page.tsx`. Runtime verified in the core integration test across earn -> redeem -> spend-credit-later. |
| Admin/restaurant editing of restaurant information | `implemented but unverified` | `editRestaurant` exists in `app/api/offpeak/route.ts` and modal editing exists in `app/page.tsx`, but this specific action was not exercised in runtime tests today. |
| Pending/rejected visibility rules | `implemented but partially verified` | Pending restaurants cannot create offers: verified in the core integration test. Discovery/query filters for approved restaurants are implemented in `app/api/offpeak/route.ts`. Rejected-state runtime behavior was not exercised today. |
| Paused offers and expired offers | `implemented but unverified` | `toggleOffer` and expiry guards exist in `app/api/offpeak/route.ts`, and time display exists in `app/page.tsx`, but these branches were not explicitly run today. |
| Duplicate/repeated payments | `implemented but partially verified` | The `transactions_claim` unique index in `db/schema.ts` and the `NOT EXISTS` guard in `app/api/offpeak/route.ts` protect against repeats. Failed payment then successful retry was verified; a second successful pay attempt on the same claim was not explicitly tested. |
| Concurrent over-capacity claims / credit overspend / payment races | `implemented but unverified` | SQL guard clauses and unique indexes exist in `app/api/offpeak/route.ts` and `db/schema.ts`, but I did not run true concurrent stress tests against the local D1 database today. |
| Offer-time interpretation and timezone clarity | `implemented but partially verified` | Times are stored as UTC ISO strings and displayed in Melbourne time in `app/page.tsx`. API behavior was exercised with active windows; visual clarity in the browser was not tested today. |
| Restaurant phone-number handling from the user observation | `implemented but unverified / follow-up needed` | Diner phone numbers are treated as strings and preserve `+` plus leading zeroes after normalization in `sendCode`. Restaurant/admin logins still overload `users.phone` as an email identifier and there is no dedicated restaurant contact-phone field, so the reported restaurant phone-format issue could not be directly reproduced or safely fixed without a schema/UI change. |
| Restaurant image upload option | `missing but optional` | No upload UI exists in `app/page.tsx`. This is outside the confirmed core requirements and was not prioritised. |

## Runtime evidence

Commands run in this workspace:

- `npm.cmd run typecheck`
  Result: passed.
- `npm.cmd run lint`
  Result: passed with two `@next/next/no-img-element` warnings for the intentional remote demo images in `app/page.tsx`.
- `npm.cmd run build`
  Result: passed.
- `npm.cmd run start`
  Result: local Wrangler worker started successfully on `http://127.0.0.1:8787`.
- `npm.cmd test`
  Result: passed. The new integration suite verifies:
  restaurant registration -> admin approval -> offer creation -> diner verification-code login -> discovery -> claim -> bill preparation -> simulated payment failure path -> successful payment -> commission + restaurant earnings -> 500 points earned -> redemption -> later credit usage.

## Changes made

- Rewrote `app/api/offpeak/route.ts` into a typed, equivalent version so `req.json()` payload handling passes strict TypeScript checks without changing the core architecture.
- Added `typecheck` and `test` scripts to `package.json`.
- Added `tests/offpeak.integration.test.mjs` to cover the core organiser journey plus high-value edge cases:
  cross-site rejection, unauthorised role misuse, duplicate/sold-out claims, stale bill confirmation, loyalty redemption, and later credit application.
- Updated `app/page.tsx` to use `next/link` for root navigation so lint passes cleanly apart from the intentional image warnings.
- Updated `README.md` to replace stale “build/install not working” claims with today’s verified local results and remaining limitations.

## Remaining blockers and follow-ups

- Browser QA is still outstanding. I verified the live API flow through the running local worker, not through browser automation.
- The restaurant phone-number observation remains unresolved because restaurant/admin accounts still use `users.phone` as an email login identifier and there is no dedicated restaurant contact-phone field yet.
- True concurrent race testing for claim capacity and credit/payment overspend is still unverified.
- The app is still not deployed and submission-phase tasks remain undone.

## Suggested next manual steps

- Open the local app in a browser and manually confirm the main UI states, especially offer time display, admin edit flows, and paused/rejected offer behavior.
- Decide whether restaurant applications need a real contact-phone field before final submission; if yes, add it as a separate schema field rather than reusing `users.phone`.
- If you want stronger confidence on concurrency, run parallel clients against the `claim`, `pay`, and `redeem` endpoints.
