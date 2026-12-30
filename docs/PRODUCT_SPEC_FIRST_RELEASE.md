# Stay & Own: product specification, first release

**Historical document.** This is the original first-release specification. Later approved increments expanded the synthetic pilot. The current consolidated specification is [PRODUCT_SPEC.md](PRODUCT_SPEC.md). Preserve this file as the original brief. Do not treat its “have not” list as a description of the current checkout.

## 1. Scope
**Have:** landing page; renter journey; landlord journey; email verification; private property records; invitation links; preference management and withdrawal; permission-based follow-up; founder dashboard; privacy, terms and "how we earn" pages.

**Have not (do not build):** user accounts or passwords; automated matching scores; chat or messaging between parties; payments; mortgage, affordability or valuation calculators; document upload; property listings or search; developer or partner portals; AI features; native app; the Home Decision File (leave one disabled "coming later" slot on the renter confirmation page; do not import or modify its code).

Launch area: London. Accept other UK postcodes, label them `outside_launch_area`, and say we are not operating there yet.

## 2. Pages
| Route | Purpose |
|---|---|
| `/` | Headline, two buttons, how it works, privacy promise |
| `/renter` | Renter journey, one question per screen |
| `/landlord` | Landlord journey |
| `/check-email`, `/verify` | Email verification |
| `/manage` | Magic-link page: view, edit, withdraw, delete |
| `/invite/[token]` | Property-specific invitation to a tenant |
| `/privacy`, `/terms`, `/how-we-earn`, `/contact` | Trust pages |
| `/admin` | Founder dashboard |

## 3. Renter journey
Q1 "Which of these would you consider?" (multi-select, at least one):
- `buy_current`: I'd like to buy the home I rent now
- `rent_to_buy`: I'd consider renting a home with the option to explore buying it later
- `new_build`: I'd consider buying a new-build home

If more than one is chosen, ask "Which would you like to explore first?" Keep all choices.

| Choice | Ask |
|---|---|
| buy_current | Postcode. When might you consider buying (`0-6m, 6-12m, 1-2y, 2y+, not_sure`). Have you discussed a sale with your landlord (`yes, no, prefer_not`). Tick option: "I'd like to understand my options first" |
| rent_to_buy | "In your current home, another home, or either?" Then preferred areas, when you might be ready, would you move to join a programme (`yes, no, maybe`) |
| new_build | Preferred areas, budget band (optional, includes "don't know"), when you might move |

Then: first name, email, "I am 18 or over", acceptance of privacy notice, optional separate unticked marketing box.

Full address (flat/unit, building, street, postcode) is **optional**, asked only under: "Add your full address if you want us to check privately whether your home has also been registered."

Beside the submit button: **"Your landlord will only hear from us if you ask us to contact them."**

## 4. Landlord journey (one property at a time)
Step 1: location (postcode; full address), property type (`flat, house, maisonette, other`), occupancy (`tenanted, vacant`).
Step 2: "What would you consider for this property?" (multi-select, then rank):
- `sell`: I'm looking to sell
- `sell_to_tenant`: I'd sell to my current tenant (hide if vacant)
- `later_purchase`: I'd consider letting a tenant buy after renting for a while

Step 3: name, email, "I own this property or am authorised to act for the owner", privacy acceptance, optional marketing box. **Submit here.** Terms are completed afterwards from `/manage`.

| Route | Terms to capture after sign-up |
|---|---|
| sell | Sale window. Would you consider your sitting tenant as buyer (`yes, no, maybe`). Only `yes` makes it a tenant-purchase opportunity |
| sell_to_tenant | Concession stance (`offer, open_to_discuss, intended_price`). If `offer`: amount or percentage; measured against (`independent_valuation, asking_price` + figure); available until (date); **"What would your tenant need to do by that date?"** (`express_interest, agree_price, complete_purchase`) |
| later_purchase | Current or future tenant. Months of renting before the tenant could ask to buy. Does time already lived there count. How long the tenant has to decide. How price is set (`valuation_at_time, agreed_now, to_discuss`). Is the **sale itself** open (`intends_to_sell_if_terms_met, decides_later`). If the tenant does not buy (`continue_renting, discuss`) |

Every terms screen offers "I'd like help working out the terms".
- Never present the months field as a minimum tenancy, fixed term or lock-in.
- Never offer "tenancy ends if the tenant does not buy" as a choice.
- If the landlord may decide later whether to sell, the label is **"Landlord willing to discuss a future sale"**.
- "Option to buy" appears nowhere unless an admin sets `terms_legally_reviewed=true`; no such flow exists in this release.

## 5. After sign-up
Verification email, then a summary: what you selected, your next action, change or withdraw link.

| Situation | Behaviour |
|---|---|
| Renter wants current home, landlord not joined | Three choices: keep it private (default); copy a neutral invitation to share yourself; "Ask Stay & Own to help approach my landlord" (separate form, explicit consent, creates a follow-up task; nothing is sent automatically) |
| Landlord willing to sell to tenant, tenant not joined | Landlord can create a private invitation link to share |
| Both register the same home | Internal `possible_match` flag only. Nobody is told |
| Rent-to-buy or new build elsewhere | Save preferences. State plainly: "No home is available yet. We'll contact you if that changes." New-build interest has its own queue |

### Invitation links
- 128-bit+ random token, stored hashed, expires after 60 days, revocable by the landlord
- Page shows: property type, street and postcode district, the routes and terms the landlord entered, and "We have not yet verified ownership of this property"
- The tenant registers independently. **The landlord sees no open, click or registration status**
- Do not put names, emails or addresses in the URL. `noindex`. `Referrer-Policy: no-referrer`
- The neutral renter-to-landlord link carries no renter identifier

### Matching
Build `address_key` from normalised postcode + building number or name + flat or unit. Exact key equality creates `possible_match`. Missing or ambiguous unit goes to `needs_check`. A human confirms the unit, ownership, each side's wishes and both permissions. Never reveal to any user whether an address is already registered.

## 6. Data model (D1, versioned SQL migrations)
- `contacts` (id, email_normalised unique, first_name, verified_at, status, created_at)
- `renter_interests` (id, contact_id, route, is_first_choice, areas, timing, budget_band, current_or_other, would_move, discussed_with_landlord, wants_options_first)
- `properties` (id, address fields, address_key, postcode_district, type, occupancy, in_launch_area)
- `landlord_offers` (id, contact_id, property_id, route, rank, terms_json, terms_status `none|partial|usable|needs_help`)
- `renter_homes` (contact_id, property_id nullable, postcode)
- `consent_events` (append-only: contact_id, purpose, granted, wording_version, timestamp). Purposes: `service, marketing, approach_landlord, introduction`
- `invitations`, `matches`, `introductions`, `follow_ups`, `outcomes`, `admin_audit`
- `tokens` (hashed, purpose, expires_at, used_at)

Count rules: one renter with three routes is one person. One landlord with three properties is one contact and three opportunities.

## 7. API and security
- zod validation on Vercel **and** in the Worker, from `packages/shared`
- Vercel to Worker requests signed with HMAC (timestamp + body), 5-minute window
- Turnstile verified server-side on every public form; rate limit by IP and email
- Parameterised queries only
- Identical response whether or not an email already exists
- Magic links and verification: single use, short expiry (30 minutes for manage and admin, 24 hours for verification). A GET never consumes a token; require a button press
- Admin: allow-listed emails, magic link, secure httpOnly cookie, 8-hour session, every view of a record and every export written to `admin_audit`
- Security headers including CSP. No personal data in logs or error reports
- Deletion removes personal data; keep only an anonymised count and the minimum consent proof

**Retention (founder to confirm):** unverified sign-ups deleted after 7 days; no contact for 12 months triggers a "still interested?" email, then deletion after 30 days.

**Email:** put sending behind an `EmailSender` interface so the provider can be swapped. Transactional only. Marketing sends are out of scope.

## 8. Founder dashboard
Four numbers at the top, verified and not withdrawn:
1. **Renter sign-ups** (unique people), split by first-choice route and area
2. **Landlord properties**, split by route, occupancy and timing
3. **Properties with usable terms**: concession or pricing basis AND relevant dates AND (for a concession) the required tenant action
4. **Introductions accepted by both**, then conversations held and outcomes

Separate tabs: People, Properties, Potential transactions. Queues: possible matches, landlord-approach requests, help-with-terms, new-build demand.
Stall reasons: `price, timing, finance, property_suitability, changed_mind, other`.
CSV export excludes free text and full addresses by default.

## 9. Environments and delivery
- Local, preview, production. Preview and production use **separate** D1 databases, secrets and Turnstile keys
- GitHub Actions on every PR: lint, typecheck, unit, Playwright, secret scan, dependency audit
- Protect `main`. Vercel builds previews from PRs; production only from `main`
- Protect preview deployments from public access; `noindex`
- Production migrations are run manually, after approval
- `docs/RUNBOOK.md`: setup, secrets, migrations, rollback, backup and restore, deleting a person's data, data incident steps

## 10. Build phases (one PR each, stop after each)
0. Plan, questions, risks. No code
1. Repo, CI, design tokens, landing and trust pages
2. Worker, D1 schema, signed requests, Turnstile
3. Renter journey and verification
4. Landlord journey and terms
5. Manage, withdraw, delete, invitation links
6. Dashboard, matching flags, follow-ups
7. Hardening: accessibility, security, tests, runbook, launch checklist

## 11. Acceptance tests (must be automated)
- Landlord session and invitation endpoints return no renter data in any response
- Registering the same home on both sides changes nothing either user can see
- Same postcode, different flat: no match
- Renter sign-up sends nothing to any other address
- Expired, reused or revoked tokens fail
- Duplicate email gives the same response as a new one
- Introductions cannot be recorded with only one permission, or while the flag is off
- Withdraw removes the person from all four headline numbers
- Both journeys complete on a 375px screen and by keyboard only
- No third-party cookies and no analytics requests
