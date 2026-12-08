# C-06 account-section

Section type for the membership.account screen: `AccountSection = (memberId, billingMonth) => Promise<SectionBlock>`,
where `SectionBlock` is `{ id, title, bodyHtml }`. Each lane renders its own section; the integration pass places them.

Layout primitives (all escape their text): `escapeHtml`, `formatCents`, `keyValueList`, `dataTable`, `notice`,
`subheading`, `renderSection`, `unavailableBlock`.
