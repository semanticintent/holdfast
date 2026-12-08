# Billing lane (L-01): monthly fee, monthly charge, membership section

Import everything from `src/lanes/billing/index.ts`.

What it does:

- **R-04 loyalty discount.** The monthly fee for a billing month is worked out on the first day of that month
  (`chargeDateFor`). If the member has completed `thresholdMonths` consecutive months by that day, `discountPercent`
  comes off (rounded to the nearest cent). Both values come only from `data/rule-table/R-04.rows.json`, read through
  the C-02 loader; a row with a later `effectiveFrom` takes over from that date. A freeze counts toward the months
  (R-04's current guess, answered Yes in v6).
- **Monthly charge.** Discounted fee plus this month's class fees from the C-05 provider, sent to Payments as one
  all-or-nothing call (`runMonthlyCharge`). If class fees cannot be read, Payments is not called. If Payments refuses
  or errors, nothing is recorded as charged, the failure is recorded, and the section shows it. A month already
  charged is never sent again.
- **Section** (`id: "billing"`, title "Membership"): monthly fee and discount, fees charged this month,
  monthly charge status, freeze weeks remaining (C-03, calendar year of the billing month) and a freeze request form.
  `section.requestFreeze({ memberId, billingMonth, startDate, weeks })` checks R-09 through C-03, records the freeze
  only if allowed, and returns the section HTML with the outcome on top (a refusal shows C-03's reason).

## What the integration pass must wire

1. **Rows:** `const r04Rows = loadR04Rows()` at start-up (reads `data/rule-table/R-04.rows.json` via C-02;
   throws if a row is bad).
2. **Class fees:** pass L-03's C-05 `ClassFeeProvider` as `classFees`.
3. **Payments:** an object implementing `PaymentsAdapter` (`submitMonthlyCharge(charge) → { ok, paymentRef } | { ok: false, error }`).
   There is no real Payments system in this build; for the review build supply a stand-in.
4. **Member accounts:** a `MemberAccounts` (`getAccount(memberId) → { member: MemberRecord, monthlyFeeCents }`,
   `recordFreeze`). `createInMemoryMemberAccounts(accounts)` is available for the review build.
   The base monthly fee is account data: no rule gives an amount.
5. **Ledger:** a `ChargeLedger`; `createInMemoryChargeLedger()` for the review build.
6. Build the section: `createBillingSection({ accounts, classFees, payments, ledger, r04Rows }, { freezeRequestAction })`
   and register it in the lane registry. Route the freeze form's POST (fields `memberId`, `billingMonth`,
   `startDate`, `weeks`) to `section.requestFreeze`, converting `weeks` to a number.
7. Call `runMonthlyCharge(deps, memberId, billingMonth)` from whatever runs monthly billing (no rule says when).
