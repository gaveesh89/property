'use client';
import { PropertyJourney } from '../landlord/journey';
import { useEffect, useRef, useState } from 'react';
import { type Renter } from '@stay-own/shared/renter';
import { type Offer } from '@stay-own/shared/landlord';
import { source, type Change } from '@stay-own/shared/manage';
import { Challenge } from '../renter/challenge';
import type { Route } from '@stay-own/shared/renter';
import { Dashboard } from './dashboard';
import type { PurchaseProfile } from './purchase';
import type { Notice } from './opportunity';
export interface ManagedProfile extends PurchaseProfile {
  scope: 'renter' | 'landlord';
  status: string;
  marketing: boolean;
  source?: typeof source._output;
  responseTarget?: string;
  completed?: { id: string; property: string; participated: number }[];
  pendingHelp?: string[];
  renter?: Renter;
  helpOnly?: boolean;
  firstName?: string;
  interestIds?: Partial<Record<Route, string>>;
  tasks?: string[];
  approach?: boolean;
  notices?: Notice[];
  approved?: { review_id: string; version: number }[];
}
export function Account({
  profile,
  offers,
  active,
  reload,
  closed,
}: {
  profile: ManagedProfile;
  offers: Offer[];
  active?: Offer;
  reload: () => Promise<void>;
  closed: (text: string) => void;
}) {
  const [code, setCode] = useState('');
  const [preview, setPreview] = useState<{
    review_id: string;
    property: string;
    recipient: string;
    terms: string;
    version: number;
    granted: number;
  }>();
  const [edit, setEdit] = useState(false),
    [confirm, setConfirm] = useState<'withdraw' | 'delete'>(),
    [challenge, setChallenge] = useState(''),
    [attempt, retry] = useState(0),
    [message, notify] = useState(''),
    [link, setLink] = useState(''),
    [busy, setBusy] = useState(false);
  const review = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (preview && review.current) {
      review.current.open = true;
      review.current.scrollIntoView();
    }
  }, [preview]);
  const notice = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (message && !busy) notice.current?.scrollIntoView({ block: 'nearest' });
  }, [message, busy]);
  async function change(data: Change) {
    if (!challenge) {
      notify('Complete the security check first.');
      return;
    }
    notify('');
    setBusy(true);
    try {
      const res = await fetch('/api/change', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ challenge, change: data }),
      });
      if (!res.ok) {
        if (res.status === 409 || res.status === 404) await reload();
        throw Error();
      }
      if (data.kind === 'preview_permission') {
        setPreview(await res.json());
        notify('');
        return;
      }
      if (data.kind === 'decide_permission') {
        setPreview(undefined);
        setCode('');
      }
      if (data.kind === 'withdraw' || data.kind === 'delete') {
        closed(
          data.kind === 'delete'
            ? 'Your details have been deleted.'
            : 'Your interest has been withdrawn. You can request another link to delete your details.'
        );
        return;
      }
      if (data.kind === 'invite') {
        const { path } = await res.json();
        setLink(new URL(path, location.origin).href);
        notify('Copy this private link to share it yourself.');
      } else {
        setLink('');
        notify(
          data.kind === 'notice_response'
            ? data.response === 'question'
              ? 'The team can follow up with you privately.'
              : data.response === 'discuss'
                ? 'Interest recorded. Review your disclosure separately.'
                : 'Opportunity closed. Your other preferences are unchanged.'
            : data.kind === 'open_notice'
              ? 'Proposal opened below. Your checks were not renewed.'
              : data.kind === 'withdraw_interest'
                ? 'This interest was withdrawn. Your other interests are unchanged.'
                : data.kind === 'change_home'
                  ? 'Postcode saved. Checks are off until you confirm your home again.'
                  : data.kind === 'save_search'
                    ? 'Your search preferences are saved.'
                    : data.kind === 'move_date'
                      ? 'Move-in date updated. Your confirmation deadline is unchanged.'
                      : data.kind === 'activate_checks'
                        ? 'Free checks are active. Only authorised opportunities can trigger a simulated alert. Your landlord hasn’t been contacted.'
                        : data.kind === 'renew_checks'
                          ? 'Your occupancy and interest are confirmed for another 12 months.'
                          : data.kind === 'purchase_timing'
                            ? 'Timing saved. Confirm separately below if you want to renew checks.'
                            : data.kind === 'purchase_answers'
                              ? 'Your private answers have been saved.'
                              : data.kind === 'cancel_check'
                                ? 'Your private address check has been cancelled. Your route preferences are saved.'
                                : data.kind === 'decision_task'
                                  ? data.requested
                                    ? 'Your request has been recorded for the team. Nothing has been sent to your landlord.'
                                    : 'Your request is cancelled.'
                                  : data.kind === 'revoke'
                                    ? 'Links for this property have been revoked.'
                                    : data.kind === 'approach'
                                      ? data.granted
                                        ? 'Your request is saved for human follow-up. Nothing has been sent to your landlord.'
                                        : 'Your permission to approach your landlord has been withdrawn.'
                                      : 'Your preference has been saved.'
        );
      }
      setPreview(undefined);
      await reload();
    } catch {
      if (
        data.kind === 'preview_permission' ||
        data.kind === 'decide_permission'
      )
        setPreview(undefined);
      notify(
        'We could not save the change. Please try again or request a fresh link.'
      );
    } finally {
      setBusy(false);
      setChallenge('');
      retry((n) => n + 1);
    }
  }
  if (edit && active)
    return (
      <>
        <button onClick={() => setEdit(false)}>Cancel editing</button>
        <PropertyJourney
          offers={offers.filter((o) => o.property_id === active.property_id)}
          onSaved={() => {
            setEdit(false);
            setLink('');
            reload()
              .then(() => notify('Property updated.'))
              .catch(() => notify('Reload to see your changes.'));
          }}
        />
      </>
    );
  const eligible = offers.some(
    (o) =>
      o.property_id === active?.property_id &&
      o.occupancy === 'tenanted' &&
      (o.route === 'sell_to_tenant' ||
        (o.terms?.route === 'sell' && o.terms.sitting === 'yes') ||
        (o.terms?.route === 'later_purchase' && o.terms.tenant === 'current'))
  );
  return (
    <section>
      <Challenge key={attempt} action="change" onChange={setChallenge} />
      {message && (
        <p ref={notice} className="saved-notice" role="status">
          {message}
        </p>
      )}
      {profile.status === 'active' ? (
        <>
          {profile.scope === 'renter' && (
            <Dashboard profile={profile} busy={busy} change={change} />
          )}
          {profile.completed?.map((item) => (
            <details key={item.id}>
              <summary>Optional pilot research for {item.property}</summary>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const data = new FormData(e.currentTarget);
                  const pair = (key: string) => ({
                    expected: Number(data.get(key + 'expected')),
                    actual: Number(data.get(key + 'actual')),
                  });
                  void change({
                    kind: 'research',
                    introduction: item.id,
                    figures:
                      profile.scope === 'landlord'
                        ? { proceeds: pair('proceeds'), months: pair('months') }
                        : {
                            upfront: pair('upfront'),
                            monthly: pair('monthly'),
                            months: pair('months'),
                          },
                  });
                }}
              >
                <p>
                  Use made-up figures only. The founder can compare these
                  estimates with the simulated result.
                </p>
                {(profile.scope === 'landlord'
                  ? ['proceeds', 'months']
                  : ['upfront', 'monthly', 'months']
                ).map((key) => (
                  <fieldset key={key}>
                    <legend>
                      {
                        {
                          upfront: 'Upfront purchase costs (£)',
                          monthly: 'Monthly ownership costs (£)',
                          proceeds: 'Net landlord proceeds (£)',
                          months: 'Time to completion (months)',
                        }[key]
                      }
                    </legend>
                    {['expected', 'actual'].map((label) => (
                      <label className="entry" key={label}>
                        {label}
                        <input
                          name={key + label}
                          type="number"
                          step="0.01"
                          min="0"
                          max="1000000000"
                          required
                        />
                      </label>
                    ))}
                  </fieldset>
                ))}
                <label className="answer">
                  <input type="checkbox" required />I agree to share these
                  synthetic figures for this pilot comparison.
                </label>
                <button disabled={busy}>Save research comparison</button>
              </form>
              {!!item.participated && (
                <button
                  disabled={busy}
                  onClick={() =>
                    change({
                      kind: 'research',
                      introduction: item.id,
                      figures: null,
                    })
                  }
                >
                  Remove my research figures
                </button>
              )}
            </details>
          ))}
          <details>
            <summary>How did you find the pilot?</summary>
            <label className="entry">
              Registration source
              <select
                value={profile.source ?? 'unknown'}
                disabled={busy}
                onChange={(e) =>
                  change({
                    kind: 'source',
                    source: source.parse(e.target.value),
                  })
                }
              >
                {source.options.map((v) => (
                  <option key={v} value={v}>
                    {v.replaceAll('_', ' ')}
                  </option>
                ))}
              </select>
            </label>
          </details>
          {profile.scope === 'landlord' && profile.responseTarget && (
            <p>
              Founder reply target for help requests: {profile.responseTarget}
            </p>
          )}
          {active && profile.pendingHelp?.includes(active.id) && (
            <button
              disabled={busy}
              onClick={() =>
                change({ kind: 'cancel_terms_help', offerId: active.id })
              }
            >
              Cancel my request for help with these terms
            </button>
          )}
          <details ref={review} id="review">
            <summary>Review a private introduction request</summary>
            <p>
              Enter the review code supplied by the pilot founder for this
              simulation.
            </p>
            <label className="entry">
              Review code
              <input
                value={code}
                onChange={(e) => {
                  setCode(e.target.value.trim());
                  setPreview(undefined);
                }}
              />
            </label>
            <button
              disabled={busy || !code}
              onClick={() =>
                change({ kind: 'preview_permission', review: code })
              }
            >
              Preview request
            </button>
            {preview && (
              <section>
                <h3>Permission to discuss a purchase</h3>
                <p>
                  {preview.property} · Proposal version {preview.version}
                </p>
                <dl>
                  {Object.entries(JSON.parse(preview.terms)).map(
                    ([key, value]) => (
                      <div key={key}>
                        <dt>{key}</dt>
                        <dd>
                          {typeof value === 'object'
                            ? Object.entries(value as Record<string, unknown>)
                                .map(([k, v]) => k + ' ' + String(v))
                                .join(', ')
                            : String(value)}
                        </dd>
                      </div>
                    )
                  )}
                </dl>
                <p>
                  Accepting permits the founder to share your first name and
                  verified email with {preview.recipient} to discuss this
                  proposal. The pilot simulates the introduction. No email is
                  sent.
                </p>
                <p>
                  Your current permission is{' '}
                  {preview.granted ? 'granted' : 'not granted'}.
                </p>
                <button
                  disabled={busy}
                  onClick={() =>
                    change({
                      kind: 'decide_permission',
                      review: preview.review_id,
                      granted: true,
                    })
                  }
                >
                  Allow this disclosure
                </button>
                <button
                  disabled={busy}
                  onClick={() =>
                    change({
                      kind: 'decide_permission',
                      review: preview.review_id,
                      granted: false,
                    })
                  }
                >
                  Decline or withdraw permission
                </button>
              </section>
            )}
          </details>
          {active && (
            <>
              <button onClick={() => setEdit(true)}>
                Edit property and routes
              </button>
              <h2>Private invitation</h2>
              {eligible && (
                <button
                  disabled={busy}
                  onClick={() => change({ kind: 'invite', offerId: active.id })}
                >
                  Create a tenant invitation
                </button>
              )}{' '}
              <button
                disabled={busy}
                onClick={() => change({ kind: 'revoke', offerId: active.id })}
              >
                Revoke property links
              </button>
              {link && (
                <label className="entry">
                  Private invitation link
                  <input
                    readOnly
                    value={link}
                    onFocus={(e) => e.target.select()}
                  />
                </label>
              )}
            </>
          )}
          <h2 id="account">Email preferences</h2>
          <p>Marketing emails are {profile.marketing ? 'on' : 'off'}.</p>
          <button
            disabled={busy}
            onClick={() =>
              change({ kind: 'marketing', enabled: !profile.marketing })
            }
          >
            {profile.marketing
              ? 'Stop marketing emails'
              : 'Allow marketing emails'}
          </button>
        </>
      ) : (
        <p>Your interest is withdrawn.</p>
      )}
      <h2>Your registration</h2>
      <p>
        Withdrawal stops all renter and landlord follow-up, checks and
        invitations for this email. Deletion removes your personal details for
        this email across renter and landlord registrations.
      </p>

      {confirm ? (
        <>
          <p>
            {confirm === 'delete'
              ? 'Permanently delete your details?'
              : 'Withdraw all interest registered with this email?'}
          </p>
          <button disabled={busy} onClick={() => change({ kind: confirm })}>
            Confirm {confirm === 'delete' ? 'deletion' : 'withdrawal'}
          </button>{' '}
          <button onClick={() => setConfirm(undefined)}>Cancel</button>
        </>
      ) : (
        <div className="journey-actions">
          {profile.status === 'active' && (
            <button onClick={() => setConfirm('withdraw')}>
              Withdraw all interests
            </button>
          )}
          <button onClick={() => setConfirm('delete')}>
            Delete my details
          </button>
        </div>
      )}
    </section>
  );
}
