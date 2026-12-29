'use client';
import { LocalInbox, useLocalInbox } from '../local-inbox';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { Renter } from '@stay-own/shared/renter';
import type { Change } from '@stay-own/shared/manage';
import type { ManagedProfile } from '../manage/account';
import { SearchForm, Receipt, type Kind } from './search';

export function RenterJourney({
  start,
  draft,
}: {
  start: Kind;
  draft?: Pick<Renter, Kind>;
}) {
  const inbox = useLocalInbox();
  const router = useRouter();
  const [profile, load] = useState<ManagedProfile | null>();
  const [saved, receipt] = useState<Pick<Renter, Kind>>();
  const [busy, setBusy] = useState(false);
  const [challenge, token] = useState('');
  const [attempt, retry] = useState(0);
  const [error, tell] = useState('');
  useEffect(() => {
    let current = true;
    fetch('/api/profile', { cache: 'no-store' })
      .then(async (r) => (r.ok ? await r.json() : null))
      .then((data) => {
        if (current)
          load(
            data?.scope === 'renter' && data.status === 'active' ? data : null
          );
      })
      .catch(() => {
        if (current) load(null);
      });
    return () => {
      current = false;
    };
  }, []);
  async function submit(
    action: Extract<Change, { kind: 'save_search' }>,
    fields: FormData
  ) {
    if (busy) return;
    const email = String(fields.get('email')).trim().toLowerCase();
    if (!profile && !email.endsWith('@example.com'))
      return tell('Use a made-up email ending in @example.com.');
    if (!challenge) return tell('Complete the security check first.');
    setBusy(true);
    tell('');
    try {
      const res = await fetch(profile ? '/api/change' : '/api/renter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          profile
            ? { challenge, change: action }
            : {
                challenge,
                renter: {
                  firstChoice: start,
                  ...action.search,
                  firstName: String(fields.get('firstName')).trim(),
                  email,
                  adult: fields.has('adult'),
                  privacy: fields.has('privacy'),
                  marketing: fields.has('marketing'),
                },
              }
        ),
      });
      if (!res.ok) throw Error();
      if (profile) {
        receipt(action.search);
        window.scrollTo(0, 0);
      } else if (!(await inbox.receive(res))) router.push('/check-email');
    } catch {
      tell(
        'Your preferences could not be saved. Check your details or reopen your dashboard to try again.'
      );
      token('');
      retry((n) => n + 1);
    } finally {
      setBusy(false);
    }
  }
  if (inbox.letter) return <LocalInbox letter={inbox.letter} />;
  return (
    <article className="article journey">
      <Link className="back" href={profile ? '/manage' : '/renter'}>
        ← {profile ? 'Dashboard' : 'All routes'}
      </Link>
      <p className="status">Renter pilot · Use made-up details only</p>
      <h1>
        {start === 'rent_to_buy'
          ? 'Rent now, buy later'
          : 'Buy a new-build home'}
      </h1>
      {saved ? (
        <Receipt kind={start} search={saved} />
      ) : profile === undefined ? (
        <p role="status">Checking your registration…</p>
      ) : draft && !profile ? (
        <Link href="/manage">Sign in to add this interest</Link>
      ) : (
        <>
          {draft && (
            <p>
              You already have an account. Review this new interest before
              adding it. Your other preferences stay saved.
            </p>
          )}
          <SearchForm
            kind={start}
            draft={draft}
            renter={profile?.renter}
            register={!profile}
            id={profile?.interestIds?.[start]}
            busy={busy}
            onSave={submit}
            challenge={token}
            attempt={attempt}
          />
          {error && <p role="alert">{error}</p>}
        </>
      )}
    </article>
  );
}
