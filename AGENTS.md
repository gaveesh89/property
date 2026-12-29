# AGENTS.md: Stay & Own

## Reviewing the project

Start with [the project status and review guide](docs/PROJECT_STATUS.md) for what works, why it exists, the code map, simulated boundaries and known gaps. Review the whole checked-out tree when asked for a project review. The latest pull request may cover only one increment. The Phase 0 instruction below describes the original build sequence. For ongoing work, check the current stage and the founder’s request.

Keep enduring instructions here. Update the status guide when a change affects project scope, behaviour or outstanding risks. Record the rationale in `docs/DECISIONS.md`.

## Read first
Before writing code, read both files in full. They are part of these instructions.
- `docs/PRODUCT_SPEC.md`: what to build, data, privacy logic, build phases, tests
- `docs/BRAND_AND_COMMS.md`: look, voice, wording rules, approved copy

If the files conflict, privacy and legal rules win, then PRODUCT_SPEC, then BRAND_AND_COMMS.
If something is not specified and affects privacy, money, legal wording or contacting a person, stop and ask. Otherwise choose the simplest option and note it in the PR.

## Mission
A sign-up service for London with two entry points: **I'm a renter** and **I'm a landlord**.
It must show the founder who wants to buy, who wants to sell, where the same home appears on both sides, and whom we have permission to contact.

Core rule: a renter's sign-up describes **what they want**. A landlord's sign-up describes **what they are willing to offer on one property**.

## Stack (do not add vendors without approval)
- **GitHub:** one private repo, pull requests, GitHub Actions
- **Vercel (Pro plan):** Next.js (current stable, App Router), TypeScript strict. Website and founder dashboard. Functions in `lhr1` (London)
- **Cloudflare, data collection only:** one Worker (data API), D1 (database, created with `--jurisdiction eu`), Turnstile (bot check), Email Sending (transactional email only; Workers Paid plan)
- Not allowed: Cloudflare Pages or site hosting, other databases, third-party analytics, ad pixels, chat widgets, session recording, AI/LLM calls

## Request path
Browser -> Next.js server route (Vercel) -> signed request -> Worker -> D1.
The browser never calls the Worker or D1 directly. No database or API secret reaches the client bundle.

## Repo layout
```
apps/web        Next.js site and /admin
apps/api        Cloudflare Worker, wrangler config, D1 migrations
packages/shared zod schemas, enums, copy keys
docs/           specs, decisions log, runbook
.github/        CI workflows
```
Use pnpm workspaces. Keep `.env.example` current.

## Non-negotiables
1. A landlord can never see, infer or be told that a tenant has registered, opened a link, or what they entered, unless that tenant explicitly asks us to share it.
2. A renter's landlord is never contacted unless the renter requests it in a separate action.
3. A postcode alone never creates a match. Matches are flags for human review.
4. No introduction without recorded permission from both sides. Introductions stay switched off (`INTRODUCTIONS_ENABLED=false`) until the founder turns them on after legal checks.
5. Do not collect: income, savings, bank or card details, ID documents, date of birth, file uploads, or protected characteristics.
6. No pre-ticked boxes, countdowns, false scarcity, or invented numbers, testimonials, partners or logos.
7. No wording that offers advice, a guarantee, or an "option to buy" (see BRAND_AND_COMMS).
8. No secrets or real personal data in Git, logs, URLs, tests or preview environments.

## How to work
- One phase per pull request, in the order in PRODUCT_SPEC section 10. Stop after each for founder review.
- Start with Phase 0: reply with a plan, open questions and the risks you see. No code yet.
- Never deploy to production, run production migrations, change DNS, buy services or send email to real people without the founder's explicit yes.
- Use synthetic data only (`@example.com`, made-up addresses).
- Check current vendor documentation before configuring Vercel, Cloudflare or Turnstile. Do not rely on memory for limits or APIs.
- Log every judgement call in `docs/DECISIONS.md`.

## Definition of done (every PR)
- `pnpm lint && pnpm typecheck && pnpm test` pass; Playwright journeys pass at 375px and 1280px
- Accessibility: WCAG 2.2 AA, automated axe checks clean, keyboard-only run completed
- Privacy tests in PRODUCT_SPEC section 11 pass
- PR description lists: what changed, how to test, assumptions, risks, screenshots

## Code review rules
Reject any change that: exposes one party's data to the other; logs personal data; adds tracking; adds a form field not in the spec; changes legal or consent wording without approval; weakens token, rate-limit or auth checks.
