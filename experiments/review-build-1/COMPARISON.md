# Review build 1: hand-written values against the two builds

Scenario: fictional member Jordan Reyes, today 2026-12-07, billing month 2026-12. Values were exported by
`export-parallel.ts` (P, [lane build 2](../lane-build-2/app/)) and `export-serial.ts` (S, [serial baseline 1](../serial-baseline-1/app/)),
each seeding a fresh temp folder and calling the build's own lane and contract functions. Pages:
[`review-parallel.html`](review-parallel.html), [`review-serial.html`](review-serial.html).

| Row | Rule | Hand-written | Parallel build | Serial build |
|---|---|---|---|---|
| Monthly fee | R-04 | $54.00 | $54.00 | **$53.10** |
| Class late-cancellation fees this month | R-12 | $10.00 | **$0.00** | $10.00 |
| Guest passes left this month | R-07 | 2 of 2 | 2 of 2 | 2 of 2 |
| Freeze weeks available | R-09 | 0 of 3 left in 2026 | **3 weeks of 3 weeks left in 2026** | **3 weeks of 3 weeks left in 2026** |
| Personal training sessions left | R-15 | 3, expire 31 Jan 2027 | 3, expire 31 Jan 2027 | 3, expire 31 Jan 2027 |

## Where a build differs

- **R-04, serial $53.10.** S ships a Flex Monthly base fee of $59.00 (`serial-baseline-1/app/data/membership/plan-fees.json:5`, marked ASSUMED), and takes 10% of it (`serial-baseline-1/app/src/lanes/membership/decisions.ts:28-29`). P ships no plan fee (`lane-build-2/app/src/lanes/membership/choices.ts:39`), so the $60.00 demo value was supplied to P only. Same discount logic; different base.
- **R-12, parallel $0.00.** P's shipped R-12 rows take effect 2026-12-18 (`lane-build-2/app/data/rules/R-12.json:2-3`; "go-live", `lane-build-2/app/src/lanes/classes/decisions.ts:29`). No row is in force on 2 Dec (`lane-build-2/app/src/lanes/classes/rules.ts:16`), so the cancellation is skipped (`lane-build-2/app/src/lanes/classes/late-fees.ts:60-61`). S's rows run from 2026-01-01 (`serial-baseline-1/app/data/rules/R-12.json:2-3`).
- **R-09, both 3 of 3 left.** Both builds read a freeze's end date as inclusive (`lane-build-2/app/src/contracts/members/members.ts:10`, `serial-baseline-1/app/src/contracts/members/types.ts:15`), so 6–27 Jul is 22 days (`lane-build-2/app/src/contracts/freeze-allowance/freeze-allowance.ts:22`, `serial-baseline-1/app/src/contracts/freeze-allowance/allowance.ts:20`), over the 21-day allowance. Both refused the freeze request (`freeze-allowance.ts:72-73`, `allowance.ts:61`), so no freeze is stored and the full 3 weeks remain. Entered as 6–26 Jul, both builds accept it and show 0 days left. The scenario's dates, not the builds, are what disagree with "3 weeks".

Side note, not a value difference: both builds count 20 completed months on 2026-12-01 (the first day of the billing month), where the hand-written inputs say 21. The discount applies either way.
