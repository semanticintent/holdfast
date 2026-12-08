# L-02 guest passes (R-07)

Records guest visits at the front desk, applies the guest-pass allowance (Flex Monthly, 2 a month,
Saturday and Sunday only), offers a day pass when a visit is refused, and renders the guest-passes
section of the membership.account screen. Import everything from `src/lanes/guests/index.ts`.

## What the integration pass must wire

1. **Member reader (C-03).** Pass L-01's member store, as a `MemberReader`, to `createGuestPasses`:
   ```ts
   const guests = createGuestPasses({ members: l01MemberStore, store: fileVisitStore() });
   ```
   `fileVisitStore()` keeps visits in `data/guests/visits.json` (owned by this lane).
2. **Plan name.** `config/guest-passes.json` lists eligible plans as `["Flex Monthly"]`. That string must be
   exactly the plan name L-01 stores for Flex Monthly. If L-01 uses a different name or id, change the
   config file (owned by L-02), not code.
3. **Account section (C-06).** `guestPassesSection(guests)` is an `AccountSection` with id `guests`, title
   "Guest passes". Place it second, after L-01's fee section (plan's screen order). It never throws.
4. **Front desk route.** Call `guests.recordGuestVisit(memberId, at, guestName)` where `at` is the club's
   local wall-clock time, `YYYY-MM-DD` or `YYYY-MM-DDTHH:mm[:ss]`, with no `Z` or offset (it throws on those).
   The result is `{ ok: true, visit, remaining }` or `{ ok: false, reason, message, remaining, dayPass }`.
   `dayPass` is `{ priceCents }` (null price means "set at the front desk"), or null for an unknown member.
   Show `message` and the day-pass offer to the desk.
5. Nothing to register with C-05: the day pass is offered but not charged by this system (see below).

## Choices for open plan questions (all in `decisions.ts` or `config/guest-passes.json`)

- Reset: calendar month, at 00:00 on the 1st (`periodOf` in `decisions.ts`). `billingMonth` is read as that calendar month.
- Frozen member: keeps the allowance (`frozenMemberKeepsPasses: true`). Set false to refuse visits on frozen days.
- Day pass: offered on refusal (wrong day, no passes left, ineligible plan, frozen), not charged here;
  price from `dayPassPriceCents` (null = set at the desk).
- Visit time: local wall clock; the date part decides the day and month.

## Tests

`node --test "src/lanes/guests/**/*.test.ts"`. Tests use temp config files and temp or in-memory stores; they
never write `data/guests/`.
