# Decisions

## Phase 1

- Keep missing founder inputs in PENDING_DETAILS.md through the build, as requested. Privacy, terms and contact show a draft label. Neither registration path collects information in this phase.
- Keep the two landing links equally prominent and give each an informational destination until its registration phase. Use the approved copy, a text-only wordmark and system light/dark preference.
- Bundle licensed Latin font files locally with next/font. Rendering and building need no external font service.
- Keep all Phase 1 pages unindexed. A hosted preview also needs authenticated deployment protection. Use the existing repository for review and hold deployment until the hosting project and its protection can be confirmed.
- Phase 1 has no API, database, session or email sender. Test the visible role paths and absence of data collection now. Add the corresponding privacy acceptance cases as each later capability is introduced.
- The founder chose to keep the private GitHub repository on its current plan. Review each phase by pull request and check CI before merging. GitHub does not enforce branch protection on this plan.

## Phase 2

- Build the form check as a server-only helper for the registration handlers in phases 3 and 4. The Worker accepts one signed POST operation. The public pages continue to collect no details.
- Bind each HMAC to the method, route, timestamp and exact request body. A random request nonce and an atomic D1 receipt reject reuse during the five-minute window. The web server sends keyed fingerprints of the email and platform-supplied IP address to the form-check operation.
- Use initial limits of 20 attempts per IP and five per normalised email in each fixed five-minute window. Both counters update atomically. A five-minute cleanup removes expired counters and receipts. These limits can be tuned with synthetic pilot tests.
- Require Siteverify success, the configured hostname and the requested form action. Fail closed if configuration or the provider is unavailable. Phase 2 integration tests intercept Siteverify locally.
- Give preview and production separate binding names at the database level, separate secrets and explicit placeholders for the pending IDs and hostnames. Introductions stay disabled in the schema until the later permission workflow has been reviewed.

## Phase 3

- The renter preview accepts synthetic addresses ending in @example.com. Live collection awaits the founder's trust wording, sender and launch-area decisions. Budget bands, consent wording and the postcode fixture are for review.
- A registration stages its choices against an independent, hashed, 24-hour link. The Worker saves the contact, routes and consent events together when the recipient confirms. Concurrent clicks can redeem a link once. A duplicate registration cannot change prior verified preferences or reactivate a withdrawn contact. Lookups for existing addresses are deferred to Phase 6.
- Put the verification secret in the email link fragment and remove it from the browser address bar before loading the challenge. The page requires an explicit button press. Setup and tests use local mail capture. No live provider is configured.
- Expose a preview holding page at /manage so verification messages have a working destination until the Phase 5 management flow. Matching, invitations and requests for a landlord approach remain in their assigned phases.

## Phase 4

- A landlord submits one property and ranks its routes before entering terms. Email confirmation records the property and the owner-authority declaration under the Phase 4 consent wording. A repeat confirmation for the same contact and normalised address preserves the original offers. Separate flats remain separate properties.
- Verification opens a 30-minute landlord session. A fresh single-use email link restores access through /manage. The server keeps its credential in an HTTP-only cookie and scopes offer reads, edits and help requests to the active owner. The landlord responses use only property and offer fields.
- A complete concession includes its comparison figure, deadline and required tenant action. Mark this usable. Keep the other saved terms partial for the dashboard until the founder supplies the classification examples. A help request preserves the saved terms and creates one open task per offer. The time to decide about a possible purchase is expressed in months.
- Reuse the existing synthetic email setup and postcode fixture. Management of renter preferences, withdrawal, deletion and invitations belongs to Phase 5.

## Phase 5

- A management link opens the role selected when requesting it. A landlord session never returns renter answers, including when the same email is used for both roles. The verified email identifies the registration. Editing it would require a separate verification flow.
- Withdrawal and deletion apply across registrations under that email. Each requires a second, explicit confirmation. Withdrawal revokes permissions, pending links, sessions and invitations, and removes open follow-up tasks. A withdrawn person may request a fresh link to delete their data.
- In the synthetic preview, deletion removes personal records and keeps aggregate counts of deletions and consent events by wording version, purpose and decision. Final retention and minimum consent evidence await founder approval.
- A landlord may issue a 60-day invitation for a tenanted property when at least one route includes the sitting tenant. A new link replaces previous links for that property. Editing the property or its routes revokes existing links. Link reads do not write recipient or activity information. Tenant registration uses the independent renter route.

## Phase 6 founder review

The preview admits only allow-listed synthetic founder email addresses. Sign-in links last 30 minutes and are redeemed by an explicit POST. Sessions expire after eight hours. Dashboard views and CSV exports record the reviewer and row IDs. Exports use an explicit list of coded fields.

Candidate review requires matching postcode, building and street. An absent unit or ambiguous matching label goes to human review. Different supplied units stay separate. A flagged home triggers no contact. A renter can independently request help approaching their landlord and withdraw that request. Recording an introduction requires human review, two current match-specific permissions and an enabled Worker flag. All configured environments keep the flag off.

An accepted introduction keeps its outcomes when either party edits their registration. Its historical record uses the two consent references. Withdrawal removes it from the active dashboard and deleting a participant removes it through the consent references.

## Phase 7 hardening

Render pages per request so each document gets a fresh script nonce. The enforced content security policy limits browser connections to the site and allows the Turnstile script and frame origin. Private page responses use no-store. Production scripts exclude unsafe inline execution and eval. Keyboard checks traverse native focus order, radio groups and select elements. Hosted recovery, live delivery and assistive-technology acceptance remain launch gates for their named operators.

## London pilot increment 1

The revised development brief authorises a synthetic renter cost comparison. The separate Home Decision File project supplies the Python calculation engine. The generator evaluates the selected input combinations against that engine ahead of time. The browser selects the corresponding results in memory. This lets the estimate run without sending financial inputs, an address or a registration identifier to a service. The pilot uses a single clearly labelled synthetic flat and a bounded set of assumptions.

Matching now requires an explicit address-check request. Existing stored addresses start with matching disabled. Cancelling a check removes pending matches and preserves route preferences. A request for help with a decision or a reminder creates a separate cancellable task for the verified renter. Neither task authorises contact with a landlord.

## London pilot landlord comparison

The comparison runs in browser memory. Standalone review starts with a labelled synthetic tenanted home. In landlord management the registered property's occupancy determines the available sale routes. Copying a scenario into the terms editor requires a second, explicit save. Changes to saved terms record a dated version and revoke outstanding invitations for that property.

All projections share a start date. Rent, costs and mortgage rates are held constant, investment income is simple annual income from completion, and retained income earns no additional return. Market prices represent achieved prices at completion. The holding scenario uses the editable growth rate until exit. Optional tax entries are scenario estimates, with omitted taxes identified as unknown. The initial balance defaults to interest-only. The repayment option calculates monthly principal and interest over the entered term.

## December 2026 · Founder review pilot

The founder records dwelling and transaction findings. Participants enter the founder’s review code independently in their role-specific management screens. The landlord can preview a request only after the renter explicitly permits disclosure. Any revised review or material proposal edit requires fresh decisions. The pilot records introductions and subsequent conversations as separate synthetic events.

Tool measures cover signed-in, eligible management journeys. The public examples have no usage collection. Each participant or property counts once per action. First usable saves keep their original path even if a comparison happens later. Earlier saves and unreported registration sources are labelled unknown. Optional research uses synthetic figures supplied after simulated completion.

## Renter stage 1 · Entry and private comparison

Start one route at a time. Existing profile editing retains multi-route support. New registrations use the selected route without a ranking screen. The current-home registration asks for postcode and timing. Exact-home checks and help remain available through management during this stage.

The editable synthetic estimate runs in the browser. Home Decision File 0.1 and its November 2026 assumptions provide the reference figures. The original 54 examples now serve as regression fixtures. Cash deposits stay constant across prices and percentage deposits follow each purchase price. The five- and ten-year net costs use the reference model. A separate comparison also compounds the monthly spending difference at the same illustrative return for either household. Blank optional property expenses are visibly excluded.

## Renter stage 2 · Private interest and ongoing checks

Registration saves a postcode and purchase window. Comparison entry records only the route into registration. Optional answers stay on the renter profile, with empty lists distinct from uncertainty. A new verified registration opens a 30-minute renter session. For existing contacts the link can start a session only in its first 30 minutes. Re-registration leaves prior choices intact. Adding a missing interest requires an explicit save in that session.

Each activation records the home, renter, time and wording version. The activation and renewal commands require affirmative occupancy, interest and permission. An earlier address request alone cannot opt anyone into ongoing checks. Ambiguous units stay in human review. Check eligibility is evaluated when matching, including when a scheduled refresh is late. A six-month simulated prompt appears in the account. At twelve months checks pause until explicitly renewed. Timing changes and other edits cannot extend the deadline. Changing dwelling requires fresh permission.

The pilot stores no calculator figures in registration. No external notifications, landlord messages or introductions are sent. The six-month prompt stays in the account pending a separate reminder preference. Proposal delivery, authority review and occupancy-based terms belong to later review work. A pause leaves account retention unchanged.

## Renter stage 3 · My homeownership journey

The renter dashboard groups saved interests, active services and next actions. It shows no progress score or ranking. Each search is edited independently using the existing pilot questions. The later redesign of rent-first and new-build questions remains separate. Interest IDs identify the version being edited or removed. The stored first-choice flag is retained for compatibility and reassigned internally when needed.

A single exact-home permission can serve two current-home interests. Removing one of those interests or switching away from the dwelling stops shared checks and pending reviews with an explicit warning. A different search survives. Current-home help, estimate reminders and approach permission belong to the direct purchase interest. Resetting the dwelling cancels those tasks and requires fresh checks. A move-in correction leaves the confirmation clock unchanged.

After the last withdrawal a renter registration source row keeps verified account access available for managing email, adding interests or deleting details. Whole-account withdrawal and deletion remain separate. A proposal is listed only after the renter has authorised that specific current review. A supplied private review code still gates first access. The dashboard cannot disclose an unreviewed match or send external outreach.

## Renter stage 4 · Rent first and new builds

Use one editor on the public journey and dashboard. Current-home renters skip search questions. Moving renters may leave the rent flexible or give a monthly amount in whole pounds. Rental periods of six months, one, two or three years and an undecided answer are pilot choices. The suggested purchase window adds this period to the move window. Display the full range even when it crosses an existing reporting band. Use unknown for a range that cannot fit one band. A corrected window takes priority. Someone open to staying or moving can set a different purchase window for their current home.

A new build has a move window, optional purchase budget and optional preference for buying directly or renting first. The other search can suggest area, home type, bedrooms and move timing. Copying suggestions never links the records. Existing searches remain readable without the new details. A returning renter who verifies an additional search reviews it before saving. An existing interest is never overwritten by a duplicate email registration.

Migration 0010 records update choices by contact and interest, separately from marketing, exact-home checks and owner contact. New choices default off. Withdrawal stops updates for that interest. All updates remain simulated. No listings, inventory, outreach or production migration are included.

## Renter stage 5 · Founder review and opportunity measures

- Count each verified renter once in each applicable interest. Count homes using the same normalised dwelling key for both sides. Require a unit or a founder-confirmed single dwelling and keep unresolved cases in clarification. Earlier registrations need explicit active checks to qualify.
- Use a simulated in-account notice. Require fresh occupancy and interest confirmation before showing reviewed terms. Discussion and introduction permission are separate choices. Check both permissions and current terms again before simulation. Use self-reported occupancy only when the terms allow prior residence. Programme-only terms need an actual programme start date.
- Count a comparison session with a random page identifier held in memory. A valid personalised result counts as completion. Count explicit scenario selections once per session. The 30-minute handoff can link a pending registration through its 24-hour verification window. Count verified conversions once per linked session and show unmatched comparison registrations separately. Keep figures and address details out of these events.
- Use the first activation month for dwelling cohorts and include only homes old enough for each anniversary. Preserve historical pause, stop and reactivation counts when active demand changes. Treat all local evidence as synthetic.

## Local testing inbox

The loopback pilot shows one fresh test email inline after registration or sign-in. The user opens it and confirms the normal single-use link. The browser keeps the letter in page memory only. Reloading may require requesting another link. No shared list or user-supplied message lookup is available through the app.

The app requires both preview flags, exact local web and Worker origins, no Vercel environment and a synthetic recipient. The Worker marks test mail with the signed request nonce only under the local test widget conditions. The web server matches this marker, recipient, subject, worker and expected local link before showing anything. If Explorer is unavailable or the message cannot be matched, the usual email instructions remain. This convenience assumes a private development computer. Keep both servers bound to loopback and never tunnel them publicly.

## Review handover

Use AGENTS.md for stable working instructions and docs/PROJECT_STATUS.md for the evolving implementation map, evidence, unresolved findings and review walkthrough. The README points to both. Preserve the original renter proposal as historical context. The three recent product review findings remain open for founder discussion.

## Phase 8 Increment 8.1 · Documentation reconciliation

- Keep the original first-release specification as `docs/PRODUCT_SPEC_FIRST_RELEASE.md` and rewrite `docs/PRODUCT_SPEC.md` as the current consolidated specification. Later approved increments already superseded several first-release “have not” items, especially the calculator ban.
- Preserve `DECISIONS.md` and the original development briefs unchanged except for this new Phase 8 entry.
- Treat landlord-funded transactions as a hypothesis. Do not publish a fee or treat the £12,060 illustration as a commercial result.
- Reproduce the landlord illustration from the founder’s stated assumptions using the current landlord model. The rounded break-even concession is £12,060. The unrounded gap is £12,060.40. No arithmetic correction was required once those assumptions were used.
- Document that `INTRODUCTIONS_ENABLED` is currently unused by the introduce command. Leave the code unchanged in this increment. Increment 8.4 must make Disabled, Simulation and Live explicit and keep the product in Simulation.
- Record known calculator and presentation limits for Increment 8.2 rather than correcting them here.
- Research may start from the interview guides before later code increments finish. Research does not open live registration or outreach.
- A documentation-only pull request still runs lint, typecheck and tests. Screenshots are unnecessary because the interface does not change.

## Phase 8 Increment 8.2 · Calculator corrections

- Ask buyer status before showing stamp duty. Until the status is known, withhold duty and cash needed upfront. Do not assume first-time buyer relief.
- Use current English SDLT rates for a single home. Apply first-time buyer relief only when that status is chosen and the purchase price is £500,000 or less. Leave additional-property and non-resident rates out of this increment.
- Keep purchase price, estimated value and later resale separate. A lower purchase price does not automatically reduce estimated value. Growth and upkeep start from estimated value.
- Keep the Home Decision File fixtures as a regression path only when estimated value equals the purchase price and first-time buyer relief applies.
- Read landlord cash released from the completion calculation. If a sale completes after year 1, say that year 1 wealth still includes the property.
- Treat blank landlord tax as excluded, and say that the results are not complete after-tax figures.
- Do not add the £12,060 illustration to the calculator interface.

## Phase 8 Increment 8.3 · Help-only enquiries and conditional timing

- Store a help-only enquiry in `help_enquiries`, not in `renter_interests`. Verification creates a renter session and a `renter_decision_help` follow-up. It does not create a home, checks or purchase preferences.
- Count help-only records separately. Exclude them from current-renter and purchase-demand counts until the person later saves a purchase or search interest.
- Keep exact-home checks, reminders and landlord-approach permission on the existing purchase path. A help request does not grant those permissions.
- Keep the existing `depends` timing value. Show private copy that conditional timing does not contact the landlord, share answers or authorise an introduction.
- Allow a verified renter to request help after withdrawing a current-home interest. If no interests remain, record a help enquiry so the request stays outside purchase demand.
- Do not add income, savings, bank, ID, date of birth, upload or protected-characteristic fields.

## Phase 8 Increment 8.4 · Introduction controls and founder dashboard

- Make introduction mode explicit as Disabled, Simulation or Live. Keep the running product in Simulation.
- Resolve unset, unknown or `live` configuration to Simulation. Keep `liveIntroductionsAvailable` false so Live cannot be reached by setting `INTRODUCTION_MODE=live`.
- Ignore `INTRODUCTIONS_ENABLED`. It is not a live-introduction switch, and `false` does not mean Disabled. Simulated recording continues in Simulation after current review and both permissions.
- Record every introduction with `kind` of `simulation` or `live`. Lock Live inserts and kind changes at the database while Live remains unavailable.
- Show simulated and live counts separately on the founder dashboard. Existing records default to simulated.
- Add a Help-only enquiries tab. Keep those records out of purchase-demand counts. CSV export for that tab uses coded identifiers and timestamps only.
- Add `introduction_kind` to the transactions CSV as a coded field. Keep names, emails and full addresses out of exports.
- Leave the historical `live_notices` view name unchanged. It still means current opportunity notices.

## Phase 8 Increment 8.5 · Privacy, testing and technical hardening

- Stop returning the renter’s first name in the landlord permission preview. The `live_notices` column `renter` is that first name. The landlord preview now uses the neutral label “the other participant in this review”.
- Keep the existing permission sentence. Only the recipient label changed, so the landlord is not told who registered.
- Add automated checks for duplicate-email response identity, same-postcode different-flat non-match, landlord preview isolation, withdraw from headline counts including help-only enquiries, and absence of server secret names in client bundles.
- Keep synthetic registration gates, Simulation mode and Live unavailability unchanged.
- Update the runbook, launch checklist and pending founder list so they describe Simulation rather than a disabled introduction flag. Leave founder, legal, tax and launch gates open.
- Do not open live registration, live introductions, payments or outreach.
