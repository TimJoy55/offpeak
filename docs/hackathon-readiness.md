# Offpeak Hackathon Readiness

Deadline: 13 September 2026, 11:00 PM Melbourne time.

## Current delivery facts

- Public deployment: https://offpeak.vikasnambiar01.workers.dev
- Private source repository: https://github.com/TimJoy55/offpeak
- Cloudflare Workers and a separate remote D1 database are provisioned, migrated, and deployed.
- Do not describe earlier verification as a complete check of the current frontend: subsequent UI changes require a fresh browser pass.

## Evidence classification

| Area | Classification | Evidence / scope |
| --- | --- | --- |
| Discovery time filters, featured-offer selection/ranking, and planner arithmetic | Unit verified | Focused tests in `tests/discovery-filters.test.mjs` and `tests/offer-planner.test.mjs`. These cover filter logic, featured ranking, rounding, validation, negative contribution, comparisons, and planner-to-offer drafting. |
| Wallet lock release | Unit verified | The lock-release regression is a mocked unit test in `tests/offpeak.integration.test.mjs`; it is not an API or browser test. |
| Core restaurant-to-admin-to-diner-to-payment journey | API integration verified locally | The current 17-test local suite covers onboarding, approval, offer creation, claim, bill, declined payment/retry, duplicate protections, commission, restaurant net, loyalty redemption and credit use. |
| Diner sign-up/code verification/claim hand-off | Browser verified locally | Browser automation completed the rendered sign-up, displayed-code verification, claim and My offers hand-off. |
| Restaurant and administrator role entry | Browser verified locally | Browser automation completed restaurant sign-in, device-local date/hour/minute control selection, and administrator sign-in/dashboard access. |
| Homepage and static assets | API verified (earlier hosted check) | Earlier hosted HTTP/API verification passed. |
| Payment, 10% commission, loyalty redemption, credit use, navigation, and logout | User-reported browser verification | Reported manually by the project user on an earlier hosted UI. |
| Current showcase animations, responsive presentation, and browser image upload | Unverified | The current rendered UI still needs a final visual/responsive pass. The file-picker upload has not been browser-tested through publish and discovery. |

## Manual browser checklist for the current UI

- Re-run the current role and payment journey on the final public deployment after the final deployment; local verification does not prove the canonical hosted Worker is current.
- Confirm cuisine, search, Available now, and Later today filters update the featured carousel and complete catalogue coherently.
- Confirm carousel arrows, thumbnails, keyboard arrows, touch swipe, and showcase animations work without overlay/click conflicts.
- Confirm pointer illumination and reduced-motion behaviour are visually appropriate on desktop and mobile.
- Confirm offer details, claim state, sold-out state, and Melbourne-time start/end copy are understandable.
- Confirm restaurant and administrator sign-in, dashboard navigation, create/edit/pause/resume offer controls, and logout.
- Confirm restaurant offer creation accepts a JPEG, PNG, or WebP image under 500 KB, previews it before publishing, and shows it in discovery after the `0001_add_offer_image.sql` migration has been applied. This is currently unverified in a browser.
- Confirm the planner UI, comparison cards, and “Create this offer” prefill flow; verify it describes estimates, not forecasting or guaranteed profit.
- Confirm diner bill review, simulated failed payment, successful retry, receipt, points, redemption, and credit use in the rendered UI.

## Demo instructions for judges

- Diner: use **Sign up** with a new test phone number and a display name. Enter the code shown in the UI; no SMS is sent. Use **Log in** for an already registered test number.
- Restaurant: `owner@offpeak.demo` / `OffpeakDemo26!`
- Administrator: `admin@offpeak.demo` / `OffpeakAdmin26!`
- If seeded offers have expired: log in as the restaurant demo account, choose an approved restaurant, and create an offer with a future device-local window. The application stores UTC timestamps and displays Melbourne time.

## Submission safeguards and limitations

- The planner is based on owner-entered assumptions. It is not AI forecasting and makes no profitability or demand guarantee.
- Credit is platform-funded: it does not reduce restaurant net earnings. The restaurant receives 90% of the discounted bill after the 10% platform commission.
- Payment and SMS are simulated. There is no real payment processing, payout, refund, reservation, geolocation, fraud system, or production rate limiting.
- Optional offer images are stored inline in D1 and capped at 500 KB; production-grade object storage and content moderation are not implemented.
- Demo restaurants are fictional. The three currently used photographs have verified Unsplash source pages and are marked free to use under the Unsplash License; see `README.md` for the source links and third-party-rights caveat.
- Do not claim that the organiser invitation or submission form is complete until the participant confirms it.
- Do not deploy, change production data, invite collaborators, submit the form, commit, or push merely as part of documentation preparation.

## Information/actions still required before final submission

- Final commit hash made before the deadline.
- Confirmation of whether the organiser has been invited to the private repository; if not, the organiser account/email and permission requirement.
- Confirmation that the official submission form has been submitted; if not, the form URL/required fields and participant authorisation to submit.
- Final human review of the current browser UI, especially showcase animations and responsive behaviour.
- Confirmation that the canonical judge URL serves the intended Worker; `wrangler.production.jsonc` is configured for `offpeak-melbourne-2026`, not the documented `offpeak` Worker.
