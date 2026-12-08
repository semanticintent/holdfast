# Guests lane (L-02, implements R-07)

Flex Monthly members get guest passes each month, usable on allowed days only. A refused guest is offered a day pass.
Import everything from `src/lanes/guests/index.ts`.

## What integration must wire

1. **Load the config at start-up:** `const config = await loadGuestPassConfig()` reads `config/guest-passes.json`
   (pass another path if the app keeps config elsewhere). It holds the plans that include passes (`"Flex Monthly"`),
   `passesPerMonth` (2) and `allowedDays` (Saturday, Sunday). Changing these needs no code change. The loader throws
   on a bad file; fail start-up on that.
2. **Supply a plan lookup** (`MemberPlanLookup`: `planFor(memberId) → Promise<string | undefined>`), returning the
   member's plan name exactly as it appears in the config. No frozen contract carries the plan (C-03's `MemberRecord`
   has none), so integration must provide it. `createStaticPlanLookup({ id: plan })` is an in-memory version for
   review builds and tests.
3. **Supply a visit store** (`GuestVisitStore`: `visitsFor`, `recordVisit`). `createInMemoryGuestVisitStore()` is
   in-memory and not persistent; swap in real storage when there is one.
4. **Place the section:** `createGuestsSection({ config, plans, visits })` returns the C-04 `AccountSection`
   (id `"guests"`, title `"Guest passes"`). It shows passes remaining in the billing month and, when the member's latest
   guest attempt that month was refused, the refusal and "Offer a day pass". Members whose plan has no passes see only
   "This membership does not include guest passes."
5. **Front-desk action (optional route):** `createGuestDesk({ config, plans, visits }).useGuestPass(memberId, date)`
   checks a visit, records the outcome and returns the decision. Give it the same `plans` and `visits` as the section
   so the section reflects it.

Pure functions (`checkGuestVisit`, `guestPassesRemaining`, ...) are also exported. Dates are `YYYY-MM-DD`; the
weekday is taken from the calendar date (no time zone).
