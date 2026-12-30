# Stay & Own: current product specification

This is the current consolidated specification for the synthetic London pilot. It describes what the checked-out product does, which earlier rules still apply, and the approved Phase 8 sequence.

The original first-release specification is preserved in [PRODUCT_SPEC_FIRST_RELEASE.md](PRODUCT_SPEC_FIRST_RELEASE.md). Later renter and landlord briefs remain in [DEVELOPMENT_BRIEF.md](DEVELOPMENT_BRIEF.md), [RENTER_DEVELOPMENT_BRIEF.md](RENTER_DEVELOPMENT_BRIEF.md) and [RENTER_JOURNEY_PROPOSAL.md](RENTER_JOURNEY_PROPOSAL.md). Implementation choices are in [DECISIONS.md](DECISIONS.md).

If this file conflicts with privacy or legal rules, those rules win. Brand wording remains in [BRAND_AND_COMMS.md](BRAND_AND_COMMS.md). Commercial hypotheses are in [COMMERCIAL_MODEL.md](COMMERCIAL_MODEL.md). Calculator methods are in [FINANCIAL_MODELS.md](FINANCIAL_MODELS.md). Research and increment acceptance criteria are in [VALIDATION_PLAN.md](VALIDATION_PLAN.md).

## How to read status labels

| Label | Meaning |
| --- | --- |
| Implemented | Present in the current checkout and usable in the synthetic pilot |
| Approved decision | Founder-approved direction that later increments must follow |
| Working assumption | Used for planning or illustration until evidence or professional review replaces it |
| Unresolved question | Needs founder, legal, tax or customer evidence before it can be treated as settled |
| Future proposal | Not approved for build. Do not implement unless a later increment explicitly includes it |

## 1. Scope

**Implemented:** landing page; renter journeys for current home, rent-first and new build; help-only renter enquiries; private renter cost comparison; landlord registration and terms; landlord keep-versus-sell comparison; email verification; private property records; invitation links; preference management, withdrawal and deletion; permission-based follow-up; founder dashboard; local synthetic testing inbox; draft privacy, terms, contact and “how we earn” pages.

**Still not built, and not approved in Phase 8:** user accounts or passwords; automated matching scores; chat or messaging between parties; payments; document upload; property listings or search; developer or partner portals; AI features; native app; live customer registration; live introductions; live email to real people.

**Approved decision:** calculators now exist as private information tools. The first-release ban on mortgage, affordability and valuation calculators no longer describes the current product. The calculators do not value a home, assess mortgage eligibility or give advice.

**Approved decision:** Phase 8 keeps the synthetic gates. Registration remains limited to `@example.com`. Introductions remain simulated. Pricing and legal classifications stay open until validated.

Launch area remains London. Other UK postcodes may be accepted, labelled `outside_launch_area`, and told that the service is not operating there yet. The real launch-area postcode reference is still an unresolved founder input.

## 2. Pages

| Route | Purpose | Status |
| --- | --- | --- |
| `/` | Headline, two buttons, how it works, privacy promise | Implemented |
| `/renter` | Renter entry and route selection | Implemented |
| `/renter/estimate` | Private renter cost comparison | Implemented |
| `/landlord` | Landlord registration | Implemented |
| `/landlord/compare` | Landlord keep-versus-sell comparison | Implemented |
| `/check-email`, `/verify` | Email verification | Implemented |
| `/manage` | Magic-link management, checks, help, terms, withdrawal | Implemented |
| `/invite/[token]` | Property-specific invitation | Implemented, synthetic preview only |
| `/privacy`, `/terms`, `/how-we-earn`, `/contact` | Trust pages | Implemented as draft copy |
| `/admin` | Founder dashboard | Implemented, synthetic allow-list |

## 3. Renter journey

**Implemented.** A renter starts one route at a time: buy the current home, rent first, or consider a new build. Existing profile editing can retain more than one interest. A renter can also save a help-only enquiry without creating a current-home purchase interest.

Current-home registration asks for postcode and purchase timing, then first name, email, age confirmation and privacy acceptance. Marketing remains a separate unticked choice. Exact-home checks require a later, separate permission and occupancy confirmation. A postcode alone never creates a match.

A help-only enquiry asks for first name, email, age confirmation and privacy acceptance. It does not ask for a postcode or purchase timing, and it is excluded from purchase-demand counts.

If purchase timing is **It depends on the price and terms**, that answer stays private. It does not contact the landlord, disclose the renter’s answers, or authorise an introduction.

Beside current-home submission: **“Your landlord will only hear from us if you ask us to contact them.”**

## 4. Landlord journey

**Implemented.** A landlord registers one property at a time: location, type, occupancy and ranked routes. Terms are completed after verification from `/manage`. A landlord can compare keeping, selling to a tenant and selling on the open market, then copy selected proposal fields into the terms form and save explicitly.

The first-release terms rules still apply:
- Never present a months field as a minimum tenancy, fixed term or lock-in.
- Never offer “tenancy ends if the tenant does not buy”.
- If the landlord may decide later whether to sell, the label is **“Landlord willing to discuss a future sale”**.
- “Option to buy” appears nowhere unless a later legally reviewed flow exists. No such flow exists now.

## 5. After sign-up, invitations and matching

**Implemented.** Verification opens a role-specific management path. A renter can keep interest private, copy a neutral landlord link, or separately ask Stay & Own to help approach the landlord. Nothing is sent automatically. A landlord can create a revocable invitation for an eligible tenanted property. The landlord sees no open, click or registration status.

**Implemented matching rules.** Matching requires a resolved dwelling, an active renter check and compatible current intentions. A postcode alone never matches. Ambiguous units go to human review. Nobody is told that the other side has registered unless a later authorised disclosure step is reached.

**Implemented introduction path.** Introduction mode is one of Disabled, Simulation or Live. The product remains in Simulation. A founder can record a simulated introduction only after current review, dual permission and the database introduction gate. Live introductions are not available. Requesting Live, or setting `INTRODUCTIONS_ENABLED`, cannot enable Live. `INTRODUCTIONS_ENABLED=false` is not a live-introduction switch and does not by itself disable simulated recording. Disabled is the explicit mode that stops recording.

**Implemented permission preview.** A landlord can preview an introduction request only after the renter has granted permission. The preview names the other participant in neutral terms. It does not return the renter’s name, email or address.

## 6. Data, security and retention

The first-release security rules still apply: shared zod validation, signed Worker requests, server-side Turnstile, rate limits, identical duplicate-email responses, single-use tokens, founder allow-list, audit of record views and exports, no personal data in logs, and deletion that keeps only anonymised counts and minimum consent proof.

**Implemented collection boundary.** The pilot still does not collect income, savings, bank or card details, ID documents, date of birth, file uploads or protected characteristics.

**Unresolved.** Retention periods, inactivity reminders, operator identity, privacy notice, terms and consent wording remain founder and professional inputs in [PENDING_DETAILS.md](PENDING_DETAILS.md). Until those are approved, live registration stays closed.

Email remains transactional and behind an `EmailSender` interface. Marketing sends remain out of scope. The current preview captures synthetic mail locally.

## 7. Calculators

**Implemented.** Both calculators run in the browser. They store no financial inputs with registration.

The renter comparison uses Home Decision File 0.1 assumptions. Increment 8.2 asks buyer status before applying stamp duty, and keeps purchase price, estimated value and later resale separate. Remaining limits are listed in [FINANCIAL_MODELS.md](FINANCIAL_MODELS.md).

The landlord comparison uses `packages/shared/src/landlord-comparison.ts`. The Phase 8 illustration in that document is separate from the calculator defaults.

**Working assumption.** Calculator outputs are general information, not advice, a valuation or a quote.

## 8. Founder dashboard

**Implemented.** The founder can review people, help-only enquiries, properties, possible matches, proposals, follow-ups and simulated outcomes. Help-only enquiries are listed separately from purchase demand. The dashboard shows the current introduction mode and distinguishes simulated introduction records from any future live record. CSV export excludes free text and full addresses by default. Views and exports are audited.

Dashboard counts remain operational measures for the synthetic pilot. They are not evidence of live demand, willingness to pay or completed transactions.

## 9. Environments and delivery

Local, preview and production remain separate. Preview and production need separate D1 databases, secrets and Turnstile keys. GitHub Actions run lint, typecheck, unit tests, Playwright, secret scan and dependency audit. Production deployment, production migrations, DNS changes and live email still require explicit founder approval.

Phase 8 does not authorise hosted live collection.

## 10. Phase 8 increments

One increment per pull request. Stop after each for founder review. Do not start the next increment until the founder accepts the previous one.

| Increment | Scope | Application change |
| --- | --- | --- |
| 8.1 | Documentation reconciliation, financial illustration check, validation plan and interview guides | None |
| 8.2 | Financial model corrections and calculator improvements | Yes, calculators and related copy only |
| 8.3 | Help-only enquiries and conditional purchase interest | Yes, renter enquiry and timing flows |
| 8.4 | Introduction controls and founder dashboard improvements | Yes, introduction mode and dashboard |
| 8.5 | Privacy, testing and technical hardening | Yes, within existing privacy rules |

Acceptance criteria for each increment are in [VALIDATION_PLAN.md](VALIDATION_PLAN.md).

The original build phases 0 to 7 are historical. They remain listed in [PRODUCT_SPEC_FIRST_RELEASE.md](PRODUCT_SPEC_FIRST_RELEASE.md).

## 11. Acceptance tests

These tests still apply to the synthetic pilot:
- Landlord session, invitation and permission-preview endpoints return no renter data in any response
- Registering the same home on both sides changes nothing either user can see
- Same postcode, different flat: no match
- Renter sign-up sends nothing to any other address
- Expired, reused or revoked tokens fail
- Duplicate email gives the same response as a new one
- Introductions cannot be recorded with only one permission
- Withdraw removes the person from headline dashboard numbers, including help-only counts
- Both journeys complete on a 375px screen and by keyboard only
- No third-party cookies and no analytics requests
- Client bundles contain no Worker HMAC secret, Turnstile secret or founder allow-list

Introductions cannot be recorded with only one permission. In Simulation, a simulated introduction can be recorded after current review and both permissions. Disabled blocks recording. Live cannot be reached by configuration.

## 12. Out of scope until separately approved

Live participation, payments, external communications, published fees, legal classification of the service, and any claim that a landlord will fund a concession or a Stay & Own fee.
