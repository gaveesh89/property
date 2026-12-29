# Stay & Own | Development brief for the London pilot

## 1. Release objective

Extend the existing synthetic pilot so a renter can answer “What might buying this home cost me?” and a landlord can answer “On what terms would I sell it?” Either person must be able to reach a useful decision independently. Where their intentions overlap, the founder should be able to review one specific home and test the steps leading to a mutually authorised conversation.

Keep sign-up as the first action. The main product change is the choice immediately after email verification. Give the renter access to their home decision tool and give the landlord a comparison of selling versus continuing to let. Ask what each person wants to do *after* they see the numbers. Let people who already know what they want go straight to their next action.

**Release boundary.** Use synthetic people, properties, valuations and invitations throughout this release. Keep introductions switched off on the server. Exercise contact and outcome workflows using fixtures or a test mailbox. Show testers which outputs and events are simulated. Live outreach, live inventory, mortgage applications and transaction execution are outside this release.

### First implementation task

Walk the existing flows as a renter, landlord and founder. Locate the current registration records, verification and management links, preference ranking, address review, invitation and withdrawal rules. Locate the renter calculation engine and Home Decision File prototype. Record which components run and which exist only as prototypes. Reuse the working paths. If the calculator lives in another application, define its input/output contract and exercise it with a shared fixture before integrating it. Pass property and scenario inputs through a private handoff. Keep the renter’s email and address out of URLs and analytics. A stub must be visibly identified in test builds.

**Verified handoff checkpoint.** The existing Home Decision File is in the separate local `ra` project. Its Python entry point is `ra.costs.model.run(Inputs(...))`. The cost library ran locally at revision `b41e523`, and all ten cost-model tests passed. The external project also contains report screens. Integration with Stay & Own and a browser walkthrough of the external screens remain increment-one work. Use a synthetic valuation range as a separate input from the purchase price. The cost engine consumes a price; it does not value the home or assess mortgage eligibility.

**Shared synthetic fixture.** Run the same made-up flat twice. Set the comparison price to £500,000, deposit to £90,000, rent to £1,800 a month, mortgage rate to 5%, term to 25 years and first-time buyer to true. Run A uses full price. Run B changes only the purchase price to £450,000. Use engine version `cost-model-0.1` with assumption set `assumptions-2026-11`. The expected figures below are regression checks for those versions. The comparison does not describe an actual offer.

| Engine output | Full price | Hypothetical 10% concession |
|---|---:|---:|
| Cash required on day one | £103,642 | £101,142 |
| First-month ownership outgoings | £2,605.15 | £2,292.02 |
| First-month rent | £1,800 | £1,800 |
| Mortgage principal repaid after five years | £46,821.22 | £41,111.32 |
| Mortgage principal repaid after ten years | £106,909.65 | £93,871.89 |

The adapter passes only the selected scenario inputs. It reads upfront cash from `cash_day_one`, monthly cash from `month_one`, and the five- and ten-year scenarios from `at`. Show principal repaid, price change, remaining debt and net position separately, with assumption sources and missing costs visible. This fixture uses the engine defaults for fees and upkeep and assumes zero service charge, ground rent and insurance. Ask about those costs or mark them unknown in an interactive estimate. Treat interest, tax and fee assumptions as versioned fixture data pending review for any live release.

## 2. Renter screens and actions

| Screen | Build instruction | Result |
|---|---|---|
| R1. Choose routes | Keep the three existing routes, allow several, and ask for a first preference only when several are selected. Keep the existing area, timing and optional answers for the relevant routes. | One renter, one first preference and all selected routes. Editing the first preference updates the existing record. |
| R2. Register and verify | Keep first name, email, 18+ confirmation, privacy notice acceptance and a separate, unticked marketing option. Keep income, savings, identity documents and bank details out of registration. | Verification opens a confirmation with the first-choice action prominent. A returning user can open any other selected route. |
| R3. Buy my current home | Primary action: **Estimate the cost of owning my home**. Open the existing renter tool with the available, permitted scenario inputs prefilled. Use page memory for the estimate, keep it out of persistent browser storage, application records and logs, and discard it when the page closes. Keep the address-check and estimate inputs separate. Show the estimated value range, cash required upfront, monthly ownership outgoings beside current rent, and five- and ten-year outcomes. Show where figures come from and which assumptions the user can change. | The renter can compare an indicative full-price purchase with a hypothetical concession. Distinguish an assumed concession from terms a landlord has actually proposed. Distinguish cash outgoings from equity built through mortgage repayments. |
| R4. Decide after the estimate | Offer **Keep this private**, **Revisit later**, **Share a landlord sign-up link myself**, and **Ask the team for help**. Revisit later returns the user via their management link. Ask separately if they want a reminder. | For pilot measurement, count the choice in aggregate. **Keep this private** ends the scenario and discards inputs and results from page memory. Show that consequence before the choice. **Revisit later** returns the user to their registered routes via management and opens a fresh estimate. Explain that figures must be re-entered. A user may finish here. Sharing or copying a link gives the founder no authority to contact its recipient. |
| R5. Rent first, consider buying later | Branch on current home, another home or either. For the current home, capture when the renter would be ready and whether they want a private check. For another home, use preferred areas, timing and willingness to move. “Either” preserves both interests. | Until a specific authorised proposal exists, confirm the preference and explain what would have to happen next. |
| R6. New build | Use preferred area, move window and optional budget. Make budget skippable. | Confirm the interest and state that the pilot has no available homes. Send the record to the new-build demand queue. |
| R7. Review proposed terms | Only display terms the landlord has authorised for that recipient or chosen to include in a valid invitation. Show price or pricing basis, conditions, deadline and required action. Allow the renter to run the ownership estimate again using the proposal. | Offer **Interested in discussing**, **Timing does not work**, **Decline**, or **Ask a question**. Interest is a response to terms. Permission for a specific introduction is a separate action. |

**Question logic.** Replace “Would you like to understand your options first?” with the actual estimate action. If retaining the answer for existing records, use it only to select the confirmation’s primary action. Make “Have you discussed a sale?” optional and use it to tailor founder follow-up if help is requested. A “yes” cannot trigger contact.

**Private address check.** Give it its own optional action, **Check privately whether this exact home is registered**. Before submission, say “Only the Stay & Own team can review a possible match. Entering your address sends no message to your landlord.” An address supplied for an estimate is usable for matching only when the renter explicitly chooses the check. Confirmation must look the same whether another record exists or not. Let the renter cancel the check independently. Preserve their estimate and route preferences.

## 3. Landlord screens and actions

| Screen | Build instruction | Result |
|---|---|---|
| L1. Register one property | Keep unit-level address, property type, occupancy, routes, ranking, contact details, authority declaration, privacy notice and optional marketing. Offer a sitting-tenant sale only for a tenanted home. Ask once whether the landlord would consider that tenant. Reuse the answer across sale routes. | One owner may manage several distinct properties. Verified email and verified authority are separate facts. |
| L2. After verification | Primary action: **Compare keeping and selling this property**. Secondary actions: **I know my terms** and **Come back later**. | A landlord can explore the economics privately, skip directly to proposed terms, or leave after registration. |
| L3. Compare alternatives | Implement the three scenarios in section 4. Let the landlord vary price, concession, timing, costs and reinvestment rate before selecting any terms. | Private trial figures remain separate from saved proposals. They are invisible to renters and excluded from founder counts of proposed terms. |
| L4. Save proposed terms | Provide **Use this scenario to draft terms**. Show the selected fields in an editable summary. Require an explicit save and label the result **Private proposal for team review**. Apply the route rules in section 5. | Store a dated proposal version. The landlord can draft more than one route for a property. Tracking and display always identify the route and version. |
| L5. Choose next action | Offer **Keep for review**, **Request help with terms**, or, for an eligible property, **Create a private invitation to share myself**. Preview the exact fields that a recipient will see. | An invitation shares only the approved snapshot, property type, street, postcode district and existing authority-status notice. Keep invitations revocable. Never expose recipient opens, clicks, registration or decisions to the landlord. |

## 4. Landlord comparison engine

Show all three options side by side on the **same start date and horizon**. Provide a one-year income view and five- and ten-year wealth views, consistent with the renter tool. Show the assumptions behind each result. Use reproducible calculations and round only for display.

| Option | Inputs and calculation |
|---|---|
| Keep letting | Start with expected rent collected after void periods. Subtract operating expenses, mortgage payments and applicable estimated tax to show spendable cash. For end wealth, add cumulative retained cash to estimated sale value less remaining debt, exit costs and applicable estimated disposal tax. Use the mortgage schedule so principal repaid reduces debt. Avoid double-counting it as an additional return. |
| Sell to the sitting tenant | Show the valuation or comparison basis, concession and actual proposed sale price. Cash available to reinvest at completion equals sale price less mortgage redemption balance, selling costs, any early repayment charge and applicable estimated disposal tax. Count property income and costs until completion. Apply the chosen investment return only from completion. |
| Sell on the open market | Start with the expected **achieved** price range. Allow different fees, completion timing, voids and carrying costs. Apply the same proceeds and reinvestment calculation as the tenant-sale route. Show any advantage attributed to an earlier or cheaper tenant sale as an editable assumption. |

**Model rules**

- Use 10% concession and 5% gross annual reinvestment return as labelled example inputs. Allow zero concession, other discounts, lower returns and property price falls or gains. Label the return as assumed, with a term and an editable renewal assumption if projecting beyond it.
- Distinguish **annual income available to spend** from **end wealth assuming income is retained**. State whether income is spent, retained as cash or reinvested. Apply the same convention across scenarios. Show gross results where tax is unknown and invite an optional tax estimate. Never silently treat an unknown tax bill as zero or describe incomplete results as after-tax.
- If sale costs and debt exceed sale proceeds, show the cash shortfall. Apply investment returns only to positive investable proceeds. If key inputs are unknown, show a range or an incomplete result, and identify the missing input.
- A useful output is “At this sale price you would release £X and receive an estimated £Y a year at your assumed rate.” The landlord chooses the price they would consider. A calculator result cannot create a listing or publish terms.

**Engineering fixture.** Use a £500,000 comparison value, 10% concession, £200,000 redemption balance, immediate completion, and explicitly set fees and tax to £0 for this test. Expect a £450,000 tenant sale, £250,000 investable proceeds and £12,500 gross first-year investment income at 5%. Under the same assumptions a £500,000 open-market sale yields £300,000 and £15,000 respectively. With £10,000 selling costs added to the tenant sale only, expect £240,000 and £12,000. Add these acceptance cases before accepting the comparison engine:

| Scenario | Expected behaviour |
|---|---|
| Full-price sale to the tenant | At £500,000 with identical costs and timing, tenant and open-market sale produce identical proceeds and income. Offer full price as a visible starting choice alongside the concession example. |
| Completion halfway through year one | With £250,000 released, a 5% simple annual income assumption and exactly half a year remaining, show £6,250 first-year investment income. Account separately for property cash flow up to completion. |
| Debt exceeds the sale price | A £450,000 sale, £460,000 redemption balance and £10,000 costs requires £20,000 additional cash. Investable proceeds and investment income are both £0. |
| Disposal tax unknown | With £450,000 sale price, £200,000 debt and £10,000 costs, label £240,000 as proceeds before disposal tax. Leave after-tax proceeds and income unresolved until the tester supplies a tax estimate. |

## 5. What makes terms usable for founder review

| Route | Required for “usable terms” |
|---|---|
| Straight sale to sitting tenant | Tenanted property, explicit yes to the sitting tenant as a potential buyer, intended sale window, and an indicative price or a defined valuation method. If price is still to be established, show that uncertainty. A full-price offer qualifies. |
| Concessionary sale | Straight-sale fields plus concession amount or percentage, comparison basis and figure, and the price implied. Require the expiry date and the specific action due by that date (express interest, agree price, or complete). A missing date or required action leaves this route in draft. |
| Sale after a period of renting | Current or future tenant, months before the tenant could first ask to buy, treatment of time already lived there, decision window, pricing method, whether the owner intends to sell if conditions are met or will decide later, and what happens if the renter declines. Render these two kinds of proposal in different plain-English language. |
| General sale or possible future interest | A landlord who answers “no” or “maybe” to a sitting-tenant sale can use the comparison and request help. Count the property as landlord interest only for that route. |

“Usable” means a human can explain the proposal accurately. It does not establish ownership, financing, agreement or permission to disclose it. Determine completeness server-side, and recompute it after edits, expiry or occupancy changes.

## 6. Founder review, permissions and return visits

1. **Address review.** Consider only active, verified registrations with renter permission for a private check. Normalise address formatting and require the same dwelling. A confirmed different unit excludes the candidate. A missing or ambiguous unit in a multi-unit property goes to manual address clarification where there is building-level evidence. Postcode alone creates no candidate. Record the reviewer, decision and date. Do not reveal the other registration.
2. **Transaction review.** For a confirmed dwelling, check ownership or authority, intended buyer, route, proposed price or valuation method, action due, and overlapping time windows. Store each as confirmed, unknown or incompatible as appropriate. Timing mismatch produces a deferred or incompatible case. Unknown financing stays visible as unknown. A willing buyer and seller can discuss a price before a mortgage is confirmed.
3. **Help request.** Create one task owned by the pilot founder, acknowledge it to the requester, show a cancellation link and reply first to the requester by verified email. Make the staffed response target configurable and display it only after the founder sets it. A request for assistance with terms, a request to approach a landlord and permission for an introduction are separate actions. For an approach, confirm the intended recipient, message scope and current permission before any future human outreach.
4. **Specific introduction.** Record independently for each participant the property, counterparty, purpose, information to share, proposal version, decision and timestamp. Show each person what accepting will disclose. The founder may mark a case “both permissions current” only when both records refer to the same introduction. A changed counterparty or materially changed terms requires fresh permission. Keep “permitted”, “introduction made” and “conversation held” as distinct events. In this release, only simulated progression is available.
5. **Edit, withdraw, delete.** Continue to use the private management path. Editing terms creates a new version and invalidates invitations that would show superseded terms. Withdrawing interest follows the current account-wide rule across registrations under the same email. Explain that scope before confirmation. Remove withdrawn records from active counts, close pending tasks and prevent outstanding invitations or permissions from being used. Deletion uses the existing deletion flow across linked personal records. Recheck active status and permissions at action time, including when a founder has an old page open.

Keep separate founder queues for possible address matches, renter approach requests, landlord terms assistance and new-build demand. One queue item must never grant the permission associated with another. For records predating this release, preserve existing choices, represent new unanswered fields as unknown and never infer matching or sharing permission from the presence of an address.

## 7. Pilot measures and outcome recording

| Measure | Counting rule | Decision it informs |
|---|---|---|
| Verified demand | Count distinct active verified renters once overall. Report first preference separately from all selected routes. Count landlord properties by distinct dwelling and keep ownership-review status visible. | Which routes have demand and where supply is missing. |
| Decision-tool use | Count estimate viewed and subsequent action by eligible renter or landlord property. Store aggregate usage separately from private scenario inputs. | Whether the tool helps people decide, and where they leave before choosing. Treat an explicit decision to finish privately or keep letting as a completed decision. |
| Usable terms | Count distinct properties with at least one current usable proposal. Break down by route without summing route totals into the unique-property total. | Whether landlords move from curiosity to terms someone could act on. |
| Two-sided progress | For each distinct renter–property case, distinguish address reviewed, compatible intent, both permissions current, introduction made, conversation held, terms agreed, finance confirmed, and completed, deferred or declined. Allow finance confirmation whenever evidence arrives. Record an optional blocker. | Identify the specific obstacle before changing acquisition, the model, the form or follow-up. |
| Acquisition source | Record independent registration, renter-shared link, landlord invitation, founder-assisted or unknown. Preserve the privacy of invited renters. | Compare deliberate approaches with coincidental address overlap. |
| Completed cases | With permission, compare estimated and actual upfront cash, monthly cost, landlord proceeds and time to completion. Keep longer-term research participation optional and separate. | Test product accuracy and identify improvements. |

Show counts with their denominators, including conversations held per introduction made. Report two different questions. For decision support, count eligible tool users who explicitly chose a next action, including finishing privately or keeping the property. For two-sided progress, count distinct renter–property cases reaching each agreed milestone. For landlord proposals, separate properties that viewed a comparison before their first usable save from those that took the direct terms path. Give each path its own denominator of distinct properties entering it, disclose overlap for properties that tried both, and do not add the rates or attribute a save to a comparison viewed later. Keep simulated records separate from live business evidence. One live pair choosing to discuss credible terms is a feasibility milestone. Repeat cases and completed sales are the later evidence of a repeatable service.

## 8. Delivery order and acceptance

**Deliver in three reviewable increments.** First, connect the renter tool and implement post-verification choices, private address checking and route-specific confirmation. Gate this increment on independent address-check opt-in and cancellation, identical confirmation for matches and nonmatches, private scenario disposal, and no inferred permission for older addresses. Second, deliver the landlord comparison with the numeric fixture, private drafts and all three terms rules. Gate this increment on recipient preview of the exact saved invitation snapshot, revocation on material edits, and separation of trial figures from founder records. Third, connect founder review, permissions, return visits and dashboard measures. Demonstrate each increment with synthetic data through the ordinary user interface.

| Acceptance case | Expected result |
|---|---|
| Renter selects all three routes, verifies twice and changes first preference | One verified renter. All routes remain selected. The primary next action changes. |
| Renter estimates a home using its full address and finishes privately | Estimate visible before finishing. Finishing discards the figures; a return visit starts fresh. No stored scenario, match check, founder approach task, third-party contact or disclosure. |
| Flat 2 renter opts in, Flat 3 landlord registers, and another record lacks a unit | Flat 3 cannot match Flat 2. An otherwise plausible ambiguous building record requires clarification. Postcode-only entries never match. |
| Landlord registers a vacant home and explores selling | Sale comparison available. Sitting-tenant sale and invitation actions unavailable, including through direct requests. |
| Landlord tries a 10% concession, then saves only a full-price proposal | Only the saved straight-sale terms are available for review. The private trial concession never appears in the invitation or terms count. |
| Renter wants to buy in six months and owner specifies two years, both inflexible | Address can be confirmed. Case records incompatible timing. No automatic reminder or introduction. |
| Concession has an expiry date but omits the required tenant action | Draft saves. Proposal cannot be marked usable. Invitation cannot present incomplete terms as an actionable concession. |
| A renter requests help twice, or cancels before founder action | One active task for the same request. Cancellation prevents further action. Landlord receives no automatic contact. |
| Both people grant permission in the synthetic pilot | Dashboard records two specific permissions. No external introduction is sent, including on retry. A conversation requires a separate recorded event. |
| Landlord changes material terms, revokes an invitation or withdraws while an old link is open | Old terms and permissions cannot be used. Recipient sees a generic unavailable message. Current counts and queues reflect the change. |
| Renter wants a new build and no supplier has a home | Preference saved once. User sees a truthful confirmation. No listing, match or tenant-sale opportunity is created. |

**Demo for sign-off.** Walk through one renter who stops after getting a private estimate, one landlord who decides to keep letting, and one synthetic household that reaches a founder-reviewed, mutually authorised conversation in simulation. All three are successful demonstrations of the product. Only the third counts as two-sided progress.
