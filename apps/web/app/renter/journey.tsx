'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import {
  budgetBands,
  choices,
  postcode,
  renter,
  route,
  timings,
  purchaseTimings,
  type Route,
  type Renter,
} from '@stay-own/shared/renter';
import { Challenge } from './challenge';

type Step = {
  id: string;
  title: string;
  options?: Record<string, string>;
  optional?: boolean;
};
const yesNo = { yes: 'Yes', no: 'No' };
const dateQuestion = (id: string, title: string): Step => ({
  id,
  title,
  options: timings,
});

function savedAnswers(r?: Renter): Record<string, string> {
  if (!r) return {};
  const a = r.address;
  return {
    firstName: r.firstName,
    email: r.email,
    first: r.firstChoice,
    adult: 'yes',
    privacy: 'yes',
    marketing: r.marketing ? 'yes' : 'no',
    postcode: r.buy_current?.postcode ?? '',
    buyTiming: r.buy_current?.timing ?? '',
    discussed: r.buy_current?.discussed ?? '',
    location: r.rent_to_buy?.location ?? '',
    rentAreas: r.rent_to_buy?.areas ?? '',
    rentTiming: r.rent_to_buy?.timing ?? '',
    move: r.rent_to_buy?.move ?? '',
    buildAreas: r.new_build?.areas ?? '',
    budget: r.new_build?.budget ?? '',
    buildTiming: r.new_build?.timing ?? '',
    addAddress: r.address ? 'yes' : 'no',
    unit: a?.unit ?? '',
    building: a?.building ?? '',
    street: a?.street ?? '',
    addressPostcode: a?.postcode ?? '',
  };
}
export function RenterJourney({
  initial,
  start,
  onSaved,
}: { start?: Route; initial?: Renter; onSaved?: () => void } = {}) {
  const router = useRouter();
  const [selected, setSelected] = useState<Route[]>(() =>
    start ? [start] : route.options.filter((r) => initial?.[r])
  );
  const [answers, setAnswers] = useState<Record<string, string>>(() =>
    savedAnswers(initial)
  );
  const [index, setIndex] = useState(0);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [challenge, setChallenge] = useState('');
  const [attempt, setAttempt] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) firstRender.current = false;
    else heading.current?.focus();
  }, [index]);
  const steps: Step[] = start
    ? []
    : [{ id: 'routes', title: 'Which of these would you consider?' }];
  if (selected.length > 1)
    steps.push({
      id: 'first',
      title: 'Which would you like to explore first?',
      options: Object.fromEntries(selected.map((r) => [r, choices[r]])),
    });
  if (selected.includes('buy_current'))
    steps.push(
      { id: 'postcode', title: 'What is the postcode of the home you rent?' },
      {
        id: 'buyTiming',
        title: 'When might you consider buying?',
        options: purchaseTimings,
      }
    );
  if (initial?.buy_current && selected.includes('buy_current'))
    steps.push({
      id: 'discussed',
      title: 'Have you discussed a sale with your landlord?',
      options: { ...yesNo, prefer_not: 'Prefer not to say' },
      optional: true,
    });
  if (selected.includes('rent_to_buy'))
    steps.push(
      {
        id: 'location',
        title: 'In your current home, another home, or either?',
        options: {
          current: 'My current home',
          another: 'Another home',
          either: 'Either',
        },
      },
      ...(answers.location === 'current'
        ? []
        : [
            {
              id: 'rentAreas',
              title: 'Which areas would you consider renting in?',
            },
          ]),
      dateQuestion('rentTiming', 'When might you be ready?'),
      ...(answers.location === 'current'
        ? []
        : [
            {
              id: 'move',
              title: 'Would you move to join a programme?',
              options: { ...yesNo, maybe: 'Maybe' },
            },
          ])
    );
  if (selected.includes('new_build'))
    steps.push(
      {
        id: 'buildAreas',
        title: 'Where would you consider buying a new build?',
      },
      {
        id: 'budget',
        title: 'What budget band would you consider?',
        options: Object.fromEntries(budgetBands.map((b) => [b, b])),
        optional: true,
      },
      dateQuestion('buildTiming', 'When might you move?')
    );
  const eligibleHome =
    selected.includes('buy_current') ||
    (selected.includes('rent_to_buy') &&
      ['current', 'either'].includes(answers.location));
  if (eligibleHome && initial?.address)
    steps.push({
      id: 'addAddress',
      title: 'Keep the current address on your registration?',
      options: {
        no: 'Remove the address and stop checks',
        yes: 'Keep or edit this address',
      },
    });
  if (eligibleHome && answers.addAddress === 'yes')
    steps.push({ id: 'address', title: 'What is your full address?' });
  steps.push(
    { id: 'firstName', title: 'What is your first name?' },
    ...(!initial
      ? [{ id: 'email', title: 'What is your email address?' }]
      : []),
    {
      id: 'consent',
      title: initial ? 'Save your preferences' : 'Register your interest',
    }
  );
  const step = steps[index];
  const value = answers[step.id] ?? '';
  function update(id: string, v: string) {
    setAnswers((a) => ({ ...a, [id]: v }));
    setMessage('');
  }
  function changeStep(delta: number) {
    setMessage('');
    setChallenge('');
    setIndex((i) => i + delta);
  }
  function payload() {
    const a = answers;
    return {
      firstName: a.firstName,
      email: a.email,
      adult: a.adult === 'yes',
      privacy: a.privacy === 'yes',
      marketing: a.marketing === 'yes',
      firstChoice: selected.length === 1 ? selected[0] : a.first,
      ...(selected.includes('buy_current') && {
        buy_current: {
          postcode: a.postcode,
          timing: a.buyTiming,
          discussed: a.discussed || undefined,
          ...(initial?.buy_current?.optionsFirst !== undefined
            ? { optionsFirst: initial.buy_current.optionsFirst }
            : {}),
        },
      }),
      ...(selected.includes('rent_to_buy') && {
        rent_to_buy: {
          location: a.location,
          ...(a.location === 'current'
            ? {}
            : { areas: a.rentAreas, move: a.move }),
          timing: a.rentTiming,
        },
      }),
      ...(selected.includes('new_build') && {
        new_build: {
          areas: a.buildAreas,
          timing: a.buildTiming,
          ...(a.budget && { budget: a.budget }),
        },
      }),
      ...(eligibleHome &&
        a.addAddress === 'yes' && {
          ...(initial?.privateCheck ? { privateCheck: true } : {}),
          address: {
            unit: a.unit ?? '',
            building: a.building,
            street: a.street,
            postcode: selected.includes('buy_current')
              ? a.postcode
              : a.addressPostcode,
          },
        }),
    };
  }
  async function advance(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (step.id === 'routes' && !selected.length)
      return setMessage('Choose at least one option.');
    if (step.id === 'first' && !selected.includes(value as Route))
      return setMessage('Choose your first route.');
    if (step.id === 'postcode' && !postcode.safeParse(value).success)
      return setMessage('Enter a UK postcode.');
    if (
      step.id === 'address' &&
      !postcode.safeParse(
        selected.includes('buy_current')
          ? answers.postcode
          : answers.addressPostcode
      ).success
    )
      return setMessage('Enter a UK postcode.');
    if (
      step.id === 'email' &&
      !value.trim().toLowerCase().endsWith('@example.com')
    )
      return setMessage(
        'Use a made-up email ending in @example.com for this preview.'
      );
    if (step.id !== 'consent') return changeStep(1);
    const data = renter.safeParse(payload());
    if (!data.success)
      return setMessage('Check your answers using Back. They are still here.');
    if (!challenge)
      return setMessage('Complete the security check before submitting.');
    setBusy(true);
    try {
      const response = await fetch(initial ? '/api/change' : '/api/renter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          initial
            ? { change: { kind: 'preferences', renter: data.data }, challenge }
            : { renter: data.data, challenge }
        ),
      });
      if (response.status !== (initial ? 204 : 202)) throw new Error();
      if (initial) onSaved?.();
      else router.replace('/check-email');
    } catch {
      setMessage(
        'We could not submit your answers. They are still here. Complete the security check and try again.'
      );
      setChallenge('');
      setAttempt((n) => n + 1);
      setBusy(false);
    }
  }
  function tick(id: string, label: React.ReactNode, required = false) {
    return (
      <label className="answer">
        <input
          type="checkbox"
          required={required}
          checked={answers[id] === 'yes'}
          onChange={(e) => update(id, e.target.checked ? 'yes' : 'no')}
        />
        {label}
      </label>
    );
  }
  function field(id: string, label: string, max: number, required = true) {
    return (
      <label className="entry">
        {label}
        <input
          required={required}
          maxLength={max}
          value={answers[id] ?? ''}
          onChange={(e) => update(id, e.target.value)}
        />
      </label>
    );
  }
  return (
    <section className="article journey">
      {start && index === 0 && (
        <Link
          className="back"
          href={start === 'buy_current' ? '/renter?route=current' : '/renter'}
        >
          ← Back
        </Link>
      )}
      <p className="status">
        {start ? choices[start] : 'Renter preview'} · Use made-up details only
      </p>
      <h1 ref={heading} tabIndex={-1} id="question">
        {step.title}
      </h1>
      {start === 'buy_current' && step.id === 'postcode' && (
        <p>
          We use this to understand interest in your area. This won’t start an
          address check or contact your landlord.
        </p>
      )}
      {start === 'rent_to_buy' && step.id === 'location' && (
        <p>
          After an agreed rental period, an owner may consider a sale. Timing
          and pricing depend on their proposal.
        </p>
      )}
      {start === 'new_build' && step.id === 'buildAreas' && (
        <p>
          The pilot has no available new builds yet. We’ll record where you’d
          like to live.
        </p>
      )}
      <form onSubmit={advance} aria-labelledby="question" key={step.id}>
        {step.id === 'routes' ? (
          <fieldset aria-labelledby="question">
            {route.options.map((r) => (
              <label key={r} className="answer">
                <input
                  type="checkbox"
                  checked={selected.includes(r)}
                  onChange={(e) => {
                    setSelected(
                      e.target.checked
                        ? [...selected, r]
                        : selected.filter((x) => x !== r)
                    );
                    setMessage('');
                  }}
                />
                {choices[r]}
              </label>
            ))}
          </fieldset>
        ) : step.id === 'address' ? (
          <>
            {field('unit', 'Flat or unit (optional)', 50, false)}
            {field('building', 'Building number or name', 100)}
            {field('street', 'Street', 100)}
            {selected.includes('buy_current') ? (
              <p>Postcode: {answers.postcode}</p>
            ) : (
              field('addressPostcode', 'Postcode', 10)
            )}
          </>
        ) : step.id === 'consent' ? (
          <>
            {tick('adult', 'I am 18 or over', true)}
            {tick(
              'privacy',
              <>
                I accept the{' '}
                <Link href="/privacy" target="_blank">
                  privacy notice (opens in a new tab)
                </Link>
              </>,
              true
            )}
            {tick(
              'marketing',
              'I would like marketing emails from Stay & Own (optional)'
            )}
            <Challenge
              key={attempt}
              action={initial ? 'change' : 'renter'}
              onChange={setChallenge}
            />
            <p>
              Your landlord will only hear from us if you ask us to contact
              them.
            </p>
          </>
        ) : step.options ? (
          <fieldset aria-labelledby="question">
            {step.id === 'addAddress' && (
              <p>
                Changing or removing this address closes existing checks.
                Activate checks separately for a new home.
              </p>
            )}
            {Object.entries(step.options).map(([v, label]) => (
              <label key={v} className="answer">
                <input
                  type="radio"
                  name={step.id}
                  required={!step.optional}
                  checked={value === v}
                  onChange={() => update(step.id, v)}
                />
                {label}
              </label>
            ))}
            {step.optional && (
              <label className="answer">
                <input
                  type="radio"
                  name={step.id}
                  checked={!value}
                  onChange={() => update(step.id, '')}
                />
                Skip this question
              </label>
            )}
          </fieldset>
        ) : (
          <input
            aria-labelledby="question"
            type={step.id === 'email' ? 'email' : 'text'}
            required
            maxLength={
              step.id === 'email' ? 254 : step.id === 'firstName' ? 80 : 100
            }
            value={value}
            onChange={(e) => update(step.id, e.target.value)}
          />
        )}
        {message && <p role="alert">{message}</p>}
        <div className="journey-actions">
          {index > 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => changeStep(-1)}
            >
              Back
            </button>
          )}
          <button type="submit" disabled={busy}>
            {step.id === 'consent'
              ? initial
                ? 'Save preferences'
                : 'Register my interest'
              : 'Continue'}
          </button>
        </div>
      </form>
    </section>
  );
}
