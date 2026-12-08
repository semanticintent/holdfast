# C-05 charges

`ChargeItem` (memberId, billingMonth `YYYY-MM`, kind, amountCents, reference, chargedAt) and the
`FeeProvider` interface: `chargesFor(memberId, billingMonth): Promise<ChargeItem[]>`. Lets L-01 add other
lanes' fees (L-03 late cancellations) to the monthly charge without importing them. Fees are assumed to be
charged with the monthly charge.

A provider that cannot give a complete answer rejects; the consumer must then not send a charge for that month.

- `validateChargeItem`, `validateProviderAnswer`, `sumCents`
- `conformance.ts` — `feeProviderContractTests(name, makeProvider, cases)`, the C-05 contract tests.
- `fixtures.ts` — TEST DATA ONLY, `createFixtureFeeProvider`, `createFailingFeeProvider`.
