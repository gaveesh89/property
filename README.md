# Stay & Own

## Local review

Use Node.js 24 and pnpm 10.34.9. From the repository root, run `pnpm install --frozen-lockfile` and `pnpm dev`. Visit http://localhost:3000.

Phase 1 includes the landing page, two informational role pages and the four trust pages. The founder can supply outstanding information after the build using [the pending details list](docs/PENDING_DETAILS.md).

## Checks

Run `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build`. Install Chromium with `pnpm exec playwright install chromium` and run `pnpm test:e2e`. The suite starts the production build on port 3180. PR checks also audit dependencies, scan the Git history for secrets and retain desktop and mobile screenshots.

For a later protected Vercel preview, select `apps/web` as the root directory and enable authenticated Deployment Protection before connecting the repository. Keep production deployment subject to explicit founder approval.
