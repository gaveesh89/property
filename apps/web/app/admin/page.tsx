'use client';
import { LocalInbox, useLocalInbox } from '../local-inbox';
import { useEffect, useRef, useState, useLayoutEffect } from 'react';
import {
  checkNames,
  finding,
  checks,
  tabs,
  stall,
  type Tab,
  type Command,
  type Row,
  type Dashboard,
} from '@stay-own/shared/founder';
import { purchaseConditions, purchaseSupport } from '@stay-own/shared/renter';
import { Challenge } from '../renter/challenge';

const tabNames: Record<Tab, string> = {
  clarify: 'Address clarification',
  opportunities: 'Opportunities',
  people: 'People',
  help_only: 'Help-only enquiries',
  properties: 'Properties',
  transactions: 'Potential transactions',
  possible: 'Possible matches',
  approaches: 'Landlord-approach requests',
  help: 'Landlord terms assistance',
  renter_tasks: 'Renter help and reminders',
  new_build: 'New-build demand',
};
const headlines = {
  homes: 'Distinct homes with active purchase interest',
  renters: 'Verified renters',
  help_only: 'Help-only enquiries',
  properties: 'Landlord properties',
  usable: 'Properties with usable terms',
  permitted: 'Cases with both permissions current',
  introductions: 'Introductions simulated',
};
const modeCopy: Record<Dashboard['introductionMode'], string> = {
  disabled:
    'Introduction mode: Disabled. No introduction can be recorded.',
  simulation:
    'Introduction mode: Simulation. Simulated introductions still need current review and both permissions. Live introductions are unavailable.',
  live: 'Introduction mode: Live. This mode is unavailable in the current pilot.',
};
async function post(path: string, payload: unknown) {
  return fetch('/api/' + path, {
    method: 'POST',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}
function display(value: unknown): string {
  if (value == null || value === '') return '—';
  if (typeof value === 'object')
    return Object.entries(value)
      .map(([k, v]) => k.replaceAll('_', ' ') + ': ' + display(v))
      .join(' · ');
  const s = String(value);
  if (s.startsWith('{') || s.startsWith('[')) {
    try {
      const parsed = JSON.parse(s);
      return Array.isArray(parsed) ? parsed.join(', ') : display(parsed);
    } catch {}
  }
  return s.replaceAll('_', ' ');
}

function RecordActions({
  row,
  tab,
  run,
  introductionMode,
}: {
  row: Row;
  tab: Tab;
  run: (c: Command) => Promise<boolean>;
  introductionMode: Dashboard['introductionMode'];
}) {
  const [action, select] = useState(''),
    [checked, check] = useState(false),
    [reason, setReason] = useState(''),
    [busy, setBusy] = useState(false);
  const [disposition, setDisposition] = useState<
    'open' | 'deferred' | 'declined'
  >(
    row.disposition === 'declined' || row.disposition === 'deferred'
      ? row.disposition
      : 'open'
  );
  const [blocker, setBlocker] = useState(String(row.blocker ?? ''));
  const [findings, setFindings] = useState(() =>
    checks.parse(
      row.checks
        ? JSON.parse(String(row.checks))
        : Object.fromEntries(checkNames.map((name) => [name, 'unknown']))
    )
  );
  const labels = {
    authority: 'Ownership or authority',
    buyer: 'Intended buyer',
    route: 'Purchase route',
    price: 'Price or valuation method',
    action: 'Action due',
    timing: 'Overlapping time windows',
    finance: 'Financing evidence',
  };
  const id = String(row.id);
  const tasks =
    tab === 'approaches' || tab === 'help' || tab === 'renter_tasks';
  const [programme, setProgramme] = useState('');
  const needsStart =
    row.route === 'later_purchase' &&
    row.terms &&
    JSON.parse(String(row.terms)).prior === 'no';
  if (
    tab === 'clarify' &&
    (row.flat_unit || (row.type && row.type !== 'house'))
  )
    return (
      <p>
        Clarify privately and have the participant correct the address. This
        home is excluded.
      </p>
    );
  if (
    !tasks &&
    !['transactions', 'possible', 'opportunities', 'clarify'].includes(tab)
  )
    return null;
  const actions: Record<string, string> =
    tab === 'clarify'
      ? { clarify: 'Confirm a single whole dwelling' }
      : tasks
        ? { complete: 'Mark follow-up complete' }
        : row.introduction_id
          ? {
              conversation_held: 'Record conversation held',
              completed: 'Record completed outcome',
              stalled: 'Record stalled outcome',
              terms_agreed: 'Record terms agreed',
              deferred: 'Record deferred case',
              declined: 'Record declined case',
            }
          : {
              confirm: 'Confirm dwelling and record review',
              dismiss: 'Dismiss this address flag',
              ...(row.compatible && row.exact_home && !row.delivered
                ? { deliver: 'Approve disclosure and simulate notice' }
                : {}),
              ...(row.response === 'question' && !row.answered && !row.revoked
                ? { answered: 'Record simulated reply to renter' }
                : {}),
              ...(row.delivered && !row.revoked
                ? { retract: 'Withdraw simulated notice' }
                : {}),
              ...(introductionMode === 'simulation' &&
              row.response === 'discuss' &&
              !row.revoked &&
              row.compatible &&
              row.renter_permission &&
              row.landlord_permission
                ? { introduce: 'Record simulated introduction' }
                : {}),
            };
  if (!tasks && tab !== 'clarify')
    for (const v of finding.options)
      actions['finance_' + v] = 'Record finance as ' + v;
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!checked || !action) return;
    let cmd: Command;
    if (action === 'clarify') cmd = { kind: 'clarify', id, whole: true };
    else if (action === 'deliver')
      cmd = {
        kind: 'deliver',
        id,
        review: String(row.review_id),
        disclosure: true,
        ...(needsStart && programme ? { programme } : {}),
      };
    else if (action === 'answered' || action === 'retract')
      cmd = { kind: action, id, review: String(row.review_id) };
    else if (action === 'complete')
      cmd = {
        kind: 'complete_task',
        id,
        ...(tab === 'approaches' ? { recipient: true, scope: true } : {}),
      };
    else if (action === 'confirm' || action === 'dismiss')
      cmd = {
        kind: 'review',
        id,
        version: Number(row.version),
        previous: row.review_id ? String(row.review_id) : null,
        checks: findings,
        disposition,
        ...(blocker ? { blocker: stall.parse(blocker) } : {}),
        status: action === 'confirm' ? 'confirmed' : 'dismissed',
      };
    else if (action.startsWith('finance_'))
      cmd = { kind: 'finance', id, finding: finding.parse(action.slice(8)) };
    else if (action === 'introduce')
      cmd = { kind: 'introduce', id, review: String(row.review_id) };
    else if (
      action === 'terms_agreed' ||
      action === 'deferred' ||
      action === 'declined' ||
      action === 'completed' ||
      action === 'conversation_held' ||
      action === 'stalled'
    )
      cmd = {
        kind: 'outcome',
        id,
        outcome: action,
        ...(action === 'stalled' ? { reason: stall.parse(reason) } : {}),
      };
    else return;
    setBusy(true);
    try {
      if (await run(cmd)) {
        select('');
        check(false);
      }
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="admin-actions" onSubmit={submit}>
      <label className="entry">
        Review action
        <select
          value={action}
          onChange={(e) => {
            select(e.target.value);
            check(false);
          }}
        >
          <option value="">Choose an action</option>
          {Object.entries(actions).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </label>
      {action && (
        <>
          {action === 'deliver' && !!needsStart && (
            <label className="entry">
              Actual programme start (required)
              <input
                type="date"
                required
                max={new Date().toISOString().slice(0, 10)}
                value={programme}
                onChange={(e) => {
                  setProgramme(e.target.value);
                  check(false);
                }}
              />
            </label>
          )}
          {action === 'confirm' && (
            <>
              <label className="entry">
                Case status
                <select
                  value={disposition}
                  onChange={(e) => {
                    const v = e.target.value;
                    setDisposition(
                      v === 'open' || v === 'deferred' ? v : 'declined'
                    );
                    check(false);
                  }}
                >
                  {['open', 'deferred', 'declined'].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <label className="entry">
                Optional blocker
                <select
                  value={blocker}
                  onChange={(e) => setBlocker(e.target.value)}
                >
                  <option value="">None recorded</option>
                  {stall.options.map((v) => (
                    <option key={v} value={v}>
                      {display(v)}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          {action === 'confirm' &&
            checkNames.map((name) => (
              <label key={name} className="entry">
                {labels[name]}
                <select
                  value={findings[name]}
                  onChange={(e) => {
                    setFindings({
                      ...findings,
                      [name]: finding.parse(e.target.value),
                    });
                    check(false);
                  }}
                >
                  {finding.options.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          {action === 'stalled' && (
            <label className="entry">
              Reason
              <select
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              >
                <option value="">Choose a reason</option>
                {stall.options.map((v) => (
                  <option value={v} key={v}>
                    {display(v)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="answer">
            <input
              type="checkbox"
              required
              checked={checked}
              onChange={(e) => check(e.target.checked)}
            />
            {action === 'deliver'
              ? 'I verified the exact dwelling, current owner authority, compatible intentions and permission to disclose these terms to this renter.'
              : action === 'clarify'
                ? 'I confirmed privately that this address is a single dwelling without a separate unit.'
                : action === 'answered'
                  ? 'I recorded the simulated reply for this renter only.'
                  : tab === 'approaches'
                    ? 'I confirmed the intended recipient, permitted message and current renter permission. This is a simulation only.'
                    : action.endsWith('_yes')
                      ? 'I have explicit permission from this person for this specific introduction.'
                      : action === 'confirm'
                        ? 'I verified that both addresses refer to the same dwelling and recorded my findings.'
                        : 'I confirm this record is accurate.'}
          </label>
          <button disabled={busy || !checked}>Save action</button>
        </>
      )}
    </form>
  );
}
function Measures({ data }: { data: Dashboard }) {
  const c = data.counts;
  const count = (key: string) =>
    Number(
      data.breakdown.find(
        (r) => r.category === 'Comparison sessions' && r.label === key
      )?.total ?? 0
    );
  return (
    <section className="pilot-measures">
      <h2>From interest to conversation</h2>
      <p>
        {c.checking ?? 0} of {c.current_renters ?? 0} verified current-home
        renters have active checks. {c.unclear ?? 0} still need dwelling
        clarification.
      </p>
      <p>
        {c.help_only ?? 0} help-only{' '}
        {c.help_only === 1 ? 'enquiry is' : 'enquiries are'} saved separately
        from purchase demand. Open Help-only enquiries to review those records.
      </p>
      <p>
        {c.independent ?? 0} of {c.homes ?? 0} monitored homes have a compatible
        independently registered owner.
      </p>
      <p>
        {c.approaches ?? 0} pending approaches · {c.compatible ?? 0} compatible
        cases · {c.questions ?? 0} proposal questions
      </p>
      <p>
        {c.conversations ?? 0} of {c.introductions ?? 0} introduced cases
        reached a conversation. {c.simulated_introductions ?? 0} simulated ·{' '}
        {c.live_introductions ?? 0} live.
      </p>
      <h3>Private comparisons</h3>
      <p>
        {count('verified')} verified registrations from {count('completed')}{' '}
        personalised comparison sessions · {c.pending ?? 0} pending verification
      </p>
      <p>
        {count('unattributed')} verified registrations from the comparison page
        without a matching completed session.
      </p>
      <p>
        {count('starts')} sessions started. Scenario selections include full
        price ({count('full')}), 5% lower ({count('lower5')}) and 10% lower (
        {count('lower10')}).
      </p>
      <h3>Monitoring history</h3>
      <p>
        {c.pauses ?? 0} pauses · {c.withdrawals ?? 0} stops or withdrawals ·{' '}
        {c.reactivations ?? 0} reactivations
      </p>
      <p>
        Monthly cohorts count each dwelling once at each anniversary reached.
        Private answers below may overlap and use respondents to each question
        as the denominator.
      </p>
    </section>
  );
}
export default function Page() {
  const inbox = useLocalInbox();
  const [data, setData] = useState<Dashboard | null>(),
    [tab, setTab] = useState<Tab>('people'),
    [page, setPage] = useState(0),
    [version, refresh] = useState(0);
  const [email, setEmail] = useState(''),
    [challenge, setChallenge] = useState(''),
    [attempt, retry] = useState(0),
    [notice, tell] = useState(''),
    [busy, setBusy] = useState(false);
  const proof = useRef(''),
    [confirming, setConfirming] = useState(false);
  useLayoutEffect(() => {
    if (location.hash) {
      proof.current = location.hash.slice(1);
      history.replaceState(null, '', '/admin');
    }
  }, []);
  useEffect(() => {
    let current = true;
    async function read() {
      const res = await post('founder', { kind: 'view', tab, page });
      if (!current) return;
      if (res.status === 401 || res.status === 404) {
        setConfirming(!!proof.current);
        setData(null);
        return;
      }
      if (!res.ok) throw Error();
      const next = await res.json();
      if (current) setData(next);
    }
    read().catch(() => {
      if (current) {
        setData(null);
        tell('The dashboard could not load. Please retry.');
        setConfirming(!!proof.current);
      }
    });
    return () => {
      current = false;
    };
  }, [tab, page, version]);
  async function authenticate(e: React.FormEvent) {
    e.preventDefault();
    if (!challenge || busy) return;
    setBusy(true);
    try {
      const r = await post(
        confirming ? 'founder_confirm' : 'founder_login',
        confirming ? { proof: proof.current, challenge } : { email, challenge }
      );
      if (!r.ok) throw Error();
      if (!confirming && await inbox.receive(r)) return;
      if (confirming) {
        proof.current = '';
        setConfirming(false);
        tell('');
        setData(undefined);
        refresh((n) => n + 1);
      } else
        tell(
          'If this address has founder access, a sign-in link is on its way.'
        );
    } catch {
      tell(
        'Sign-in could not be completed. Request a fresh link and try again.'
      );
      proof.current = '';
      setConfirming(false);
    } finally {
      setBusy(false);
      retry((n) => n + 1);
      setChallenge('');
    }
  }
  async function run(cmd: Command) {
    try {
      const r = await post('founder', cmd);
      if (r.status === 401) {
        setData(null);
        tell('Your session has ended. Sign in again.');
        return false;
      }
      if (r.status === 409) {
        tell(
          cmd.kind === 'deliver'
            ? 'Notice blocked. Check current authority, terms, minimum occupancy, start date and prior delivery.'
            : 'This action is no longer available. Review the latest record.'
        );
        refresh((n) => n + 1);
        return false;
      }
      if (!r.ok) throw Error();
      if (cmd.kind === 'export') {
        const url = URL.createObjectURL(await r.blob());
        const a = document.createElement('a');
        a.href = url;
        a.download = cmd.tab + '.csv';
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        tell('CSV exported.');
      } else if (cmd.kind === 'logout') {
        setData(null);
        tell('Signed out.');
      } else {
        tell('Review saved.');
        refresh((n) => n + 1);
      }
      return true;
    } catch {
      tell(
        'The request could not be completed. Check permissions and try again.'
      );
      return false;
    }
  }
  function move(to: Tab, n: number) {
    if (tab === to && page === n) return;
    setData(undefined);
    setTab(to);
    setPage(n);
    tell('');
  }
  if (inbox.letter) return (
    <LocalInbox letter={inbox.letter} founder={(token) => {
      proof.current = token;
      setConfirming(true);
      tell('');
      inbox.clear();
    }} />
  );
  return (
    <article className="article founder">
      <h1>Founder dashboard</h1>
      {data === undefined ? (
        <p role="status">Loading…</p>
      ) : data === null ? (
        <form onSubmit={authenticate}>
          {confirming ? (
            <p>Confirm to start your founder session.</p>
          ) : (
            <label className="entry">
              Founder email
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
          )}
          <Challenge
            key={attempt}
            action={confirming ? 'founder_confirm' : 'founder_login'}
            onChange={setChallenge}
          />
          <button disabled={busy || !challenge}>
            {confirming ? 'Sign in' : 'Request sign-in link'}
          </button>
        </form>
      ) : (
        <>
          <div className="headline-grid">
            {Object.entries(headlines).map(([key, label]) => (
              <div key={key}>
                <span>{label}</span>
                <strong>{data.counts[key]}</strong>
              </div>
            ))}
          </div>
          <Measures data={data} />
          <details>
            <summary>Counts by route, area and outcome</summary>
            <p>
              {data.counts.renter_decisions} of {data.counts.estimates} verified
              renters who viewed their estimate chose a next action.
            </p>
            <p>
              {data.counts.landlord_decisions} of {data.counts.comparisons}{' '}
              properties with a comparison recorded a decision.
            </p>
            <p>
              First usable proposal saved after a comparison:{' '}
              {data.counts.compare_saves} of {data.counts.comparisons}{' '}
              properties. Direct terms: {data.counts.direct_saves} of{' '}
              {data.counts.direct_entries}. Properties entering both paths:{' '}
              {data.counts.overlap}.
            </p>
            <p>
              {data.counts.usable} of {data.counts.properties} active landlord
              properties have current usable terms.
            </p>
            <p>
              {data.counts.reviewed} of {data.counts.cases} cases reviewed ·{' '}
              {data.counts.compatible} compatible.
            </p>
            <p>
              Conversations held on {data.counts.conversations} of{' '}
              {data.counts.introductions} introductions.{' '}
              {data.counts.simulated_introductions ?? 0} simulated ·{' '}
              {data.counts.live_introductions ?? 0} live.
            </p>
            {data.breakdown.map((r) => (
              <p key={String(r.category) + ':' + r.label}>
                {r.category === 'conditions'
                  ? 'Purchase considerations'
                  : r.category === 'support'
                    ? 'Support requested'
                    : r.category}{' '}
                ·{' '}
                {r.category === 'conditions'
                  ? purchaseConditions[
                      r.label as keyof typeof purchaseConditions
                    ]
                  : r.category === 'support'
                    ? purchaseSupport[r.label as keyof typeof purchaseSupport]
                    : display(r.label)}{' '}
                · {r.total}
                {r.denominator != null ? ' of ' + r.denominator : ''}
              </p>
            ))}
          </details>
          <p>{modeCopy[data.introductionMode] ?? modeCopy.simulation}</p>
          <p>
            {data.counts.simulated_introductions ?? 0} simulated introduction
            {(data.counts.simulated_introductions ?? 0) === 1 ? '' : 's'} ·{' '}
            {data.counts.live_introductions ?? 0} live introduction
            {(data.counts.live_introductions ?? 0) === 1 ? '' : 's'}. Live
            records stay at zero while Live is unavailable.
          </p>
          <p>
            Simulated pilot. Resolve the dwelling, review the terms and approve
            disclosure in Opportunities. After the renter confirms interest and
            grants permission, share the review ID privately with the owner for
            a separate decision. A new review requires fresh permissions.
          </p>
          <nav className="founder-nav" aria-label="Dashboard sections">
            {tabs.options.map((t) => (
              <button
                key={t}
                aria-current={t === tab ? 'page' : undefined}
                onClick={() => move(t, 0)}
              >
                {tabNames[t]}
              </button>
            ))}
          </nav>
          <h2>{tabNames[tab]}</h2>
          <p>
            {data.total} {data.total === 1 ? 'record' : 'records'}
          </p>
          {data.rows.map((row) => (
            <section
              className="founder-record"
              key={
                String(row.id) +
                String(row.review_id) +
                String(row.version) +
                String(row.delivered) +
                String(row.response) +
                String(row.revoked)
              }
            >
              <dl>
                {Object.entries(row)
                  .filter(
                    ([k]) =>
                      !['id', 'property_id', 'introduction_id'].includes(k)
                  )
                  .map(([k, v]) => (
                    <div key={k}>
                      <dt>{display(k)}</dt>
                      <dd>
                        {typeof v === 'number' &&
                        [
                          'requested',
                          'delivered',
                          'reviewed_at',
                          'opened',
                          'answered',
                          'revoked',
                        ].includes(k)
                          ? new Date(v * 1000).toLocaleString('en-GB')
                          : display(v)}
                      </dd>
                    </div>
                  ))}
              </dl>
              {row.introduction_kind ? (
                <p>
                  This introduction is recorded as{' '}
                  {display(row.introduction_kind)}.
                </p>
              ) : null}
              <RecordActions
                row={row}
                tab={tab}
                run={run}
                introductionMode={data.introductionMode ?? 'simulation'}
              />
            </section>
          ))}
          <div className="journey-actions">
            {page > 0 && (
              <button onClick={() => move(tab, page - 1)}>Previous page</button>
            )}
            {(page + 1) * 30 < data.total && (
              <button onClick={() => move(tab, page + 1)}>Next page</button>
            )}
            <button onClick={() => run({ kind: 'export', tab })}>
              Export CSV
            </button>
            <button onClick={() => run({ kind: 'logout' })}>Sign out</button>
          </div>
        </>
      )}
      {notice && <p role="status">{notice}</p>}
    </article>
  );
}
