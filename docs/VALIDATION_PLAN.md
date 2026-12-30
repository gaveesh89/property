# Stay & Own | Validation plan

Phase 8 tests financial credibility, customer desirability and commercial viability before the platform expands. Research can start while later increments are still in review. Research does not authorise live registration, live introductions, payments or outreach from the product.

## Operating rules for research

- Use the interview guides in this document. Do not add product collection fields to support research.
- Do not collect income, savings, bank or card details, ID documents, date of birth, file uploads or protected characteristics.
- Do not tell a landlord that a named tenant has registered, opened a link or entered any answer.
- Do not contact a renter’s landlord unless that renter has separately asked for that contact. The current product still cannot send that contact.
- Do not promise a discount, a sale, a mortgage, a valuation or an introduction.
- Keep notes factual. Separate what a person said from the interviewer’s interpretation.
- Record whether a conversation used synthetic product screens or only discussion.

## What Increment 8.1 must establish

Increment 8.1 is complete when the current product is documented accurately, the landlord illustration has been independently reproduced, later increments have acceptance criteria, and interview guides exist. Application functionality stays unchanged.

## Increment scope and acceptance criteria

### 8.1 Documentation reconciliation and validation planning

**Scope.** Update the current operating documents. Preserve historical briefs. Create the commercial, financial and validation documents. Reproduce the landlord illustration. Prepare interview guides.

**Acceptance criteria.**
- `AGENTS.md`, `README.md`, `docs/PRODUCT_SPEC.md` and `docs/PROJECT_STATUS.md` describe the current synthetic pilot and Phase 8 sequence.
- Historical decisions and original briefs remain available.
- Implemented features, approved decisions, working assumptions, unresolved questions and future proposals are labelled.
- The £12,060 illustration is reproduced from the stated inputs, with calculation, limitations and rounded results.
- Increments 8.2 to 8.5 have scope and acceptance criteria.
- Interview guides exist for the groups listed below.
- No application behaviour changes.
- `pnpm lint`, `pnpm typecheck` and `pnpm test` pass.

### 8.2 Financial model corrections and calculator improvements

**Scope.** Correct known calculator and presentation defects. Keep both tools as private information, not advice.

**Acceptance criteria.**
- The renter comparison asks buyer status before applying first-time buyer stamp duty, or clearly withholds a duty figure until status is known.
- Purchase price, estimated value and later resale are separate inputs or clearly separated assumptions.
- A concession is not treated as automatic evidence of a lower independent value.
- Landlord cash released is shown for the actual completion month.
- Omitted tax is shown as excluded. Blank tax is not silently presented as a complete after-tax result.
- Existing privacy rules remain: calculator figures stay in the browser and are not stored with registration.
- The £12,060 scenario, if shown, is labelled illustrative and uses the documented assumptions.
- Relevant unit, browser and accessibility checks pass at 375px and 1280px.

### 8.3 Help-only enquiries and conditional purchase interest

**Scope.** Let a renter ask for help without being counted as current purchase demand. Allow private clarification when timing depends on price.

**Acceptance criteria.**
- A help-only enquiry can be saved without creating a current-home purchase interest.
- Help-only records are excluded from purchase-demand counts.
- A renter whose timing depends on price can say so privately.
- Conditional timing does not by itself authorise landlord contact, disclosure or introduction.
- Existing exact-home check permission remains separate.
- No new prohibited data fields are added.
- Privacy tests covering landlord isolation still pass.

### 8.4 Introduction controls and founder dashboard improvements

**Scope.** Make introduction mode explicit and improve founder review without enabling live introductions.

**Acceptance criteria.**
- Introduction mode is one of Disabled, Simulation or Live.
- The product remains in Simulation.
- Live mode cannot be reached by configuration accident or an unused flag.
- Simulated introductions still require current review and both permissions.
- The dashboard distinguishes simulated records from any future live record.
- Landlord isolation and CSV restrictions remain intact.
- Founder review can see help-only enquiries separately from purchase demand, if 8.3 has landed.

### 8.5 Privacy, testing and technical hardening

**Scope.** Close remaining synthetic-pilot defects that affect privacy, tests or operational safety. Do not open live collection.

**Acceptance criteria.**
- Privacy tests in the current specification pass.
- Synthetic registration gates remain in place.
- No personal data appears in logs, URLs or client bundles.
- Documentation, runbook and launch checklist match the post-8.4 behaviour.
- Outstanding launch gates that need founder or professional input remain listed rather than silently marked done.
- Automated checks, Playwright journeys and accessibility checks pass.

## Research questions

1. Do sitting tenants want a private way to understand buying the home they already rent?
2. Do landlords who may sell consider a sitting tenant a realistic buyer?
3. What costs, delays and risks would make a tenant sale better or worse than an open-market sale?
4. Is there any step for which a participant would pay, and who would expect to pay?
5. What would make the service feel unsafe, sales-led or legally unclear?
6. How long is the path from first curiosity to a possible purchase or sale?

## Interview guides

Use these as conversations, not scripts to rush. Ask follow-up questions. Do not correct a participant toward the product hypothesis.

### Renters

**Purpose.** Learn whether private exploration is useful, what would feel unsafe, and whether buying the current home is a real intention or only curiosity.

**Ask.**
- How long have you lived in the current home, and have you ever thought about buying it?
- What would you need to know before deciding whether buying is realistic?
- What would worry you about a service that also talks to landlords?
- If your landlord might sell, would you want to know privately first? What should never be shared?
- Have you looked at purchase costs before? What was missing or confusing?
- Would timing depend on price, deposit, mortgage or a change in rent?
- What would “help” mean to you if you are not ready to buy?
- Is there any step you would expect to pay for? Who else might pay?

**Do not ask.** Income, savings, credit problems, immigration status, or whether a named landlord has agreed to sell.

### Landlords considering selling

**Purpose.** Learn whether a tenant sale is a real alternative to the open market, and what price, timing or cost difference would matter.

**Ask.**
- Why might you sell this property, and over what period?
- Have you considered the current tenant as a buyer? Why or why not?
- How would you compare a tenant sale with an open-market sale?
- Which costs or delays matter most: agent fees, legal fees, voids, mortgage charges, tax, or uncertainty?
- Would a lower price ever be acceptable if the sale were faster or cheaper? What would you need to see?
- What would you need to know about the tenant’s ability to buy, without asking Stay & Own to investigate them improperly?
- What contact from a service like this would feel acceptable?
- Would you expect to pay for any step?

**Do not ask.** Whether a named tenant has registered with Stay & Own.

### Long-term landlords

**Purpose.** Learn whether owners who are not currently selling would still use a private comparison or want to keep a future sale open.

**Ask.**
- What would make you review whether to keep or sell?
- How do you currently think about rent, costs, mortgage and future sale costs?
- Would a comparison tool be useful if you had no plan to sell this year?
- What wording would feel like pressure to sell?
- If a tenant asked to buy, what would you want to happen next?
- What information would you refuse to provide to a new service?

### Portfolio landlords and managers

**Purpose.** Learn whether multi-property owners or managers have different decision rules, authority limits or privacy concerns.

**Ask.**
- Who decides whether a property is sold: owner, manager, or both?
- How are tenanted sales currently handled?
- Would a property-by-property record be usable, or would you need a portfolio view later?
- What authority would a manager need before discussing a sale?
- What tenant privacy rules do you already follow?
- Would a manager pay, or would the owner pay, for any later service?

**Note.** A manager registering a property still needs authority to act for the owner. Do not design a manager portal in Phase 8.

### Mortgage professionals

**Purpose.** Check whether the renter comparison omits costs or constraints that would mislead a buyer, and what a later mortgage conversation would require.

**Ask.**
- Which purchase costs do first-time and other buyers commonly miss?
- When is first-time buyer stamp duty treatment unavailable?
- What would make a tenant-purchase illustration misleading?
- Which facts can a comparison tool show without becoming advice or an affordability assessment?
- What should Stay & Own never say about mortgages?
- At what point would a buyer need a regulated conversation?

**Do not ask** the professional to approve the product. Record cautions and missing assumptions.

### Valuation professionals

**Purpose.** Check how a tenant-sale price should be compared with an open-market value, and what the current calculators confuse.

**Ask.**
- How should a sitting-tenant sale be compared with vacant possession value?
- When would a lower price be a genuine concession, and when would it reflect condition, tenancy or sale terms?
- What evidence would a landlord or tenant need before relying on a figure?
- Which calculator assumptions are most likely to mislead?
- Should growth be applied to purchase price, estimated value, or neither without a valuation?

### Solicitors

**Purpose.** Identify legal classification, tenancy, disclosure and introduction risks before any live step.

**Ask.**
- Which current or proposed activities could be estate agency work?
- What wording around a possible future sale or tenant purchase is unsafe?
- What permission is needed before one party is told about the other?
- What must a privacy notice and terms cover before live registration?
- Which records would be needed if an introduction were later approved?
- What should remain impossible in the product until that review is complete?

## Evidence to bring back to the founder

After a first round of conversations, report:

- Repeated problems, in the participant’s words
- Points where people rejected the premise
- Financial assumptions professionals challenged
- Any request that would require a privacy, legal or pricing decision
- Whether later increments still match the evidence

Do not convert interview comments into product claims, testimonials or statistics.
