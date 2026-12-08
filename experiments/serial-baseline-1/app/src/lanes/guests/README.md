# L-02 guests

Front-desk guest visits under R-07 v2 (Flex Monthly: 2 guest passes a month, weekends only), day pass offered
when refused, and the guest-passes section of the account screen.

## For integration (`index.ts`)

- `createGuestLane({ dataDir, members, configFile? })` returns `{ recordGuestVisit, status, section }`.
  - `members` is a C-03 `MemberReader` (L-01's store, wired by integration); the plan is read through it.
  - `recordGuestVisit({ memberId, at: 'YYYY-MM-DDTHH:mm', guestName })` → accepted with `passesLeft`, or refused
    with `reason` and `dayPassOffer.priceCents`.
- `dataDir` has no default. Shipped store: `data/guests/visits.json`.

## Config

`config/guest-passes.json`: `passesPerMonth`, `eligiblePlans`, `allowedDays`, `dayPassPriceCents` (ASSUMED value).
Read on every call; editing it changes behaviour with no code change.

## Choices (all in `decisions.ts`)

- Passes reset on the calendar month of the visit.
- A frozen member keeps the month's passes, but a visit on a frozen day is refused (day pass offered).
- Day pass: price from config, paid at the desk, not added to the monthly charge, not recorded.
- Visit time is local wall-clock time; day and month are taken from it.
- Only accepted visits are recorded.
