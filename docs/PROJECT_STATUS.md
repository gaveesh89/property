# Stay & Own | Project status and review guide

**Review snapshot · Phase 8 Increment 8.1 documentation.** This checkout contains a working London pilot with synthetic data. It can demonstrate a journey from private interest to a recorded simulated conversation. Live customer acquisition, commercial viability and production readiness remain unproven.

**Review the full checkout.** Work has been delivered through stacked pull requests and later renter stages. The latest PR diff covers only the changes since its parent. Record the branch and commit with `git status -sb` and `git rev-parse HEAD`. Check for `apps/web`, `apps/api`, `packages/shared` and migrations through `0011_founder_opportunities.sql`.

Increment 8.1 changes documentation only. Application behaviour is the same synthetic pilot as `main` before this increment.

## Why this exists

An owner and a sitting tenant may both consider a sale while each hesitates to start the conversation. The pilot lets each side explore the economics privately. A founder can then check whether the same home and compatible intentions appear on both sides. Each participant controls whether their contact details may be shared for a particular proposal.

The founder wants to learn how many distinct homes attract current purchase interest, how often a willing owner appears, and how many permitted introductions progress. Registration volume alone cannot answer these questions. The value of a full-price sale or a concession to real participants still needs testing.

Phase 8 adds a further question: whether the service can become commercially viable without weakening privacy or overstating the financial case. Landlord-funded transactions are a hypothesis, not a finding.

## What to read

1. [AGENTS.md](../AGENTS.md) sets the operating rules.
2. [PRODUCT_SPEC.md](PRODUCT_SPEC.md) is the current specification. [PRODUCT_SPEC_FIRST_RELEASE.md](PRODUCT_SPEC_FIRST_RELEASE.md) is the original first-release brief.
3. [BRAND_AND_COMMS.md](BRAND_AND_COMMS.md) remains the wording authority.
4. [COMMERCIAL_MODEL.md](COMMERCIAL_MODEL.md), [FINANCIAL_MODELS.md](FINANCIAL_MODELS.md) and [VALIDATION_PLAN.md](VALIDATION_PLAN.md) hold the Phase 8 commercial, financial and research position.
5. [DEVELOPMENT_BRIEF.md](DEVELOPMENT_BRIEF.md), [RENTER_DEVELOPMENT_BRIEF.md](RENTER_DEVELOPMENT_BRIEF.md) and [RENTER_JOURNEY_PROPOSAL.md](RENTER_JOURNEY_PROPOSAL.md) are historical product briefs.
6. [DECISIONS.md](DECISIONS.md) records implementation choices over time.
7. [README](../README.md) covers setup. [PENDING_DETAILS.md](PENDING_DETAILS.md), [FOUNDER_CHECKLIST.md](FOUNDER_CHECKLIST.md), [LAUNCH_CHECKLIST.md](LAUNCH_CHECKLIST.md) and [RUNBOOK.md](RUNBOOK.md) separate open decisions from operations.

This snapshot supplies context and grants no release approval.

## Status labels used in this review

| Label | Current examples |
| --- | --- |
| Implemented | Synthetic renter and landlord journeys, browser calculators, invitation links, founder review, simulated introductions |
| Approved decision | Keep synthetic gates; keep introductions in simulation; one Phase 8 increment per pull request; stop after each increment |
| Working assumption | Calculator outputs are illustrations; joining remains free; the £12,060 figure is a rounded break-even concession under stated assumptions |
| Unresolved question | Who pays, how much, legal classification, tax treatment, live retention wording, launch-area postcode list |
| Future proposal | Live introductions, payments, published fees, help-only registration, first-time buyer status question, explicit Disabled / Simulation / Live controls |

## What works and why

| Area | Current behaviour and purpose | Start reviewing here |
| --- | --- | --- |
| Renter entry | Start with one intention. Compare privately, save current-home interest with postcode and timing, or describe a rent-first or new-build search. Separate move and purchase windows avoid overstating near-term demand. | [Renter UI](../apps/web/app/renter/), [registration](../apps/api/src/renter.ts) |
| Ownership comparison | Explore full price, 5% and 10% reductions, upfront cash, mortgage costs, rent and five- and ten-year outcomes. Figures stay in the browser. | [Calculation](../apps/web/app/renter/estimate/model.ts), [events](../apps/api/src/comparison.ts) |
| Personal dashboard | Edit or withdraw interests independently. Exact-home checks require separate permission and occupancy confirmation. Prompt at six months and pause at twelve without renewal. | [Account UI](../apps/web/app/manage/), [management API](../apps/api/src/manage.ts) |
| Landlord | Register a property, occupancy and ranked routes before committing to terms. Compare keeping, selling to a tenant and selling on the market. Save a proposal explicitly. | [Landlord UI](../apps/web/app/landlord/), [model](../packages/shared/src/landlord-comparison.ts), [offers](../apps/api/src/landlord.ts) |
| Founder | Review people, properties, ambiguous units, matches, proposals, follow-ups and outcomes. Record findings, review versions and independent permissions. | [Dashboard](../apps/web/app/admin/page.tsx), [founder API](../apps/api/src/founder.ts), [measures](../apps/api/src/metrics.ts) |
| Local access | Fresh registrations, returning participants and allow-listed founders can open a matching synthetic email inline. Explicit verification remains required. | [Mailbox checks](../apps/web/lib/local-inbox.ts), [confirmation UI](../apps/web/app/local-inbox.tsx) |

### Boundaries to verify

- Follow the browser request into the [Next server route](../apps/web/app/api/%5Boperation%5D/route.ts), [signed request helper](../apps/web/lib/check-public-form.ts), [Worker](../apps/api/src/index.ts) and [D1 migrations](../apps/api/migrations/).
- Registration currently requires `RENTER_PREVIEW=true` and, for new emails, an `@example.com` address.
- A postcode cannot establish a dwelling. Resolve uncertain units privately. A request for help does not authorise contact with the landlord.
- A match starts a review. Asking a question or agreeing to discuss a proposal gives no permission to share contact details.
- No live outreach, automatic property valuation, mortgage approval, developer inventory, payment collection or binding purchase agreement is provided.
- The local test mailbox is for a private loopback environment only.

## Known implementation facts that documentation previously understated

These are factual observations from the current code. They are not new product decisions.

1. The first-release specification banned calculators. The current product includes a renter comparison and a landlord comparison.
2. `INTRODUCTIONS_ENABLED` is declared in Wrangler and local setup notes. The introduce command in `apps/api/src/founder.ts` does not read it. Simulated introductions can still be recorded after dual permission and the database gate.
3. Help and exact-home checks currently require a saved current-home interest.
4. The renter comparison applies English first-time buyer stamp duty and starts later growth from the reduced purchase price.
5. On the landlord comparison, “Cash released at completion” currently reads the invested proceeds from the 12-month calculation, even when completion is not at month 12.
6. The landlord calculator defaults do not produce the £12,060 illustration. That figure comes from a separate assumption set documented in [FINANCIAL_MODELS.md](FINANCIAL_MODELS.md).

## Reproduce a case

Use separate browser profiles for renter, owner and founder. Use fresh fictional addresses ending in `@example.com`.

1. Register a renter at `/renter` for their current home. Verify the email. Save a postcode first, then activate checks for a complete fictional flat address.
2. At `/landlord`, register that exact tenanted flat independently. Choose a sale to the current tenant. Save the terms.
3. At `/admin`, review the candidate. Leave timing unknown and verify that disclosure is blocked. Use compatible synthetic answers for the positive path.
4. In the renter account, reconfirm occupancy and interest, inspect the proposal, choose to discuss and review disclosure. Grant renter permission. Grant the second permission in the landlord account.
5. Record a simulated introduction and then a conversation as distinct founder actions. Repeat after changing terms or withdrawing permission.

## How to interpret the numbers

- **Active homes** count distinct resolved dwellings with verified current interest and active checks.
- **Independent owner overlap** counts compatible independently registered owners at those homes.
- **Calculator conversion** uses sessions. Do not infer unique people from visits.
- **Case progress** distinguishes current workload from historical events. A simulated conversation is no evidence of agreement, completion or willingness to pay.
- **The £12,060 illustration** is a rounded landlord break-even concession under one assumption set. It is not a fee, a typical discount, or evidence that a landlord would fund a transaction.

## Phase 8 increments

| Increment | Status | Scope |
| --- | --- | --- |
| 8.1 | This pull request | Documentation reconciliation and validation planning |
| 8.2 | Not started | Financial model corrections and calculator improvements |
| 8.3 | Not started | Help-only enquiries and conditional purchase interest |
| 8.4 | Not started | Introduction controls and founder dashboard improvements |
| 8.5 | Not started | Privacy, testing and technical hardening |

Stop after 8.1 for founder review. Do not begin 8.2 in this pull request.

## Known gaps carried into later increments

1. Renter model growth and upkeep start from the reduced price. First-time buyer duty is assumed. Buyer status is not asked. See Increment 8.2.
2. Landlord comparison presentation can misstate cash released when completion is delayed. Missing tax inputs are treated as zero in the arithmetic while the page can still say tax is unknown. See Increment 8.2.
3. Help-only enquiries currently require saved purchase interest. Timing that depends on price has no private clarification path. See Increment 8.3.
4. Introduction mode is not an explicit Disabled / Simulation / Live control. The unused environment flag should not be mistaken for a live-introduction switch. See Increment 8.4.
5. Privacy wording, retention, hosted protection, live delivery, recovery rehearsal and device accessibility remain launch gates. See Increment 8.5 and [PENDING_DETAILS.md](PENDING_DETAILS.md).
6. Commercial pricing, legal classification and willingness to pay remain open. Research can start from [VALIDATION_PLAN.md](VALIDATION_PLAN.md) without waiting for later code increments.

## Review deliverable

Run the [checks](../README.md#checks) and report which passed, failed or could not run. For Increment 8.1, confirm that application files are unchanged and that the financial illustration in [FINANCIAL_MODELS.md](FINANCIAL_MODELS.md) can be reproduced from `packages/shared/src/landlord-comparison.ts`. Keep commercial hypotheses and founder decisions separate from verified defects.
