'use client';
import Link from 'next/link';
import { useState, useRef, useEffect } from 'react';
import {
  implied,
  homeTypes,
  bedrooms,
  arrangements,
  durations,
  budgetBands,
  timings,
  type Renter,
} from '@stay-own/shared/renter';
import { change, type Change } from '@stay-own/shared/manage';
import { Challenge } from './challenge';

export type Kind = 'rent_to_buy' | 'new_build';
type Search = Pick<Renter, Kind>;
type Save = Extract<Change, { kind: 'save_search' }>;
const places = {
  current: 'Stay in my current home',
  another: 'Move to another home',
  either: 'Either would work',
};
export function Requirement({ kind, search }: { kind: Kind; search: Search }) {
  const rent = kind === 'rent_to_buy' ? search.rent_to_buy : undefined;
  const build = kind === 'new_build' ? search.new_build : undefined;
  const saved = rent ?? build;
  if (!saved) return null;
  const future = rent?.details?.home;
  const home = future ?? build?.details?.home;
  return (
    <dl className="requirement">
      {rent && (
        <>
          <dt>Where</dt>
          <dd>{places[rent.location]}</dd>
        </>
      )}
      {saved.areas && (
        <>
          <dt>Area</dt>
          <dd>{saved.areas}</dd>
        </>
      )}
      {home && (
        <>
          <dt>Home</dt>
          <dd>
            {homeTypes[home.type]} · {bedrooms[home.beds]}
          </dd>
        </>
      )}
      {future && (
        <>
          <dt>Monthly rent</dt>
          <dd>
            {future.monthly === 'flexible'
              ? 'Flexible'
              : '£' + future.monthly.toLocaleString('en-GB')}
          </dd>
          <dt>Move</dt>
          <dd>{timings[future.window]}</dd>
          <dt>Rent before buying</dt>
          <dd>{durations[future.duration]}</dd>
        </>
      )}
      {rent && (
        <>
          <dt>{future ? 'Possible purchase' : 'When to buy'}</dt>
          <dd>
            {future && !future.corrected
              ? implied(future.window, future.duration).label
              : timings[rent.timing]}
          </dd>
          {rent.location === 'either' && (
            <>
              <dt>Buy where I live</dt>
              <dd>
                {rent.details?.currentTiming
                  ? timings[rent.details.currentTiming]
                  : 'Same purchase window'}
              </dd>
            </>
          )}
        </>
      )}
      {build && (
        <>
          <dt>{build.details ? 'Move' : 'Saved timing'}</dt>
          <dd>{timings[build.timing]}</dd>
          {build.budget && (
            <>
              <dt>Purchase budget</dt>
              <dd>{build.budget}</dd>
            </>
          )}
          {build.details?.arrangement && (
            <>
              <dt>How to buy</dt>
              <dd>{arrangements[build.details.arrangement]}</dd>
            </>
          )}
        </>
      )}
      <dt>Relevant updates</dt>
      <dd>{saved.details?.updates ? 'Requested · simulated' : 'Off'}</dd>
    </dl>
  );
}
export function Receipt({
  search,
  kind,
  existing = false,
}: {
  search: Search;
  kind: Kind;
  existing?: boolean;
}) {
  return (
    <section className="search">
      <h2>
        {existing
          ? 'Your existing preferences are unchanged'
          : 'Your preferences are saved'}
      </h2>
      <Requirement kind={kind} search={search} />
      <p>
        {kind === 'new_build'
          ? 'There are no new builds available in the pilot.'
          : 'No rental or purchase has been arranged. A purchase depends on a willing owner and agreed terms.'}{' '}
        No listing was created and no owner was contacted.
      </p>
      {kind === 'rent_to_buy' && search.rent_to_buy?.location !== 'another' && (
        <p>
          <Link href="/manage#checks">Check my current home privately</Link> ·
          Confirm the exact address and give permission separately.
        </p>
      )}
      <Link href="/manage">View my dashboard</Link>
    </section>
  );
}

type Props = {
  kind: Kind;
  renter?: Renter;
  id?: string;
  busy: boolean;
  onSave: (action: Save, fields: FormData) => void;
  register?: boolean;
  challenge?: (value: string) => void;
  attempt?: number;
  draft?: Search;
};
export function SearchForm({
  kind,
  renter,
  id,
  busy,
  onSave,
  register = false,
  challenge,
  attempt,
  draft,
}: Props) {
  const rent = kind === 'rent_to_buy';
  const own = draft ?? renter;
  const saved = own?.[kind];
  const other = renter?.[rent ? 'new_build' : 'rent_to_buy'];
  const rental = rent ? own?.rent_to_buy : undefined;
  const build = rent ? undefined : own?.new_build;
  const future = rental?.details?.home;
  const suggest = !saved && !!other?.areas;
  const source = saved ?? other;
  const home = source?.details?.home;
  const [v, set] = useState<Record<string, string>>({
    place: rental?.location ?? '',
    areas: source?.areas ?? '',
    type: home?.type ?? '',
    beds: home?.beds ?? '',
    window:
      future?.window ??
      (rent
        ? suggest
          ? other?.timing
          : ''
        : (build?.timing ?? renter?.rent_to_buy?.details?.home?.window)) ??
      '',
    duration: future?.duration ?? '',
    monthly: typeof future?.monthly === 'number' ? String(future.monthly) : '',
    timing: rental?.timing ?? '',
    current: rental?.details?.currentTiming ?? '',
    correction: future?.corrected ? (rental?.timing ?? '') : '',
    budget: build?.budget ?? '',
    arrangement: build?.details?.arrangement ?? '',
  });
  const [flex, flexible] = useState(future?.monthly === 'flexible');
  const [updates, subscribe] = useState(
    !draft && (saved?.details?.updates ?? false)
  );
  const [step, go] = useState(rent ? 'place' : 'home');
  const [error, tell] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  const entered = useRef(false);
  useEffect(() => {
    if (entered.current) heading.current?.focus();
  }, [step]);
  const local = rent && v.place === 'current';
  const steps = [
    ...(rent ? ['place'] : []),
    ...(!local ? ['home'] : []),
    'when',
    'review',
  ];
  const position = steps.indexOf(step);
  const titles: Record<string, string> = {
    place: 'Here, somewhere else, or either?',
    home: 'What kind of home would suit you?',
    when: local
      ? 'When might you want to buy?'
      : rent
        ? 'From renting to buying'
        : 'When would you move?',
    review: 'Review your preferences',
  };
  const estimate = implied(v.window, v.duration);
  const loses =
    rent &&
    renter?.rent_to_buy &&
    renter.rent_to_buy.location !== 'another' &&
    v.place === 'another';
  function visit(next: string) {
    tell('');
    entered.current = true;
    go(next);
  }
  function update(key: string, value: string) {
    set((old) => ({
      ...old,
      [key]: value,
      ...(['duration', 'window'].includes(key) ? { correction: '' } : {}),
    }));
  }
  function select(
    key: string,
    label: string,
    options: Record<string, string>,
    skip?: string
  ) {
    return (
      <label className="entry">
        {label}
        <select
          name={key}
          required={!skip}
          value={v[key]}
          onChange={(e) => update(key, e.target.value)}
        >
          <option value="">{skip ?? 'Choose an answer'}</option>
          {Object.entries(options).map(([k, text]) => (
            <option key={k} value={k}>
              {text}
            </option>
          ))}
        </select>
      </label>
    );
  }
  const base = { type: v.type, beds: v.beds };
  const search = rent
    ? {
        rent_to_buy: {
          location: v.place,
          timing: local ? v.timing : v.correction || estimate.timing,
          ...(!local && { areas: v.areas.trim() }),
          details: {
            updates,
            ...(v.place === 'either' &&
              v.current && { currentTiming: v.current }),
            ...(!local && {
              home: {
                ...base,
                window: v.window,
                monthly: flex ? 'flexible' : Number(v.monthly),
                duration: v.duration,
                corrected: !!v.correction,
              },
            }),
          },
        },
      }
    : {
        new_build: {
          areas: v.areas.trim(),
          timing: v.window,
          budget: v.budget || undefined,
          details: {
            home: base,
            updates,
            arrangement: v.arrangement || undefined,
          },
        },
      };
  const parsed = change.safeParse({ kind: 'save_search', id, search });
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (
      step === 'home' &&
      rent &&
      !flex &&
      (!Number.isSafeInteger(Number(v.monthly)) || Number(v.monthly) <= 0)
    )
      return tell('Enter a whole monthly rent or choose flexible.');
    if (step === 'home' && !v.areas.trim())
      return tell('Enter an area or choose any area.');
    if (
      (step === 'when' || step === 'review') &&
      (!parsed.success || parsed.data.kind !== 'save_search')
    )
      return tell(
        'Check your answers and enter a whole monthly rent or choose flexible.'
      );
    if (step !== 'review') return visit(steps[position + 1]);
    if (parsed.success && parsed.data.kind === 'save_search')
      onSave(parsed.data, new FormData(e.currentTarget));
  }
  return (
    <form className="search" onSubmit={submit}>
      <p className="status">
        Step {position + 1} of {steps.length} ·{' '}
        {rent ? 'Rent first' : 'New build'}
      </p>
      <h2 ref={heading} tabIndex={-1}>
        {titles[step]}
      </h2>
      {step === 'place' && (
        <>
          <p>
            An owner could propose a purchase after an agreed rental period.
            Their proposal sets the price or how it’s worked out, how firmly
            they’re committed and what happens if you decline. Buying, rent
            credits and discounts aren’t guaranteed.
          </p>
          <fieldset>
            <legend>Where would you like to rent first?</legend>
            {Object.entries(places).map(([k, label]) => (
              <label key={k} className="answer">
                <input
                  type="radio"
                  name="place"
                  required
                  value={k}
                  checked={v.place === k}
                  onChange={() => update('place', k)}
                />
                {label}
              </label>
            ))}
          </fieldset>
        </>
      )}
      {step === 'home' && (
        <>
          {!rent && (
            <p>
              There are no new builds available in this pilot. Your preferences
              help the team understand where people want to live and what they
              need. You can buy directly or consider renting first if offered.
            </p>
          )}
          {suggest && (
            <p>
              We’ve suggested answers from your other interest. Changes here
              only affect this search.
            </p>
          )}
          <label className="entry">
            Preferred areas
            <input
              value={v.areas}
              required
              maxLength={100}
              onChange={(e) => update('areas', e.target.value)}
            />
          </label>
          <button type="button" onClick={() => update('areas', 'Any area')}>
            Any area
          </button>
          {select('type', 'Home type', homeTypes)}
          {select('beds', 'Bedrooms', bedrooms)}
          {rent && (
            <>
              <label className="entry">
                Comfortable monthly rent (£)
                <input
                  type="number"
                  min="1"
                  step="1"
                  required={!flex}
                  disabled={flex}
                  value={flex ? '' : v.monthly}
                  onChange={(e) => update('monthly', e.target.value)}
                />
              </label>
              <label className="answer">
                <input
                  type="checkbox"
                  checked={flex}
                  onChange={(e) => flexible(e.target.checked)}
                />
                I’m flexible about rent
              </label>
            </>
          )}
        </>
      )}
      {step === 'when' &&
        (local ? (
          <>
            <p>
              Save your timing now. You can choose private checks for this home
              after saving.
            </p>
            {select('timing', 'Purchase window', timings)}
          </>
        ) : (
          <>
            {select('window', 'Move window', timings)}
            {rent ? (
              <>
                {select(
                  'duration',
                  'How long would you rent before buying?',
                  durations
                )}
                {v.duration && v.window && (
                  <>
                    <div className="window-note" role="status">
                      Possible purchase · {estimate.label}
                      <br />
                      We add the rental period to your move window. This is a
                      planning estimate.
                    </div>
                    {select(
                      'correction',
                      'Change the purchase window (optional)',
                      timings,
                      'Use the estimate'
                    )}
                    {v.place === 'either' &&
                      select(
                        'current',
                        'If you stay here instead (optional)',
                        timings,
                        'Same purchase window'
                      )}
                  </>
                )}
              </>
            ) : (
              <>
                {select(
                  'budget',
                  'Purchase budget (optional)',
                  Object.fromEntries(budgetBands.map((b) => [b, b])),
                  'Skip'
                )}
                {select(
                  'arrangement',
                  'How would you like to buy? (optional)',
                  arrangements,
                  'Skip'
                )}
              </>
            )}
          </>
        ))}
      <fieldset
        className="review-fields"
        disabled={step !== 'review'}
        hidden={step !== 'review'}
      >
        {step === 'review' &&
          parsed.success &&
          parsed.data.kind === 'save_search' && (
            <Requirement kind={kind} search={parsed.data.search} />
          )}
        {steps.slice(0, -1).map((k) => (
          <button type="button" key={k} onClick={() => visit(k)}>
            Edit {k === 'place' ? 'location' : k === 'home' ? 'home' : 'timing'}
          </button>
        ))}
        <p>
          Saving creates no listing and contacts no owner. Updates are
          simulated. They don’t start an address check.
        </p>
        <label className="answer">
          <input
            type="checkbox"
            checked={updates}
            onChange={(e) => subscribe(e.target.checked)}
          />
          Email me relevant updates for this interest (optional)
        </label>
        {loses && (
          <label className="answer">
            <input type="checkbox" required={step === 'review'} />I understand
            that switching to another home stops shared checks, alerts and
            pending introductions for this home. My other interests stay saved.
          </label>
        )}
        {register && (
          <>
            <p>
              Use made-up details only. Verify your email to save your choices
              and manage them privately.
            </p>
            <label className="entry">
              First name
              <input
                name="firstName"
                required={step === 'review'}
                maxLength={80}
                pattern=".*\S.*"
              />
            </label>
            <label className="entry">
              Email address
              <input
                type="email"
                name="email"
                required={step === 'review'}
                maxLength={254}
                placeholder="maya@example.com"
              />
            </label>
            <label className="answer">
              <input
                name="adult"
                type="checkbox"
                required={step === 'review'}
              />
              I am 18 or over
            </label>
            <label className="answer">
              <input
                name="privacy"
                type="checkbox"
                required={step === 'review'}
              />
              <span>
                I accept the{' '}
                <Link href="/privacy" target="_blank">
                  privacy notice (opens in a new tab)
                </Link>
              </span>
            </label>
            <label className="answer">
              <input name="marketing" type="checkbox" />I would like marketing
              emails from Stay &amp; Own (optional)
            </label>
          </>
        )}
        {step === 'review' && challenge && (
          <Challenge
            key={attempt}
            action={register ? 'renter' : 'change'}
            onChange={challenge}
          />
        )}
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <div className="journey-actions">
        {position > 0 && (
          <button
            type="button"
            disabled={busy}
            onClick={() => visit(steps[position - 1])}
          >
            Back
          </button>
        )}
        <button disabled={busy}>
          {step === 'review'
            ? 'Save my preferences'
            : step === 'when'
              ? 'Review my preferences'
              : 'Continue'}
        </button>
      </div>
    </form>
  );
}
