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
| Homepage and static assets | API verified (earlier hosted check) | Earlier hosted HTTP/API verification passed. |
| Diner, restaurant, and administrator authentication | API verified (earlier hosted check) | Earlier hosted verification passed all three role login flows. |
| Claim, failed payment then retry, duplicate-claim rejection, and financial totals | API verified (earlier hosted check) | Earlier hosted verification passed these API-backed behaviours. |
| Payment, 10% commission, loyalty redemption, credit use, navigation, and logout | User-reported browser verification | Reported manually by the project user; not re-executed as the latest UI browser pass. |
| Current showcase animations and final frontend presentation | Unverified | Requires manual browser confirmation after the latest frontend changes. |

## Manual browser checklist for the current UI

- Confirm Sign up and Log in present the intended diner flows and show the correct unknown/existing-account guidance.
- Confirm cuisine, search, Available now, and Later today filters update the featured carousel and complete catalogue coherently.
- Confirm carousel arrows, thumbnails, keyboard arrows, touch swipe, and showcase animations work without overlay/click conflicts.
- Confirm pointer illumination and reduced-motion behaviour are visually appropriate on desktop and mobile.
- Confirm offer details, claim state, sold-out state, and Melbourne-time start/end copy are understandable.
- Confirm restaurant and administrator sign-in, dashboard navigation, create/edit/pause/resume offer controls, and logout.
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
- Demo restaurants are fictional. Photography provenance is not fully resolved; see `README.md` for known source links and outstanding attribution/reuse verification.
- Do not claim that the organiser invitation or submission form is complete until the participant confirms it.
- Do not deploy, change production data, invite collaborators, submit the form, commit, or push merely as part of documentation preparation.

## Information/actions still required before final submission

- Registered team name.
- Participant name, registered email, and submission contact details.
- Explicit Background IP declaration/confirmation from the participant.
- Final commit hash made before the deadline.
- Confirmation of whether the organiser has been invited to the private repository; if not, the organiser account/email and permission requirement.
- Confirmation that the official submission form has been submitted; if not, the form URL/required fields and participant authorisation to submit.
- Final human review of the current browser UI, especially showcase animations and responsive behaviour.
- Final photography provenance/reuse decision for the pizza, dumpling, and curry images.
