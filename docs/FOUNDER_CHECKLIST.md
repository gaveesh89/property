# Founder checklist (for you, not for Codex)

## The setup in plain words
GitHub keeps the code. Vercel shows the website. Cloudflare keeps what people tell you. Codex writes the code; you approve each step.

In technical terms: a Next.js app on Vercel calls a Cloudflare Worker with signed requests, and only the Worker can read or write the D1 database.

## Start
1. Create a private GitHub repo. Put `AGENTS.md` at the top level and the other files in `docs/`.
2. Connect Codex to the repo.
3. Paste:
   > Read AGENTS.md, docs/PRODUCT_SPEC.md and docs/BRAND_AND_COMMS.md. Do Phase 0 only: your plan, questions, assumptions and risks. Do not write code.
4. After each phase, test on your phone before saying yes to the next.

## Accounts you need
- GitHub; Vercel **Pro** (the free Hobby plan is for non-commercial use only); Cloudflare **Workers Paid** (needed to email real users); a domain
- Cloudflare Email Sending is still labelled beta. Test delivery to Gmail and Outlook before launch

## Before you launch (not coding tasks)
| Item | Why |
|---|---|
| Solicitor view on estate agency work | Introducing buyers and sellers is estate agency work. That generally means HMRC anti-money-laundering registration and a redress scheme before trading |
| ICO data protection fee; privacy notice, terms, retention, processor list | You will hold names, emails and home addresses |
| Rent-to-buy wording under the Renters' Rights Act | Tenancies in England are now rolling; tenants can leave on two months' notice |
| Trade mark search for "Stay & Own" | Still open as far as I have it |
| Old public outreach page | Retire or align it: it describes fees, discounts, a programme and an income rule that this release does not |

## Decisions to confirm
1. **Order of launch.** On 28 November you put the research tool first. This build puts sign-up first. I have followed the newer one.
2. **£75k household income rule.** Left out. We collect no income.
3. **Fees** (£500 lettings, 0.75% sale, referral shares). Not published until confirmed.
4. **Retention periods** in PRODUCT_SPEC section 7.
5. **Who does manual follow-up**, and how quickly.

## Assumptions
- London and England first
- One founder-admin
- No homes, lenders or developers are signed up yet
- Colours and fonts come from your existing Stay & Own outreach page

## Risks to watch
| Risk | What reduces it |
|---|---|
| A landlord learns a tenant is interested | Privacy rules, automated tests, careful manual follow-up |
| Someone registers a home they do not own | Verify ownership by hand before any introduction |
| One side joins and nothing happens | Say so plainly; track time to first follow-up |
| Interest is read as demand | Headline usable terms and two-sided introductions, not sign-ups alone |
| EU database setting read as "all data stays in the EU" | It covers database storage only; Vercel and Cloudflare still process requests. Say this in the privacy notice |
| Codex drifts from the rules | One phase per pull request; you review |

## Sources
- Codex instruction files and 32 KiB default limit: https://developers.openai.com/codex/guides/agents-md
- D1 EU jurisdiction: https://developers.cloudflare.com/d1/configuration/data-location/
- Cloudflare Email Service: https://developers.cloudflare.com/email-service/
- Vercel commercial use: https://vercel.com/docs/limits/fair-use-guidelines
- Estate agency registration exemptions: https://gov.uk/hmrc-internal-manuals/economic-crime-supervision-handbook/ecsh43540
- Renters' Rights Act guide: https://www.gov.uk/government/publications/guide-to-the-renters-rights-act/guide-to-the-renters-rights-act
