'use client';
import { LocalInbox, useLocalInbox } from '../local-inbox';
import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  landlord,
  labels,
  routes,
  landlordLine,
  type OfferRoute,
} from '@stay-own/shared/landlord';
import { address } from '@stay-own/shared/renter';
import { Challenge } from '../renter/challenge';

export function PropertyJourney({
  offers,
  onSaved,
}: {
  offers?: import('@stay-own/shared/landlord').Offer[];
  onSaved?: () => void;
} = {}) {
  const first = offers?.[0];
  const [step, setStep] = useState(0),
    [answers, setAnswers] = useState<Record<string, string>>(() =>
      first
        ? {
            unit: first.unit ?? '',
            building: first.building,
            street: first.street,
            postcode: first.postcode,
            type: first.type,
            occupancy: first.occupancy,
          }
        : ({} as Record<string, string>)
    ),
    [rank, setRank] = useState<OfferRoute[]>(
      () => offers?.map((o) => o.route) ?? []
    );
  const [error, setError] = useState(''),
    [challenge, setChallenge] = useState(''),
    [attempt, retry] = useState(0),
    [busy, setBusy] = useState(false);
  const inbox = useLocalInbox();
  const router = useRouter(),
    heading = useRef<HTMLHeadingElement>(null);
  const previous = useRef(0);
  useEffect(() => {
    if (step !== previous.current) heading.current?.focus();
    previous.current = step;
  }, [step]);
  function update(key: string, value: string) {
    setAnswers((a) => ({ ...a, [key]: value }));
    if (key === 'occupancy' && value === 'vacant')
      setRank((r) => r.filter((x) => x !== 'sell_to_tenant'));
  }
  function field(key: string, label: string, max = 100) {
    return (
      <label className="entry">
        {label}
        <input
          required={key !== 'unit'}
          maxLength={max}
          type={key === 'email' ? 'email' : 'text'}
          value={answers[key] ?? ''}
          onChange={(e) => update(key, e.target.value)}
        />
      </label>
    );
  }
  function select(key: string, label: string, options: string[]) {
    return (
      <label className="entry">
        {label}
        <select
          required
          value={answers[key] ?? ''}
          onChange={(e) => update(key, e.target.value)}
        >
          <option value="">Choose</option>
          {options.map((x) => (
            <option key={x} value={x}>
              {x}
            </option>
          ))}
        </select>
      </label>
    );
  }
  function reorder(i: number, delta: number) {
    const list = [...rank];
    [list[i], list[i + delta]] = [list[i + delta], list[i]];
    setRank(list);
  }
  async function advance(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const home = {
      unit: answers.unit ?? '',
      building: answers.building,
      street: answers.street,
      postcode: answers.postcode,
    };
    if (step === 0 && !address.safeParse(home).success)
      return setError('Check the property address and UK postcode.');
    if (step === 1 && !rank.length)
      return setError('Choose at least one route.');
    if (step < 2) {
      setStep(step + 1);
      return;
    }
    if (first) {
      if (!challenge) return setError('Complete the security check.');
      setBusy(true);
      try {
        const response = await fetch('/api/change', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            change: {
              kind: 'property',
              offerId: first.id,
              property: {
                address: home,
                type: answers.type,
                occupancy: answers.occupancy,
                routes: rank,
              },
            },
            challenge,
          }),
        });
        if (!response.ok) throw Error();
        onSaved?.();
      } catch {
        setError(
          'We could not save the property. Check the address and try again.'
        );
        setChallenge('');
        retry((n) => n + 1);
        setBusy(false);
      }
      return;
    }
    const parsed = landlord.safeParse({
      address: home,
      type: answers.type,
      occupancy: answers.occupancy,
      routes: rank,
      name: answers.name,
      email: answers.email,
      authorised: answers.authorised === 'yes',
      privacy: answers.privacy === 'yes',
      marketing: answers.marketing === 'yes',
    });
    if (!parsed.success || !parsed.data.email.endsWith('@example.com'))
      return setError(
        'Check the details and use a made-up email ending in @example.com.'
      );
    if (!challenge) return setError('Complete the security check.');
    setBusy(true);
    try {
      const res = await fetch('/api/landlord', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ landlord: parsed.data, challenge }),
      });
      if (res.status !== 202) throw Error();
      if (!(await inbox.receive(res))) router.replace('/check-email');
    } catch {
      setError(
        'Your answers are still here. Complete the check and try again.'
      );
      setChallenge('');
      retry((n) => n + 1);
      setBusy(false);
    }
  }
  if (inbox.letter) return <LocalInbox letter={inbox.letter} />;
  return (
    <article className="article journey">
      <p className="status">Landlord preview · Use made-up details only</p>
      <h1 ref={heading} tabIndex={-1}>
        {
          [
            'Tell us about your property',
            'What would you consider for this property?',
            first ? 'Review your changes' : 'Register your property',
          ][step]
        }
      </h1>
      <form onSubmit={advance}>
        {step === 0 ? (
          <>
            {field('unit', 'Flat or unit (optional)', 50)}
            {field('building', 'Building number or name')}
            {field('street', 'Street')}
            {field('postcode', 'Postcode', 10)}
            {select('type', 'Property type', [
              'flat',
              'house',
              'maisonette',
              'other',
            ])}
            {select('occupancy', 'Occupancy', ['tenanted', 'vacant'])}
          </>
        ) : step === 1 ? (
          <>
            <fieldset>
              <legend>Choose all that apply</legend>
              {routes.options
                .filter(
                  (x) =>
                    answers.occupancy === 'tenanted' || x !== 'sell_to_tenant'
                )
                .map((x) => (
                  <label className="answer" key={x}>
                    <input
                      type="checkbox"
                      checked={rank.includes(x)}
                      onChange={(e) =>
                        setRank(
                          e.target.checked
                            ? [...rank, x]
                            : rank.filter((v) => v !== x)
                        )
                      }
                    />
                    {labels[x]}
                  </label>
                ))}
            </fieldset>
            {rank.length > 1 && (
              <>
                <h2>Put your first choice at the top</h2>
                <ol>
                  {rank.map((x, i) => (
                    <li key={x}>
                      {labels[x]}{' '}
                      <button
                        type="button"
                        aria-label={'Move ' + labels[x] + ' up'}
                        disabled={!i}
                        onClick={() => reorder(i, -1)}
                      >
                        Up
                      </button>{' '}
                      <button
                        type="button"
                        aria-label={'Move ' + labels[x] + ' down'}
                        disabled={i === rank.length - 1}
                        onClick={() => reorder(i, 1)}
                      >
                        Down
                      </button>
                    </li>
                  ))}
                </ol>
              </>
            )}
          </>
        ) : (
          <>
            {!first && (
              <>
                {field('name', 'Name', 80)}
                {field('email', 'Email address', 254)}
                {(['authorised', 'privacy', 'marketing'] as const).map(
                  (key) => (
                    <label className="answer" key={key}>
                      <input
                        type="checkbox"
                        checked={answers[key] === 'yes'}
                        required={key !== 'marketing'}
                        onChange={(e) =>
                          update(key, e.target.checked ? 'yes' : 'no')
                        }
                      />
                      {key === 'authorised' ? (
                        'I own this property or am authorised to act for the owner'
                      ) : key === 'marketing' ? (
                        'I would like marketing emails (optional)'
                      ) : (
                        <>
                          I accept the{' '}
                          <Link href="/privacy" target="_blank">
                            privacy notice (opens in a new tab)
                          </Link>
                        </>
                      )}
                    </label>
                  )
                )}
              </>
            )}
            <Challenge
              action={first ? 'change' : 'landlord'}
              onChange={setChallenge}
              key={attempt}
            />
            <p>{landlordLine}</p>
            <p>
              {first
                ? 'Saving revokes existing invitation links for this property.'
                : 'After you verify your email, you can add your proposed terms.'}
            </p>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="journey-actions">
          {step > 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setStep(step - 1);
                setChallenge('');
                setError('');
              }}
            >
              Back
            </button>
          )}
          <button disabled={busy}>
            {step === 2
              ? first
                ? 'Save property changes'
                : 'Register my property'
              : 'Continue'}
          </button>
        </div>
      </form>
    </article>
  );
}
