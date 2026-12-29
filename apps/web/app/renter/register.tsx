'use client';
import { LocalInbox, useLocalInbox } from '../local-inbox';
import Link from 'next/link';
import { takeHandoff } from '../../lib/comparison-session';
import { useEffect, useState, useRef } from 'react';
import {
  purchaseTimings,
  postcode,
  type Renter,
} from '@stay-own/shared/renter';
import { Challenge } from './challenge';

export function Register({
  entry,
  next,
  helpOnly = false,
}: {
  entry: 'direct' | 'comparison';
  next?: 'checks' | 'help';
  helpOnly?: boolean;
}) {
  const inbox = useLocalInbox();
  const [profile, setProfile] = useState<
    (Partial<Renter> & { helpOnly?: boolean }) | null
  >();
  const [challenge, setChallenge] = useState('');
  const [attempt, retry] = useState(0);
  const [message, tell] = useState('');
  const [busy, setBusy] = useState(false);
  const destination =
    next === 'help'
      ? '/manage#renter-help'
      : next === 'checks'
        ? '/manage#checks'
        : '/manage#interest';
  const handoff = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (entry === 'comparison') handoff.current ??= takeHandoff();
    else takeHandoff();
  }, [entry]);
  useEffect(() => {
    let current = true;
    fetch('/api/profile', { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) return null;
        const data = await response.json();
        return data.scope === 'renter' && data.status === 'active'
          ? { ...(data.renter ?? {}), helpOnly: !!data.helpOnly }
          : null;
      })
      .then((value) => {
        if (current) setProfile(value ?? null);
      })
      .catch(() => {
        if (current) setProfile(null);
      });
    return () => {
      current = false;
    };
  }, []);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const data = new FormData(e.currentTarget);
    const postal = helpOnly ? null : postcode.safeParse(data.get('postcode'));
    if (postal && !postal.success) return tell('Enter a UK postcode.');
    if (!challenge) return tell('Complete the security check first.');
    const email = String(data.get('email')).toLowerCase().trim();
    if (!profile && !email.endsWith('@example.com'))
      return tell('Use a made-up email ending in @example.com.');
    const interest = postal
      ? {
          postcode: postal.data,
          timing: data.get('timing'),
          entry,
          next,
        }
      : undefined;
    setBusy(true);
    try {
      const response = await fetch(
        profile && helpOnly
          ? '/api/change'
          : profile
            ? '/api/change'
            : '/api/renter',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(
            profile && helpOnly
              ? {
                  challenge,
                  change: {
                    kind: 'decision_task',
                    task: 'help',
                    requested: true,
                  },
                }
              : profile
                ? {
                    challenge,
                    change: {
                      kind: 'add_purchase',
                      handoff: handoff.current,
                      postcode: interest?.postcode,
                      timing: interest?.timing,
                      entry,
                    },
                  }
                : {
                    challenge,
                    handoff: helpOnly ? undefined : handoff.current,
                    renter: helpOnly
                      ? {
                          firstName: String(data.get('firstName')).trim(),
                          email,
                          adult: data.has('adult'),
                          privacy: data.has('privacy'),
                          marketing: data.has('marketing'),
                          helpOnly: true,
                        }
                      : {
                          firstName: String(data.get('firstName')).trim(),
                          email,
                          adult: data.has('adult'),
                          privacy: data.has('privacy'),
                          marketing: data.has('marketing'),
                          firstChoice: 'buy_current',
                          buy_current: interest,
                        },
                  }
          ),
        }
      );
      if (!response.ok) throw Error();
      if (!profile && (await inbox.receive(response))) return;
      location.assign(
        profile ? (helpOnly ? '/manage#renter-help' : destination) : '/check-email'
      );
    } catch {
      tell(
        helpOnly
          ? 'We could not save your help request. Check your details and try again.'
          : 'We could not save your interest. Check your details and try again.'
      );
      setBusy(false);
      retry((n) => n + 1);
      setChallenge('');
    }
  }
  if (inbox.letter) return <LocalInbox letter={inbox.letter} />;
  return (
    <article className="article journey">
      <Link
        className="back"
        href={
          entry === 'comparison' ? '/renter/estimate' : '/renter?route=current'
        }
      >
        ← Back
      </Link>
      <p className="status">Renter pilot · Use made-up details only</p>
      <h1>
        {helpOnly
          ? 'Get help with your decision'
          : 'I’d consider buying the home I rent'}
      </h1>
      {profile === undefined ? (
        <p role="status">Checking for an existing registration…</p>
      ) : helpOnly && (profile?.helpOnly || profile?.buy_current) ? (
        <>
          <p>
            You can ask the pilot team for a private reply. This does not create
            a purchase interest or contact your landlord.
          </p>
          <Link href="/manage#renter-help">Continue to my help request</Link>
        </>
      ) : profile?.buy_current ? (
        <>
          <p>
            Your interest is already saved. You can update your timing, activate
            checks or ask for help.
          </p>
          <Link href={destination}>Continue to my home</Link>
        </>
      ) : (
        <>
          <p>
            {helpOnly
              ? 'Ask for help without saving a current-home purchase interest. Your landlord won’t be contacted.'
              : next === 'checks'
                ? 'First save your interest. You’ll confirm the exact home and give permission on the next screen.'
                : next === 'help'
                  ? 'Save your interest first, then choose how the team can help.'
                  : 'Save your interest privately, even if you’re happy renting for now.'}{' '}
            {helpOnly ? '' : 'Your landlord won’t be contacted.'}
          </p>
          <form onSubmit={submit}>
            {!helpOnly && (
              <>
                <label className="entry">
                  Postcode of the home you rent
                  <input
                    name="postcode"
                    required
                    maxLength={10}
                    defaultValue={profile?.address?.postcode}
                  />
                </label>
                <label className="entry">
                  When might you consider buying?
                  <select name="timing" required defaultValue="">
                    <option value="" disabled>
                      Choose a time
                    </option>
                    {Object.entries(purchaseTimings).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <p>
                  If your timing depends on the price and terms, that stays
                  private. It does not contact your landlord, share your
                  answers, or authorise an introduction.
                </p>
              </>
            )}
            {!profile && (
              <>
                <label className="entry">
                  First name
                  <input
                    name="firstName"
                    required
                    maxLength={80}
                    pattern=".*\S.*"
                  />
                </label>
                <label className="entry">
                  Email address
                  <input
                    name="email"
                    type="email"
                    required
                    maxLength={254}
                    placeholder="maya@example.com"
                  />
                </label>
                <p>
                  {helpOnly
                    ? 'Verify your email to manage this help request. You can add a purchase interest later if you want to.'
                    : 'Verify your email to manage this interest and choose whether to receive opportunity alerts.'}
                </p>
                <label className="answer">
                  <input type="checkbox" required name="adult" />I am 18 or over
                </label>
                <label className="answer">
                  <input type="checkbox" required name="privacy" />I accept the{' '}
                  <Link href="/privacy" target="_blank">
                    privacy notice (opens in a new tab)
                  </Link>
                </label>
                <label className="answer">
                  <input type="checkbox" name="marketing" />I would like
                  marketing emails from Stay &amp; Own (optional)
                </label>
              </>
            )}
            <Challenge
              action={profile ? 'change' : 'renter'}
              key={attempt}
              onChange={setChallenge}
            />
            {message && <p role="alert">{message}</p>}
            <button disabled={busy}>
              {helpOnly ? 'Save my help request' : 'Save my interest'}
            </button>
          </form>
        </>
      )}
    </article>
  );
}
