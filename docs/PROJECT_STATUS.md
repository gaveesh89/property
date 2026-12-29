# Stay & Own | Project status and review guide

**Review snapshot · Renter Stage 5 plus the local testing inbox.** This branch contains a working London pilot with synthetic data. It can demonstrate a journey from private interest to a recorded conversation. Live customer acquisition, commercial viability and production readiness remain unproven.

**Review the full checkout.** Work has been delivered through stacked pull requests. The latest PR diff covers only the changes since its parent. Record the branch and commit with `git status -sb` and `git rev-parse HEAD`. Check for `apps/web`, `apps/api`, `packages/shared` and migrations through `0011_founder_opportunities.sql`. A checkout containing only the original planning documents cannot support an implementation review.

## Why this exists

An owner and a sitting tenant may both consider a sale while each hesitates to start the conversation. The pilot lets each side explore the economics privately. A founder can then check whether the same home and compatible intentions appear on both sides. Each participant controls whether their contact details may be shared for a particular proposal.

The founder wants to learn how many distinct homes attract current purchase interest, how often a willing owner appears and how many permitted introductions progress. Registration volume alone cannot answer these questions. The pilot supports a full-price sale as well as a concession. The value of either route to real participants still needs testing.

## What to read

1. [AGENTS.md](../AGENTS.md) sets the operating rules. Read the [product specification](PRODUCT_SPEC.md) and [brand and communications guidance](BRAND_AND_COMMS.md) for the original requirements and boundaries.
2. The [development brief](DEVELOPMENT_BRIEF.md) and [renter development brief](RENTER_DEVELOPMENT_BRIEF.md) explain the later comparisons, renter redesign and founder review. The [earlier journey proposal](RENTER_JOURNEY_PROPOSAL.md) is historical design context.
3. [Decisions](DECISIONS.md) explains implementation choices over time. Check later entries and the running code before relying on early phase descriptions. Flag contradictions for review.
4. [README](../README.md) covers setup. [Pending details](PENDING_DETAILS.md), [founder checklist](FOUNDER_CHECKLIST.md), [launch checklist](LAUNCH_CHECKLIST.md) and [runbook](RUNBOOK.md) separate open decisions from operations. This snapshot supplies context and grants no release approval.

## What works and why

| Area | Current behaviour and purpose | Start reviewing here |
| --- | --- | --- |
| Renter entry | Start with one intention. Compare privately, save current-home interest with postcode and timing, or describe a rent-first or new-build search. A person may add multiple routes. Separate move and purchase windows avoid overstating near-term demand. | [Renter UI](../apps/web/app/renter/), [registration](../apps/api/src/renter.ts) |
| Ownership comparison | Explore full price, 5% and 10% reductions, upfront cash, mortgage costs, rent and five- and ten-year outcomes. Figures stay in the browser. A short-lived handoff measures comparison-to-registration conversion. | [Calculation](../apps/web/app/renter/estimate/model.ts), [events](../apps/api/src/comparison.ts) |
| Personal dashboard | Edit or withdraw interests independently. Exact-home checks require separate permission and occupancy confirmation. Prompt at six months and pause at twelve without renewal. Personal help, owner approach, search updates and marketing have separate controls. | [Account UI](../apps/web/app/manage/), [management API](../apps/api/src/manage.ts) |
| Landlord | Register a property, occupancy and ranked routes before committing to terms. Compare keeping, selling to a tenant and selling on the market. Save a proposal explicitly, request assistance or create an eligible private invitation. Versions protect against stale decisions. | [Landlord UI](../apps/web/app/landlord/), [model](../packages/shared/src/landlord-comparison.ts), [offers](../apps/api/src/landlord.ts) |
| Founder | Review people, properties, ambiguous units, matches, proposals, follow-ups and outcomes. Record findings, review versions and independent permissions. Restrict CSV exports to approved fields. | [Dashboard](../apps/web/app/admin/page.tsx), [founder API](../apps/api/src/founder.ts), [measures](../apps/api/src/metrics.ts) |
| Local access | Fresh registrations, returning participants and allow-listed founders can open a matching synthetic email inline. Explicit verification remains required. The local inbox avoids copying link tokens. | [Mailbox checks](../apps/web/lib/local-inbox.ts), [confirmation UI](../apps/web/app/local-inbox.tsx), [isolation tests](../tests/local-inbox.test.mjs) |

### Boundaries to verify

- Follow the browser request into the [Next server route](../apps/web/app/api/%5Boperation%5D/route.ts), [signed request helper](../apps/web/lib/check-public-form.ts), [Worker](../apps/api/src/index.ts) and [D1 migrations](../apps/api/migrations/). Compare the [shared validation schemas](../packages/shared/src/) with both the browser and Worker checks.
- A postcode cannot establish a dwelling. Resolve uncertain units privately. Two renters in the same flat count as two people and one qualifying home. Different flats count separately. A request for help does not authorise contact with the landlord.
- A match starts a review. Check authority, buyer, route, price basis, required action, timing and any occupancy conditions. Finance can remain unknown. A founder must approve disclosure before a simulated notice. The renter reconfirms occupancy and interest before seeing terms.
- Asking a question or agreeing to discuss a proposal gives no permission to share contact details. Renter permission precedes landlord permission for the same current review. Verify that material edits, revoked permission, withdrawal and expired checks prevent stale introductions.
- No live outreach, automatic property valuation, mortgage approval, developer inventory, payment collection or binding purchase agreement is provided. Keep real introductions disabled. The local test mailbox is for a private loopback environment only.

## Reproduce a case

Use separate browser profiles for renter, owner and founder. Use fresh fictional addresses ending in `@example.com`. The local database, test identities and prior case history do not travel with Git.

1. Register a renter at `/renter` for their current home. Verify the email. Save a postcode first, then activate checks for a complete fictional flat address. Confirm the difference between a verified person and a qualifying dwelling.
2. At `/landlord`, register that exact tenanted flat independently. Choose a sale to the current tenant. Try £420,000 within six months. Save the terms. A draft alone should not advance the case.
3. At `/admin`, review the candidate. Leave timing unknown and verify that disclosure is blocked. Use genuinely compatible synthetic answers for the positive path. Review again and simulate the notice.
4. In the renter account, reconfirm occupancy and interest, inspect the proposal, choose to discuss and review disclosure. Grant renter permission. Use the current review code in the landlord account and grant the second permission.
5. Record a simulated introduction and then a conversation as distinct founder actions. Repeat on another fictional case after changing terms or withdrawing permission. Verify the blocked path as well as the successful one.

In the Ivy and Omar demonstration, the count awaiting introduction rose from zero to one after both permissions, then returned to zero on introduction. The decisions remained on the case. Conversations moved from one of two introductions to two of two after the founder recorded their conversation. No terms were agreed in that exercise. This is historical test evidence, not a forecast or a seeded database.

## How to interpret the numbers

- **Active homes** count distinct resolved dwellings with verified current interest and active checks. Check coverage counts people, including postcode-only renters in its denominator.
- **Independent owner overlap** counts compatible independently registered owners at those homes, divided by monitored homes. Keep invitations and assisted sources separate. Assess whether source attribution is complete enough for comparisons.
- **Retention** groups homes by first activation month. Only homes old enough to reach a six- or twelve-month anniversary enter that denominator. Distinguish pauses, stops and reactivations.
- **Calculator conversion** uses sessions. Inspect pending verification, unmatched registrations and retry handling separately. Do not infer unique people from visits.
- **Case progress** distinguishes current workload from historical events. Conversation rate counts introduced cases with a recorded conversation divided by introduced cases. A conversation is no evidence of agreement or completion.

## Known gaps and proposed work

These are review findings and hypotheses. No implementation decision has been made on the following items.

1. [Renter model](../apps/web/app/renter/estimate/model.ts) starts resale growth and upkeep from the reduced price. Evaluate purchase price, independently estimated value, valuation uncertainty and future resale separately. Test overvaluation as well as genuine concessions. Check reference fixtures and avoid double counting equity.
2. [Help entry](../apps/web/app/renter/register.tsx) currently requires saving purchase interest. A help-only route could avoid counting enquiries as demand.
3. [Case compatibility](../apps/api/migrations/0008_case_review.sql) requires confirmed timing. Someone whose timing depends on price may need private clarification. Any earlier disclosure would require explicit approval and revised controls. Preserve the existing gate during review.
4. Validate both calculators and the landlord's alternatives. An indicative break-even tenant price is a proposal. Compare realistic sale delays, costs, tax assumptions, borrowing and growth. Review the treatment of missing inputs.
5. Test independent, renter-led and landlord-led acquisition separately. Interview prospective sellers and observe uncoached renters and landlords. Conversion, willingness to pay, fees and the relative value of concessions remain open.
6. Resolve founder inputs, legal and privacy wording, operational ownership, hosted environment protection, live delivery, recovery rehearsal and device accessibility before considering a live pilot.

## Review deliverable

Run the [checks](../README.md#checks) and report which passed, failed or could not run. Browser tests use mocks for external services. Include separate evidence for manual local integration. Report defects in severity order with a file and line, reproduction steps, expected and observed behaviour, impact and suggested test. Keep commercial hypotheses and decisions requiring founder input separate from verified defects. A review-only request should leave the application unchanged.
