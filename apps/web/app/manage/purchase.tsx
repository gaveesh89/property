'use client';

import { useState } from 'react';
import {
  purchaseConditions,
  purchaseSupport,
  purchaseTimings,
  type Renter,
} from '@stay-own/shared/renter';
import { moveDate, type Change } from '@stay-own/shared/manage';

export interface PurchaseProfile {
  checks?: {
    state: 'active' | 'paused' | 'stopped';
    revision: number;
    confirmed: number;
    expires: number;
    due: number;
    moved_in: string | null;
  } | null;
  conditions?: string[];
  support?: string[];
}

function Answers({
  title,
  labels,
  initial,
  name,
}: {
  title: string;
  labels: Record<string, string>;
  initial: string[];
  name: string;
}) {
  const [selected, choose] = useState(initial);
  return (
    <fieldset>
      <legend>{title}</legend>
      {Object.entries(labels).map(([key, label]) => (
        <label className="answer" key={key}>
          <input
            type="checkbox"
            name={name}
            value={key}
            checked={selected.includes(key)}
            onChange={(e) => {
              if (!e.target.checked) choose(selected.filter((v) => v !== key));
              else if (key === 'unsure') choose([key]);
              else choose([...selected.filter((v) => v !== 'unsure'), key]);
            }}
          />
          {label}
        </label>
      ))}
    </fieldset>
  );
}

const date = (seconds: number) =>
  new Date(seconds * 1000).toLocaleDateString('en-GB', {
    dateStyle: 'long',
    timeZone: 'Europe/London',
  });

export function Purchase({
  renter,
  profile,
  busy,
  change,
}: {
  renter: Renter;
  profile: PurchaseProfile;
  busy: boolean;
  change: (data: Change) => Promise<void>;
}) {
  const { checks } = profile;
  const [show, setShow] = useState(
    () => typeof window !== 'undefined' && window.location.hash === '#checks'
  );
  const [dateChoice, setDateChoice] = useState('');
  const [error, tell] = useState('');
  const home = renter.address;
  const current = renter.buy_current;
  const postcode = current?.postcode ?? home?.postcode;
  const [timing, setTiming] = useState(current?.timing);
  const monitoring = checks && checks.state !== 'stopped';
  function activate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const field = (key: string) => String(data.get(key) ?? '').trim();
    const movedIn = moveDate
      .optional()
      .safeParse(
        dateChoice === 'date' ? field('month') : dateChoice || undefined
      );
    if (!movedIn.success)
      return tell('Choose a month up to the current month.');
    if (!field('building') || !field('street'))
      return tell('Enter a building and street.');
    tell('');
    void change({
      kind: 'activate_checks',
      address: {
        building: field('building'),
        unit: field('unit'),
        street: field('street'),
        postcode: field('postcode'),
      },
      occupied: true,
      permission: true,
      movedIn: movedIn.data,
      revision: checks?.revision ?? 0,
    });
  }
  return (
    <section className="purchase">
      {current && (
        <section id="interest">
          <h3>Purchase preferences</h3>
          <p>Private interest saved · {postcode}</p>
          <label className="entry">
            When might you consider buying?
            <select
              value={timing}
              onChange={(e) => setTiming(e.target.value as typeof timing)}
            >
              {Object.entries(purchaseTimings).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {timing && timing !== current.timing && (
            <button
              disabled={busy}
              onClick={() => change({ kind: 'purchase_timing', timing })}
            >
              Save my timing
            </button>
          )}
          {(timing ?? current.timing) === 'depends' && (
            <p>
              Your timing depends on the price and terms. That stays private. It
              does not contact your landlord, share your answers, or authorise
              an introduction.
            </p>
          )}
          <details>
            <summary>What matters to me (optional)</summary>
            <p>
              Select any that apply, or leave either question blank. We keep
              your answers private. Your landlord won’t see them.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                void change({
                  kind: 'purchase_answers',
                  conditions: data.getAll('conditions').map(String),
                  support: data.getAll('support').map(String),
                });
              }}
            >
              <Answers
                title="If your landlord decided to sell, what would you consider?"
                name="conditions"
                initial={profile.conditions ?? []}
                labels={purchaseConditions}
              />
              <Answers
                title="What would help you move closer to buying this home?"
                name="support"
                initial={profile.support ?? []}
                labels={purchaseSupport}
              />
              <button disabled={busy}>Save private answers</button>
            </form>
          </details>
        </section>
      )}
      <h2>What is Stay &amp; Own doing for me?</h2>
      <section id="checks">
        <h3>Private opportunity checks</h3>
        <p>
          Free during the pilot. We can only review opportunities authorised
          through Stay &amp; Own. Alerts are simulated.
        </p>
        {monitoring && home ? (
          <>
            <p>
              <strong>
                {checks.state === 'active'
                  ? 'Active'
                  : 'Paused — reconfirm to restart'}
              </strong>{' '}
              ·{' '}
              {[home.unit, home.building, home.street, home.postcode]
                .filter(Boolean)
                .join(', ')}
            </p>
            {checks.moved_in?.includes('-') && (
              <p>Living here since approximately {checks.moved_in}</p>
            )}
            <p>
              Your landlord hasn’t been contacted. You’ll only receive an
              opportunity alert if a relevant proposal is authorised.
            </p>
            <p>
              Last confirmed {date(checks.confirmed)}.{' '}
              {checks.state === 'active'
                ? 'Reconfirm by ' + date(checks.expires) + '.'
                : 'Checks paused on ' + date(checks.expires) + '.'}
            </p>
            <details key={checks.moved_in ?? 'skip'}>
              <summary>Edit move-in date</summary>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const data = new FormData(e.currentTarget);
                  const choice = String(data.get('choice'));
                  const parsed = moveDate
                    .optional()
                    .safeParse(
                      choice === 'date'
                        ? data.get('month')
                        : choice || undefined
                    );
                  if (!parsed.success)
                    return tell('Enter a month up to the current month.');
                  tell('');
                  void change({
                    kind: 'move_date',
                    revision: checks.revision,
                    movedIn: parsed.data,
                  });
                }}
              >
                <label className="entry">
                  Approximate month
                  <input
                    type="month"
                    name="month"
                    min="1900-01"
                    max={new Date().toISOString().slice(0, 7)}
                    defaultValue={
                      checks.moved_in?.includes('-') ? checks.moved_in : ''
                    }
                  />
                </label>
                <label className="entry">
                  Move-in answer
                  <select name="choice" defaultValue="date">
                    <option value="date">Use the month above</option>
                    <option value="unsure">I’m not sure</option>
                    <option value="declined">Prefer not to say</option>
                    <option value="">Remove my answer</option>
                  </select>
                </label>
                {error && <p role="alert">{error}</p>}
                <button disabled={busy}>Save move-in answer</button>
              </form>
            </details>
            {!!checks.due && (
              <p>
                Simulated six-month check-in · You can renew now or wait until
                the confirmation deadline.
              </p>
            )}
            <p>
              Do you still rent this home and want us to keep checking for
              opportunities for another 12 months?
            </p>
            <button
              disabled={busy}
              onClick={() =>
                change({
                  kind: 'renew_checks',
                  revision: checks.revision,
                  occupied: true,
                  permission: true,
                })
              }
            >
              Yes, keep checking
            </button>{' '}
            <p>
              Stopping ends alerts and pending reviews for this home across all
              saved interests. Your preferences stay saved.
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={() => change({ kind: 'cancel_check' })}
            >
              Stop checks and alerts
            </button>
            <p>
              If you move, stop checks before updating your address. Your
              interest stays saved.
            </p>
          </>
        ) : (
          <>
            <p>
              {checks
                ? 'Checks and alerts are stopped.'
                : renter.privateCheck
                  ? 'Your earlier request is on file. To start ongoing checks, confirm your home and permission below.'
                  : 'Ongoing checks are off.'}{' '}
              Your landlord won’t be contacted.
            </p>
            {!show && (
              <button onClick={() => setShow(true)}>
                Keep me informed about this home
              </button>
            )}
            {show && (
              <form onSubmit={activate}>
                <p>
                  Use a made-up address. Include the flat number so we can
                  identify the right home.
                </p>
                <label className="entry">
                  Flat or unit, if applicable
                  <input name="unit" maxLength={50} defaultValue={home?.unit} />
                </label>
                <label className="entry">
                  Building number or name
                  <input
                    required
                    name="building"
                    maxLength={100}
                    defaultValue={home?.building}
                  />
                </label>
                <label className="entry">
                  Street
                  <input
                    required
                    name="street"
                    maxLength={100}
                    defaultValue={home?.street}
                  />
                </label>
                <label className="entry">
                  Postcode
                  <input
                    name="postcode"
                    required
                    maxLength={10}
                    defaultValue={postcode}
                    readOnly={!!postcode}
                  />
                </label>
                <label className="entry">
                  When did you move into this home? (optional)
                  <select
                    value={dateChoice}
                    onChange={(e) => setDateChoice(e.target.value)}
                  >
                    <option value="">Skip this question</option>
                    <option value="date">
                      Enter an approximate month and year
                    </option>
                    <option value="unsure">I’m not sure</option>
                    <option value="declined">Prefer not to say</option>
                  </select>
                </label>
                <p>
                  Some owners may take the time you’ve already lived here into
                  account.
                </p>
                {dateChoice === 'date' && (
                  <label className="entry">
                    Approximate move-in month
                    <input
                      type="month"
                      name="month"
                      required
                      min="1900-01"
                      max={new Date().toISOString().slice(0, 7)}
                    />
                  </label>
                )}
                <label className="answer">
                  <input type="checkbox" required />I currently rent this home
                  and would consider buying it.
                </label>
                <label className="answer">
                  <input type="checkbox" required />
                  Check this home now and in future for relevant proposals
                  authorised through Stay &amp; Own. Email me privately if one
                  becomes available.
                </label>
                <p>
                  Only the team reviews possible matches. We won’t contact your
                  landlord or tell them you’ve registered. You can stop at any
                  time. Checks pause after 12 months unless you reconfirm.
                </p>
                {error && <p role="alert">{error}</p>}
                <button disabled={busy}>Activate free checks</button>{' '}
                <button type="button" onClick={() => setShow(false)}>
                  Go back
                </button>
              </form>
            )}
          </>
        )}
      </section>
    </section>
  );
}
