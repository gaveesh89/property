# Stay & Own operations

## Start a synthetic review

Use Node 24 and the pnpm version pinned in package.json. Run these commands from the repository root.

```sh
pnpm install --frozen-lockfile
pnpm --filter api migrate:local
pnpm lint && pnpm typecheck && pnpm test
NEXT_PUBLIC_TURNSTILE_SITE_KEY=synthetic-widget-for-browser-tests pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
```

For manual review, follow the local setup in the [README](../README.md). Start the Worker and Next.js in separate terminals. Use made-up addresses, local email capture and the synthetic postcode fixture. The browser tests simulate the widget and email-facing APIs. Worker tests exercise the database and a simulated verification provider. A successful CI run does not establish delivery to a live inbox.

## Environment and credentials

The browser calls the Next server. The server signs each request to the Worker. Only the Worker has the D1 binding. Keep preview and production credentials in their respective platform settings. Track owners, rotation dates and environment names privately.

| Location | Values to verify |
| --- | --- |
| Next server | WORKER_ORIGIN and WORKER_HMAC_SECRET must point to the same environment as the Worker. RENTER_PREVIEW enables only synthetic forms. |
| Browser build | NEXT_PUBLIC_TURNSTILE_SITE_KEY is the public widget key. Rebuild after changing it. |
| Worker | Set the corresponding HMAC secret, TURNSTILE_SECRET, exact TURNSTILE_HOSTNAME, WEB_ORIGIN, named EMAIL_FROM, EMAIL binding and ADMIN_EMAILS. PILOT_POSTCODES is a synthetic fixture. |
| Data and access | Verify EU jurisdiction, database ID, authenticated preview access, the authorised reviewer list and INTRODUCTION_MODE=simulation before a hosted review. INTRODUCTIONS_ENABLED is not a live-introduction switch. Confirm a landlord permission preview does not name the renter. |

Rotate the HMAC secret on both servers in a coordinated change with collection closed. Test one synthetic verification before reopening. Remove departing founders from ADMIN_EMAILS. The Worker checks the current allow-list on each dashboard request.

## Release and migration

Review the stacked PRs in phase order. Record the approved commit and passing checks for each. Compare each new base after merge to avoid bringing the same changes into main twice. The founder chose manual PR review on the existing GitHub plan.

For an authorised hosted release, record the web and Worker versions, database ID, current migration list and recovery bookmark. Apply the migration first to a separate preview database. Rehearse the journeys and recovery there. Review the SQL and capture the results. With explicit production approval, the operator checks the target again and runs the following from apps/api.

```sh
pnpm exec wrangler d1 migrations list DB --remote --env production
pnpm exec wrangler d1 migrations apply DB --remote --env production
pnpm exec wrangler d1 migrations list DB --remote --env production
```

Check the resulting migration list and verify the web and Worker versions are compatible before releasing traffic. Keep writes closed on any discrepancy. Replace the environment with preview for the separately authorised preview rehearsal.

## Backup, rollback and recovery

1. Record the D1 Time Travel bookmark before changing the schema. Check the recovery window for the actual account and record the UTC time, environment, database ID and operator. Store recovery information with restricted access.
2. Rehearse recovery against disposable synthetic data first. Record a bookmark, change a synthetic record, restore the bookmark and verify the expected pre-change value, migration list and row counts. Capture only counts and pass/fail evidence.
3. For an application regression, close collection, pause outbound sends and roll back web and Worker versions to a known compatible pair. An application rollback leaves D1 at its current schema version. Prefer a reviewed forward migration when it preserves subsequent writes.
4. For a database recovery, obtain explicit approval for the target bookmark and affected time window. Stop all writers, including scheduled jobs, before the operator uses D1 Time Travel to restore that database. Reconcile legitimate later writes and reapply withdrawals, deletions and permission revocations before restoring access. Invalidate restored sessions, outstanding links and invitations. Verify foreign keys, migration history, aggregate counts and both role boundaries.
5. Record the recovered versions and time, verify synthetic journeys, then reopen only with the release owner’s approval. Keep exports and backups under the approved retention schedule. [D1 recovery guide](https://developers.cloudflare.com/d1/reference/time-travel/)

## Withdrawal and deletion

A verified person opens /manage using a fresh role link and confirms the withdrawal or deletion. Both actions cover that email across roles. For an assisted request, the privacy owner verifies identity through the approved channel, then uses the verified management flow. Escalate lost mailbox access to the privacy owner for identity review. Use the synthetic tests to check that old sessions, invitations and queue entries are gone and that only approved anonymous consent totals remain after deletion. Record the case reference, action and completion time outside application logs. Include backup expiry and restoration reconciliation in the response.

Expired staging payloads and sessions are purged by the Worker schedule. The proposed inactivity reminder and subsequent deletion require founder-approved timing, wording and implementation before live collection. Track that gate in [Pending details](PENDING_DETAILS.md).

## Data incident

The operator closes collection and follow-up, restricts dashboard access and alerts the designated incident and privacy owners through the private contact channel. Preserve relevant access times, versions, affected record IDs and audit entries in a restricted case record. Keep full addresses, email links, credentials and request bodies out of logs and issue trackers. Rotate affected credentials, invalidate exposed sessions or invitations and establish the affected people and period. The privacy owner assesses notification duties and coordinates communications. Restore access after a synthetic regression check and documented approval. Record the cause, recovery evidence and corrective action.
