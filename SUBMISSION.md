# Offpeak submission checklist

Deadline: 13 September 2026, 11:00 PM Melbourne time.

This checklist separates completed local evidence from actions that must be completed by the participant. It does not authorise a deployment, commit, repository invitation, or form submission.

## Core challenge requirements

| Requirement from the Challenge & Participant Guide | Status | Evidence / remaining check |
| --- | --- | --- |
| Diner account: sign-up, sign-in, simulated phone verification, account access and points | Verified locally | Browser automation covered sign-up, displayed code, verification and account navigation. API integration covers the same auth flow. |
| Restaurant discovery: offer details, validity, discounts and claims | Verified locally | Browser automation covered discovery, details, claim, and My offers hand-off. Filters and ranking have focused unit tests. |
| Restaurant portal: registration, restaurant details, timed offers, offer management, claims and activity | Verified locally | API integration covers registration, approval gate, editing, create, pause/resume, claims and billing. Browser automation covered restaurant sign-in and date/hour/minute controls. |
| Administrator portal: applications, approval/rejection, restaurant information and activity | Verified locally | API integration covers approval, rejection, scoped access and admin data. Browser automation covered administrator sign-in/dashboard access. |
| Simulated transaction, 10% commission and restaurant remainder | Verified locally | API integration verifies failed-payment retry, duplicate-payment protection and cent-accurate totals. |
| Loyalty: $1 spent = 1 point; 500 points = $10 future credit | Verified locally | API integration verifies earn, single redemption and a single credit spend under concurrent requests. |
| Useful additional product thinking | Implemented | Owner-input offer-economics planner, Melbourne-time discovery filters, capacity and duplicate protections. The planner is an estimate, not AI forecasting or a profit guarantee. |

## Quality and judging readiness

| Judging area in the guide | Current position | Before final hand-off |
| --- | --- | --- |
| Technical execution (30%) | Typecheck and production build pass; lint has five non-blocking `img` optimisation warnings; 17 automated tests pass. | Confirm the deployed Worker and its D1 schema match this build. |
| Functionality & completeness (25%) | Full core journey is API-integration verified locally; role entry points and key rendered screens are browser-verified locally. | Re-run the demo on the final public deployment after the final deployment. |
| Innovation & problem solving (20%) | Planner explains the owner-entered economics behind an off-peak offer without overstating certainty. | Explain this differentiator in the presentation. |
| User experience & design (15%) | Discovery, claim flow, separate role portals and date/time controls were browser-checked locally. | Perform a final responsive/mobile and animation review. |
| Presentation & demonstration (10%) | A concise demo sequence and judge credentials are prepared below. | Rehearse using only current live data; create a future offer if seed offers have expired. |

## Evidence classification

- **Unit verified:** discovery filters, featured ranking, planner arithmetic/validation and the mocked wallet lock-release regression.
- **API integration verified locally:** restaurant onboarding and approval, offer creation, claim/capacity, bill correction, failed then successful payment, duplicate guards, commission/restaurant earnings, points, redemption, credit, role isolation and cross-site rejection.
- **Browser verified locally:** diner sign-up/code verification/claim hand-off; restaurant sign-in and device-local date/hour/minute selection; administrator sign-in/dashboard access.
- **User-reported browser verification:** payment, commission, loyalty redemption, credit use, navigation and logout on an earlier hosted UI.
- **Unverified on the current rendered UI:** pointer/showcase animation quality, responsive/mobile presentation, and browser file-picker upload through to discovery. Do not present these as completed browser checks.

## Judge demo access and sequence

- Live URL to verify before submitting: https://offpeak.vikasnambiar01.workers.dev
- Private source repository: https://github.com/TimJoy55/offpeak
- Diner: select **Sign up**, use a new test phone number and display name, then enter the code shown in the UI. No SMS is sent. Use **Log in** only for an existing diner number.
- Restaurant: `owner@offpeak.demo` / `OffpeakDemo26!`
- Administrator: `admin@offpeak.demo` / `OffpeakAdmin26!`

Suggested demonstration: register a restaurant; approve it as administrator; create a future off-peak offer; sign up a diner and claim it; prepare a bill as the restaurant; show a declined simulated payment and retry; then show the receipt, 10% commission, restaurant net earnings and loyalty redemption. If the seeded offers have expired, create a new offer from the restaurant demo account for an approved restaurant with a future device-local window.

## Submission actions owned by the participant

- [x] Local typecheck, lint and production build completed. Lint has five non-blocking image-optimisation warnings.
- [x] Local automated test suite completed: 17 passing, 0 failing.
- [x] Current local role-entry browser checks completed as classified above.
- [ ] Verify that https://offpeak.vikasnambiar01.workers.dev serves the intended final build. The checked-in production Wrangler configuration names a different Worker (`offpeak-melbourne-2026`), so confirm the canonical judge URL deliberately points to the final version.
- [ ] Confirm the remote D1 database has the `offers.image` column if the image-attachment change is included in the final build. Do not rerun an already-applied migration.
- [ ] Make the final commit before the deadline and record its complete hash: **[REQUIRED]**. Current HEAD is `a1c61fc420e61799bc7130187517a32fd33015e8`, but it is not a final-submission hash because the worktree has uncommitted changes.
- [ ] Push the final source/history to the private repository.
- [ ] Confirm the organiser's required collaborator account and grant the requested clone/review access. Do not mark this complete without confirmation.
- [ ] Complete the official submission form before the deadline. Do not mark this complete without confirmation.
- [ ] Verify all fields requested by the Final Submission Instructions against the official form/PDF before submitting.
- [ ] Do a final live responsive/animation pass and rehearse the demo.

## Submission details prepared

- Team: **Offpeak**
- Participant: **Vikas Pradeep Nambiar**
- Email: **vikasnambiar01@gmail.com**
- Contact: **+61 434696079**
- Background IP: **No Background IP declared by the participant.**
- AI disclosure: ChatGPT and Codex assisted planning, implementation, documentation and pricing research; no AI API runs in the deployed product.
- Photography: source pages and reuse terms are recorded in `README.md`. Attribution is retained; any third-party rights depicted in images remain a separate consideration.
