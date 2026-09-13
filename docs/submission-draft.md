# Offpeak — Submission Draft

Deadline: 13 September 2026, 11:00 PM Melbourne time.

## Project description (148 words)

Offpeak is a Melbourne dining prototype that helps restaurants turn quieter service windows into discoverable offers for diners. Diners browse interactive cuisine and Melbourne-time filters, select a time-limited deal, claim a unique code, and review a restaurant-prepared bill before completing a simulated payment. Restaurants apply to join, create and pause offers, and track offer activity and net earnings; administrators review applications. Offpeak also includes a transparent offer-economics planner for restaurant owners. Owners enter their own assumptions—expected bill, variable cost, target additional diners, and discount—and receive clear estimates for diner price, platform commission, restaurant receipts, and estimated contribution. It is not AI forecasting and does not guarantee profit or demand. The prototype models a 10% commission on the discounted bill, diner points, and platform-funded dining credit without reducing restaurant earnings. Payments and phone verification are simulated, keeping the project focused on an understandable, testable off-peak dining workflow.

## Links

- Live app: https://offpeak.vikasnambiar01.workers.dev
- Private source repository: https://github.com/TimJoy55/offpeak

## Demo access

- Diner: select **Sign up**, enter a new test phone number and display name, then use the demo verification code shown in the UI. No SMS is sent. Use **Log in** for an existing diner test number.
- Restaurant: `owner@offpeak.demo` / `OffpeakDemo26!`
- Administrator: `admin@offpeak.demo` / `OffpeakAdmin26!`
- If seeded offers have expired, the restaurant demo account can create a new future offer for an approved restaurant. The UI converts device-local times to UTC and displays Melbourne time.

## Stack and disclosures

- Stack: React 19, TypeScript, Vinext/Vite, Tailwind CSS, shadcn/Radix UI, Lucide, Cloudflare Workers, Cloudflare D1, Drizzle ORM, and Wrangler.
- AI tools: ChatGPT and Codex for planning, implementation, documentation, and pricing research. No AI API is used by the running app.
- Third-party components: supplied Sites starter and the libraries recorded in `package.json`/`package-lock.json`.
- Photography: verified Unsplash images marked free to use under the Unsplash License. Pizza: Kouji Tsuru, https://unsplash.com/photos/a-pizza-sitting-on-top-of-a-white-plate-on-a-table-EEw_euikNrw. Curry: Filipp Romanovski, https://unsplash.com/photos/a-table-topped-with-bowls-of-soup-and-rice-ltIJawWqI-w. Dumplings: Huzaifa Bukhari, https://unsplash.com/photos/a-wooden-bowl-filled-with-dumplings-and-vegetables-NxpzvLb0ZWU. Attribution is voluntary; image use still requires consideration of any depicted third-party rights.

## Known limitations

- Phone verification and payment are simulated; there is no real SMS, payment collection, payout, refund, reservation, geolocation, fraud control, or production rate limiting.
- Optional offer images are stored inline in D1 and limited to 500 KB; object storage and content moderation are outside this prototype.
- Current showcase animations still require manual browser confirmation after the latest frontend changes.
- Demo restaurants are fictional.

## Required final fields — do not submit unfilled

- Registered team name: **Offpeak**
- Participant name: **Vikas Pradeep Nambiar**
- Registered participant email: **vikasnambiar01@gmail.com**
- Submission contact: **+61 434696079**
- Background IP declaration/confirmation: **No Background IP declared by participant.**
- Final commit hash (before deadline): **[REQUIRED]**
- Organiser repository invitation status: **[CONFIRM — do not claim complete]**
- Official submission form status: **[CONFIRM — do not claim complete]**
