# Stay & Own

Stay & Own is a local London pilot for renters and landlords to explore a possible purchase privately. A founder reviews matching homes and records permission before a simulated introduction.

The current stage is Phase 8: document the commercial and financial position, then validate it before expanding the platform. Application behaviour remains the synthetic pilot. Live participation, payments and external communications stay off.

**Start here for a full review** · [Project status, rationale and known gaps](docs/PROJECT_STATUS.md) · [Current product specification](docs/PRODUCT_SPEC.md) · [Agent instructions](AGENTS.md) · [Commercial model](docs/COMMERCIAL_MODEL.md) · [Financial models](docs/FINANCIAL_MODELS.md) · [Validation plan](docs/VALIDATION_PLAN.md) · [Pending founder decisions](docs/PENDING_DETAILS.md)

## Local review

Use Node.js 24 and pnpm 10.34.9. From the repository root, run `pnpm install --frozen-lockfile` and `pnpm dev`. Visit http://localhost:3000.

This starts the UI. Interactive verification also requires the local Worker and synthetic configuration below. Older phase headings in this README describe how the pilot was built. They are setup notes, not the current product stage.

### Inline testing inbox

Use a private loopback setup with fictional participants only. Copy the example files described under Phase 2 if local settings do not already exist. Keep the shared signing secret and local configuration out of Git.

- Web settings in `apps/web/.env.local` require `RENTER_PREVIEW=true`, `LOCAL_SYNTHETIC_PREVIEW=true`, `WORKER_ORIGIN=http://127.0.0.1:8787` and the local Turnstile test site key.
- Worker settings in `apps/api/.dev.vars` require `WEB_ORIGIN=http://127.0.0.1:3000`, `TURNSTILE_HOSTNAME=127.0.0.1`, the corresponding Turnstile test secret, a synthetic sender and a synthetic founder allow-list. Use the passing test pair for the local test response expected in `apps/api/src/index.ts`. Keep `INTRODUCTION_MODE=simulation`. `INTRODUCTIONS_ENABLED=false` is not a live-introduction switch.
- Apply `pnpm --filter api migrate:local`. Run `pnpm --filter api exec wrangler dev --local --ip 127.0.0.1 --port 8787` and `pnpm --filter web dev --hostname 127.0.0.1 --port 3000` in separate terminals. Use the same local persistence directory for migrations and the Worker.
- Open http://127.0.0.1:3000 using the numeric host. Try `/renter`, `/landlord`, `/manage` or `/admin`. Open the inline email and confirm. If it is unavailable, check the local Worker email viewer and configuration. Never expose either server publicly.

## Checks

Run `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build`. Install Chromium with `pnpm exec playwright install chromium` and run `pnpm test:e2e`. The suite starts the production build on port 3180. PR checks also audit dependencies, scan the Git history for secrets and retain desktop and mobile screenshots.

For a later protected Vercel preview, select `apps/web` as the root directory and enable authenticated Deployment Protection before connecting the repository. Keep production deployment subject to explicit founder approval.

## Phase 2 data foundation

Run `pnpm --filter api migrate:local` to apply the versioned schema to local D1. Run `pnpm --filter api dev` for a local Worker. The root test command bundles the Worker and checks the server-only form helper against an isolated Worker runtime, D1 and a simulated Siteverify endpoint. It needs no account or secrets. The root build bundles the Worker in dry-run mode and builds the website.

For manual local integration, copy `.env.example` to `apps/web/.env.local` and `apps/api/.dev.vars.example` to `apps/api/.dev.vars`. Generate one random signing secret of at least 32 bytes and set it on both servers. Use a Turnstile secret for the Worker and configure the exact widget hostname. Future form routes must derive the client IP from trusted platform metadata, call the helper on the server and proceed only on success. The helper can throw if its configuration or network connection fails.

Hosted environments use their own Wrangler D1 bindings, Vercel server variables, Worker secrets and Turnstile widgets. The IDs and hostnames in the named environments await founder setup. Select the EU jurisdiction when creating each remote database. Production provisioning and migrations require separate approval. [Cloudflare D1 jurisdiction](https://developers.cloudflare.com/d1/configuration/data-location/) · [Wrangler environments](https://developers.cloudflare.com/workers/wrangler/environments/) · [Turnstile validation](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/)

## Phase 3 renter preview

Open `/renter` to review the three routes. The form keeps answers in page memory. Only the synthetic preview accepts submissions. For local end-to-end review, apply the local migrations and start Wrangler in local mode. Configure the server variables in the example files, set `RENTER_PREVIEW=true`, configure the matching Turnstile widget and server secret, and restart Next. The Worker checks the widget hostname and action on both submission and verification. Set `WEB_ORIGIN` to the local Next origin, and use a made-up sender and recipient at example.com. The local Worker email binding captures verification mail. Open its link and confirm explicitly. The optional `PILOT_POSTCODES` list classifies synthetic postcode fixtures in preview only. A real launch-area reference remains a founder decision.

The browser tests use a synthetic widget key at build time and intercept the widget and submission endpoints. To reproduce CI locally, set `NEXT_PUBLIC_TURNSTILE_SITE_KEY=synthetic-widget-for-browser-tests` for the build before running Playwright. Worker tests use local D1 and an in-memory email sender.

## Phase 4 landlord preview

Use the same synthetic preview configuration as Phase 3. At `/landlord`, enter one made-up property and rank the routes that apply. Confirm the verification email and follow the link to `/manage` to enter the terms for each route or request help. To return later, request a fresh link on that page. Verification and saved terms are visible only through the authenticated landlord flow. The browser suite reviews registration and terms at both viewport sizes. Local Worker tests cover ownership, expiry, concurrent-safe registration, help requests and renter privacy.

## Phase 5 management and invitations

At `/manage`, choose renter or landlord and request an email link with synthetic details. Confirm within 30 minutes to view or edit the selected role. Renter preferences, landlord property routes, terms and marketing settings can be updated. Both withdrawal and deletion ask for confirmation and apply to the email across both roles.

Landlords can create or revoke a private invitation for an eligible tenanted property. Copy the newly issued link before leaving the page. The recipient sees the property type, street, postcode district and proposed routes and terms. The link expires after 60 days. Renters may share the ordinary `/landlord` link themselves without an identifier.

The local D1 suite covers role isolation, editing, invitation expiry and revocation, withdrawal, deletion, and anonymised counts. Use synthetic data until the founder approves the retention decisions in `docs/PENDING_DETAILS.md`.

## Phase 6 founder dashboard

In the synthetic preview, set the Worker’s `ADMIN_EMAILS` to a comma-separated list of test addresses ending in `@example.com`. Open `/admin`, request a link through the local email binding and press **Sign in**. Review people, properties, potential transactions and the four follow-up queues. Export the current section to inspect its restricted CSV columns. Dashboard records and exports require an active founder session. Missing founder inputs are tracked in [PENDING_DETAILS.md](docs/PENDING_DETAILS.md).

## Phase 7 handover

Use the [operations runbook](docs/RUNBOOK.md) for setup, recovery, deletion and incidents. The [launch checklist](docs/LAUNCH_CHECKLIST.md) brings the engineering evidence and remaining founder decisions together.

## London pilot renter increment

Open `/renter/estimate` to review the synthetic comparison directly. After verification, a renter can explore each selected route from their confirmation or management page. The current calculator runs in the browser. The precomputed Home Decision File examples are regression fixtures. To regenerate those fixtures, run `scripts/build-renter-scenarios.py` from this repository with the external calculator’s Python environment. Neither repository needs a running calculator server. Apply the local migrations before using address checks or follow-up requests.

## Landlord keep-versus-sell comparison

Open `/landlord/compare` to try the synthetic example. In landlord management, choose the property and select **Compare keeping and selling this property** to use its occupancy and eligible proposal routes. Change the completion month, mortgage, costs and reinvestment assumptions to compare year-one income with five- and ten-year wealth. Drafting terms copies only the selected proposal fields into the private terms form. Save explicitly to record a version. Apply local migrations before saving proposals.

The renter comparison asks for purchase price, estimated value and buyer status. Stamp duty stays blank until buyer status is chosen. A lower purchase price does not automatically reduce estimated value.

The illustrative five-year tenant-sale comparison used in Phase 8 is documented in [FINANCIAL_MODELS.md](docs/FINANCIAL_MODELS.md). It is not a default calculator example and it is not a fee.

## Phase 8

Increment 8.1 reconciles documentation and prepares validation. Increment 8.2 corrects the private calculators. Increment 8.3 adds help-only enquiries and private conditional timing. Increment 8.4 makes introduction mode explicit and keeps the product in Simulation. Increment 8.5 closes remaining synthetic-pilot privacy, test and operational-safety defects. Later increments are listed in [PRODUCT_SPEC.md](docs/PRODUCT_SPEC.md) and [VALIDATION_PLAN.md](docs/VALIDATION_PLAN.md). Stop after each increment for founder review. Do not enable live registration, live introductions, payments or outreach.
