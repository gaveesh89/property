'use client';
import Link from 'next/link';
import { useState } from 'react';
import {
  route,
  postcode,
  budgetBands,
  timings,
  purchaseTimings,
  purchaseConditions,
  purchaseSupport,
  type Renter,
  type Route,
} from '@stay-own/shared/renter';
import { change as schema, type Change } from '@stay-own/shared/manage';
import type { ManagedProfile } from './account';
import { Purchase } from './purchase';

const names = {
  buy_current: 'Buy my current home',
  rent_to_buy: 'Rent first, buy later',
  new_build: 'Buy a new build',
};
const locations = {
  current: 'My current home',
  another: 'Another home',
  either: 'Either home',
};
const moves = { yes: 'Yes', no: 'No', maybe: 'Maybe' };
type Controls = { busy: boolean; change: (data: Change) => Promise<void> };
function Search({
  kind,
  id,
  renter,
  busy,
  change,
}: {
  kind: 'rent_to_buy' | 'new_build';
  id?: string;
  renter?: Renter;
} & Controls) {
  const rent = kind === 'rent_to_buy';
  const saved = renter?.[kind];
  const [place, setPlace] = useState<keyof typeof locations | ''>(
    renter?.rent_to_buy?.location ?? ''
  );
  const [error, tell] = useState('');
  const loses =
    rent &&
    renter?.rent_to_buy &&
    renter.rent_to_buy.location !== 'another' &&
    place === 'another';
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const timing = data.get('timing'),
          areas = data.get('areas');
        const search = rent
          ? {
              rent_to_buy: {
                location: place,
                timing,
                ...(place !== 'current'
                  ? { areas, move: data.get('move') }
                  : {}),
              },
            }
          : {
              new_build: {
                areas,
                timing,
                budget: data.get('budget') || undefined,
              },
            };
        const parsed = schema.safeParse({ kind: 'save_search', id, search });
        if (!parsed.success)
          return tell('Check your area and timing before saving.');
        tell('');
        void change(parsed.data);
      }}
    >
      {rent && (
        <label className="entry">
          Where would you rent?
          <select
            required
            value={place}
            onChange={(e) => setPlace(e.target.value as typeof place)}
          >
            <option value="">Choose a location</option>
            {Object.entries(locations).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
      )}
      {(!rent || (place && place !== 'current')) && (
        <label className="entry">
          Preferred areas
          <input
            required
            maxLength={100}
            name="areas"
            defaultValue={saved?.areas}
          />
        </label>
      )}
      {rent && place && place !== 'current' && (
        <label className="entry">
          Would you move?
          <select
            required
            name="move"
            defaultValue={renter?.rent_to_buy?.move ?? ''}
          >
            <option value="">Choose</option>
            {Object.entries(moves).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="entry">
        Purchase window
        <select required name="timing" defaultValue={saved?.timing ?? ''}>
          <option value="">Choose a time</option>
          {Object.entries(timings).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {!rent && (
        <label className="entry">
          Purchase budget (optional)
          <select name="budget" defaultValue={renter?.new_build?.budget ?? ''}>
            <option value="">Skip</option>
            {budgetBands.map((b) => (
              <option key={b}>{b}</option>
            ))}
          </select>
        </label>
      )}
      {loses && (
        <label className="answer">
          <input required type="checkbox" />I understand that switching to
          another home stops any checks and pending introductions for this home,
          including shared checks. My other interests stay saved.
        </label>
      )}
      {error && <p role="alert">{error}</p>}
      <button disabled={busy}>Save my preferences</button>
    </form>
  );
}
function Services({
  profile,
  change,
  busy,
}: { profile: ManagedProfile } & Controls) {
  const [copy, setCopy] = useState('');
  const [request, setRequest] = useState(false);
  return (
    <section id="renter-help" className="panel">
      <h2>Help with my decision</h2>
      <p>
        Requests go to the pilot team. No message goes to your landlord.{' '}
        {profile.responseTarget && 'Reply target · ' + profile.responseTarget}
      </p>
      {(['help', 'reminder'] as const).map((task) => {
        const help = task === 'help';
        const open =
          profile.tasks?.includes(
            help ? 'renter_decision_help' : 'renter_reminder'
          ) ?? false;
        return (
          <div key={task} className="service-row">
            <div>
              <strong>
                {help ? 'Personal reply' : 'Reminder to revisit my estimate'}
              </strong>
              <br />
              {open
                ? 'Pending · Cancel to stop follow-up.'
                : 'No pending request'}
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                change({ kind: 'decision_task', task, requested: !open })
              }
            >
              {open
                ? help
                  ? 'Cancel my help request'
                  : 'Cancel my reminder'
                : help
                  ? 'Request help for myself'
                  : 'Request a reminder'}
            </button>
          </div>
        );
      })}
      <h3>Landlord contact</h3>
      {profile.approach ? (
        <>
          <p>
            Permission granted ·{' '}
            {profile.tasks?.includes('approach_landlord')
              ? 'Awaiting team review.'
              : 'No pending task.'}{' '}
            Withdrawing stops any further approach.
          </p>
          <button
            disabled={busy}
            onClick={() => change({ kind: 'approach', granted: false })}
          >
            Withdraw this permission
          </button>
        </>
      ) : (
        <>
          <p>
            You haven’t given permission for a landlord approach. A check never
            grants that permission.
          </p>
          <button
            type="button"
            onClick={() => setRequest(!request)}
            aria-expanded={request}
          >
            Ask Stay &amp; Own to help approach my landlord
          </button>
          {request && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void change({ kind: 'approach', granted: true });
              }}
            >
              <p>
                This records a request for review only. The team must confirm
                the recipient and message with you first. No outreach takes
                place in this pilot.
              </p>
              <label className="answer">
                <input type="checkbox" required />I ask Stay &amp; Own to help
                approach my landlord.
              </label>
              <button disabled={busy}>Save my request</button>
            </form>
          )}
        </>
      )}
      <p>
        Prefer to share a neutral sign-up link yourself? It contains no
        information about you.
      </p>
      <button
        type="button"
        onClick={async () => {
          const url = location.origin + '/landlord';
          try {
            await navigator.clipboard.writeText(url);
            setCopy('Link copied.');
          } catch {
            setCopy(url);
          }
        }}
      >
        Copy landlord link
      </button>
      {copy && <p role="status">{copy}</p>}
    </section>
  );
}
function HomeEdit({
  id,
  postal,
  busy,
  change,
}: { id: string; postal: string } & Controls) {
  const [error, tell] = useState('');
  return (
    <details>
      <summary>Change my home or correct the address</summary>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const value = postcode.safeParse(
            new FormData(e.currentTarget).get('postcode')
          );
          if (!value.success) return tell('Enter a UK postcode.');
          void change({ kind: 'change_home', id, postcode: value.data });
        }}
      >
        <label className="entry">
          Current postcode
          <input
            required
            name="postcode"
            maxLength={10}
            defaultValue={postal}
          />
        </label>
        <label className="answer">
          <input required type="checkbox" />
          Remove my previous address and move-in date. Stop all checks for this
          home, pending introductions, requests for help, reminders and landlord
          approach permission. I can confirm my exact address again when I
          activate checks.
        </label>
        {error && <p role="alert">{error}</p>}
        <button disabled={busy}>Save postcode and reset home services</button>
      </form>
    </details>
  );
}
function Interest({
  kind,
  profile,
  renter,
  ...controls
}: { kind: Route; profile: ManagedProfile; renter: Renter } & Controls) {
  const { busy, change } = controls;
  const [confirm, setConfirm] = useState(false);
  const id = profile.interestIds?.[kind];
  const current = kind === 'buy_current';
  const rent = kind === 'rent_to_buy' ? renter.rent_to_buy : undefined;
  const build = kind === 'new_build' ? renter.new_build : undefined;
  const home = current || !!(rent && rent.location !== 'another');
  const shared = !!(
    renter.buy_current &&
    renter.rent_to_buy &&
    renter.rent_to_buy.location !== 'another'
  );
  const facts = [
    ...(profile.conditions ?? []).map(
      (k) => purchaseConditions[k as keyof typeof purchaseConditions]
    ),
    ...(profile.support ?? []).map(
      (k) => purchaseSupport[k as keyof typeof purchaseSupport]
    ),
  ];
  return (
    <section className="panel interest-card">
      <p className="status">Private interest</p>
      <h3>{names[kind]}</h3>
      {current && renter.buy_current && (
        <>
          <strong>
            {renter.address
              ? [
                  renter.address.unit,
                  renter.address.building,
                  renter.address.street,
                  renter.address.postcode,
                ]
                  .filter(Boolean)
                  .join(', ')
              : renter.buy_current.postcode}
          </strong>
          <p>{purchaseTimings[renter.buy_current.timing]}</p>
          {profile.checks?.moved_in && (
            <p>
              Move-in date ·{' '}
              {profile.checks.moved_in === 'unsure'
                ? 'Unsure'
                : profile.checks.moved_in === 'declined'
                  ? 'Prefer not to say'
                  : new Date(
                      profile.checks.moved_in + '-01T00:00:00Z'
                    ).toLocaleDateString('en-GB', {
                      month: 'long',
                      year: 'numeric',
                      timeZone: 'UTC',
                    })}
            </p>
          )}
          {!renter.address && (
            <p>
              Only your postcode is saved. We need the exact home and your
              permission before we can check for proposals.
            </p>
          )}
          {facts.length > 0 && (
            <>
              <strong>What matters to me</strong>
              <ul>
                {facts.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
            </>
          )}
          <a href="#interest">Edit timing and private answers</a>
          {id && (
            <HomeEdit
              {...controls}
              id={id}
              postal={renter.buy_current.postcode}
            />
          )}
        </>
      )}
      {rent && (
        <p>
          {locations[rent.location]} · {timings[rent.timing]}
          {rent.areas && (
            <>
              <br />
              {rent.areas} · Willing to move? {rent.move && moves[rent.move]}
            </>
          )}
        </p>
      )}
      {build && (
        <p>
          {build.areas} · {timings[build.timing]}
          <br />
          {build.budget ?? 'No budget specified'}
        </p>
      )}
      {!current && (
        <>
          <p>
            {build
              ? 'No new builds are available in the pilot.'
              : 'No listing or owner contact was created.'}
          </p>
          <details>
            <summary>Edit this interest</summary>
            <Search {...controls} id={id} kind={kind} renter={renter} />
          </details>
        </>
      )}
      {home && (
        <p>
          <a href="#checks">
            {shared ? 'Manage shared checks' : 'Manage checks for this home'}
          </a>
        </p>
      )}
      {id &&
        (!confirm ? (
          <button type="button" onClick={() => setConfirm(true)}>
            Withdraw this interest
          </button>
        ) : (
          <div className="warning">
            <strong>Withdraw “{names[kind]}”?</strong>
            {home && (
              <p>
                This stops{' '}
                {shared
                  ? 'shared checks for both interests'
                  : 'checks for this home'}
                , alerts and pending introductions. Restart checks separately if
                you still want them.
              </p>
            )}
            {current && (
              <p>
                This also removes your private purchase answers, cancels help
                requests and reminders, and withdraws permission to approach
                your landlord.
              </p>
            )}
            <p>Other interests and your account stay saved.</p>
            <button
              disabled={busy}
              onClick={() =>
                change({ kind: 'withdraw_interest', route: kind, id })
              }
            >
              Confirm this withdrawal
            </button>{' '}
            <button type="button" onClick={() => setConfirm(false)}>
              Keep this interest
            </button>
          </div>
        ))}
    </section>
  );
}
export function Dashboard({
  profile,
  ...controls
}: { profile: ManagedProfile } & Controls) {
  const r = profile.renter;
  const eligible =
    r?.buy_current ||
    ['current', 'either'].includes(r?.rent_to_buy?.location ?? '');
  const state = profile.checks?.state;
  const open = route.options.filter((k) => r?.[k]);
  const missing = route.options.filter((k) => !r?.[k]);
  const priority =
    state === 'paused'
      ? 'Restart paused checks'
      : profile.checks?.due
        ? 'Confirm my home'
        : state === 'active'
          ? 'Review my checks'
          : 'Keep me informed about this home';
  return (
    <div className="dashboard">
      <div className="overview">
        <div>
          <strong>
            {open.length} saved {open.length === 1 ? 'interest' : 'interests'}
          </strong>
          <p>
            {eligible
              ? state === 'active'
                ? 'Checks active · ' +
                  (profile.checks?.due
                    ? 'Confirmation available'
                    : 'Only authorised proposals will trigger an alert.')
                : state === 'paused'
                  ? 'Checks paused. Confirm you still rent this home to restart.'
                  : 'Checks are off. Your interest stays private.'
              : open.length
                ? 'Your preferences are saved privately.'
                : 'You have no saved interests. Choose one below to get started.'}
          </p>
        </div>
        <a href={eligible ? '#checks' : open.length ? '#saved' : '#add'}>
          {eligible
            ? priority
            : open.length
              ? 'Review my preferences'
              : 'Add an interest'}{' '}
          →
        </a>
      </div>
      {r && (
        <>
          <nav aria-label="Dashboard shortcuts" className="shortcuts">
            {eligible && <a href="#checks">Home checks</a>}
            {r.buy_current && <a href="#renter-help">Help and requests</a>}
            <a href="#add">Next steps</a>
            <a href="#account">Account</a>
          </nav>
          <h2 id="saved">What have I told Stay &amp; Own?</h2>
          <div className="interests">
            {open.map((k) => (
              <Interest
                key={profile.interestIds?.[k] ?? k}
                kind={k}
                profile={profile}
                renter={r}
                {...controls}
              />
            ))}
          </div>
          {eligible ? (
            <Purchase
              key={profile.checks?.revision ?? 0}
              profile={profile}
              renter={r}
              {...controls}
            />
          ) : (
            <>
              <h2>What is Stay &amp; Own doing for me?</h2>
              <p>
                No home checks are running. We haven’t contacted any owners.
              </p>
            </>
          )}
          {r.privateCheck && !profile.checks && (
            <button
              disabled={controls.busy}
              onClick={() => controls.change({ kind: 'cancel_check' })}
            >
              Cancel my private address check
            </button>
          )}
          {eligible && (
            <div className="panel">
              <h3>Proposals and permissions</h3>
              {profile.approved?.length ? (
                profile.approved.map((item) => (
                  <div key={item.review_id}>
                    <p>
                      Simulated proposal · version {item.version} · You gave
                      permission to discuss this proposal.
                    </p>
                    <button
                      disabled={controls.busy}
                      onClick={() =>
                        controls.change({
                          kind: 'preview_permission',
                          review: item.review_id,
                        })
                      }
                    >
                      Review permission below
                    </button>{' '}
                    <button
                      disabled={controls.busy}
                      onClick={() =>
                        controls.change({
                          kind: 'decide_permission',
                          review: item.review_id,
                          granted: false,
                        })
                      }
                    >
                      Revoke permission
                    </button>
                  </div>
                ))
              ) : (
                <p>
                  No pending proposal permissions. If you receive a private
                  review code, <a href="#review">review the request</a>.
                </p>
              )}
            </div>
          )}
          {r.buy_current && (
            <Services
              key={String(profile.approach)}
              profile={profile}
              {...controls}
            />
          )}
        </>
      )}
      <h2>What can I do next?</h2>
      <div className="panel" id="add">
        <Link href="/renter/estimate#managed">
          Compare renting with buying at full price, 5% less or 10% less →
        </Link>
        <p>
          Start a fresh, private comparison. Your financial figures aren’t
          saved.
        </p>
        {r?.buy_current && (
          <p>
            <a href="#renter-help">
              Ask for help or copy a neutral landlord link
            </a>
          </p>
        )}
        {missing.length > 0 && <h3>Add an interest</h3>}
        {missing.map((k) =>
          k === 'buy_current' ? (
            <Link key={k} href="/renter?route=buy_current">
              Buy my current home
            </Link>
          ) : (
            <details key={k}>
              <summary>{names[k]}</summary>
              <Search kind={k} {...controls} />
            </details>
          )
        )}
      </div>
    </div>
  );
}
