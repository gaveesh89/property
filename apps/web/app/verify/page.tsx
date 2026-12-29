'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLayoutEffect, useRef, useState } from 'react';
import { shortLabels, summary, type Summary } from '@stay-own/shared/renter';
import type { Renter } from '@stay-own/shared/renter';
import { Receipt, type Kind } from '../renter/search';
import { RenterJourney } from '../renter/journey';
import { RouteActions } from '../renter/route-actions';
import { Challenge } from '../renter/challenge';

export default function Page() {
  const router = useRouter();
  const [owner, setOwner] = useState<{
    property: string;
    name?: string;
    outside: boolean;
  }>();
  const [search, setSearch] = useState<{
    kind: Kind;
    firstName: string;
    saved?: Renter;
    draft?: Pick<Renter, Kind>;
    existing: boolean;
  }>();
  const [result, setResult] = useState<Summary>();
  const [challenge, setChallenge] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const linkProof = useRef('');
  useLayoutEffect(() => {
    if (location.hash) {
      linkProof.current = location.hash.slice(1);
      history.replaceState(null, '', '/verify');
    }
  }, []);
  async function confirm() {
    setBusy(true);
    try {
      const response = await fetch('/api/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ proof: linkProof.current, challenge }),
      });
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (
        data.requestedSearch === 'new_build' ||
        data.requestedSearch === 'rent_to_buy'
      ) {
        const kind = data.requestedSearch;
        setChallenge('');
        const entry = {
          kind,
          firstName: data.firstName,
          existing: data.existing,
        };
        if (data.searchDraft) {
          setSearch({ ...entry, draft: data.searchDraft });
          return;
        }
        setSearch(entry);
        const r = await fetch('/api/profile', { cache: 'no-store' }).catch(
          () => null
        );
        if (r?.ok) {
          const account = await r.json();
          if (account.renter?.[kind])
            setSearch({ ...entry, saved: account.renter });
        }
        return;
      }
      if (data.addPurchase) {
        router.replace(
          '/renter?route=buy_current' + (data.next ? '&next=' + data.next : '')
        );
        return;
      }
      if (data.helpOnly) {
        router.replace('/manage#renter-help');
        return;
      }
      if (data.routes?.includes('buy_current') && data.next) {
        router.replace(
          data.next === 'checks' ? '/manage#checks' : '/manage#renter-help'
        );
        return;
      }
      if (data.role === 'management') {
        router.replace('/manage');
        return;
      }
      if (data.role === 'landlord') setOwner(data);
      else setResult(summary.parse(data));
      history.replaceState(null, '', '/verify');
    } catch {
      setMessage(
        'We could not verify this link. Check the email or start again for a fresh link.'
      );
      setChallenge('');
      setAttempt((a) => a + 1);
    } finally {
      setBusy(false);
    }
  }
  if (search?.draft)
    return <RenterJourney start={search.kind} draft={search.draft} />;
  if (search)
    return (
      <article className="article journey">
        <h1>Thanks, {search.firstName}.</h1>
        {search.saved ? (
          <Receipt
            search={search.saved}
            kind={search.kind}
            existing={search.existing}
          />
        ) : (
          <p>
            Email verified.{' '}
            <Link href="/manage">View your saved preferences</Link>
          </p>
        )}
      </article>
    );
  return (
    <article className="article">
      {owner ? (
        <>
          <h1>
            {owner.property ? 'Property registered' : 'Manage your property'}
          </h1>
          {owner.property && (
            <p>
              Thanks, {owner.name}. We&apos;ve saved {owner.property} and the
              routes you&apos;d consider. Next, add your proposed terms or ask
              for help with them.
            </p>
          )}
          {owner.outside && <p>We are not operating in your area yet.</p>}
          <p>
            <Link href="/manage#compare">
              Compare keeping and selling this property
            </Link>
          </p>
          <p>
            <Link href="/manage">I know my terms</Link>
          </p>
          <Link href="/">Come back later</Link>
        </>
      ) : result?.routes.includes('buy_current') ? (
        <>
          <h1>Your interest is saved.</h1>
          <p>
            {result.existing
              ? 'Your existing registration is available to review. '
              : ''}
            Your landlord hasn’t been contacted. You can update or withdraw your
            interest whenever you like.
          </p>
          <h2>What if your landlord decides to sell?</h2>
          <p>
            We can privately check for proposals authorised through Stay &amp;
            Own now and in the future. The pilot simulates alerts.
          </p>
          <Link className="renter-choice" href="/manage#checks">
            <strong>Keep me informed about this home</strong>
            <span aria-hidden="true">→</span>
          </Link>
          <p>
            <Link href="/">I’m happy to leave it here</Link> ·{' '}
            <Link href="/manage">View my dashboard</Link>
          </p>
          <p>
            <Link href="/manage#interest">
              What matters to me and my purchase timing
            </Link>
          </p>
          <Link href="/manage#renter-help">
            Get help starting a conversation
          </Link>
        </>
      ) : result?.helpOnly ? (
        <>
          <h1>Thanks, {result.firstName}.</h1>
          <p>
            We&apos;ve saved your request for help. This is not a purchase
            interest. Nothing has been sent to your landlord.
          </p>
          <p>
            <Link href="/manage#renter-help">View my help request</Link>
          </p>
          <Link href="/manage">Change or delete your details</Link>
        </>
      ) : result && result.firstChoice ? (
        <>
          <h1>Thanks, {result.firstName}.</h1>
          <p>
            You told us you&apos;d consider{' '}
            {result.routes.map((r) => shortLabels[r]).join(', ')}, starting with{' '}
            {shortLabels[result.firstChoice]}. Nothing has been sent to your
            landlord.
          </p>
          {result.outside && <p>We are not operating in your area yet.</p>}
          <p>
            <Link href="/manage">View my dashboard</Link>
          </p>
          <RouteActions first={result.firstChoice} routes={result.routes} />
          <Link href="/manage">Change or delete your details</Link>
        </>
      ) : (
        <>
          <h1>Verify your email</h1>
          <p>Select the button to confirm your email address.</p>
          <Challenge action="verify" onChange={setChallenge} key={attempt} />
          <button onClick={confirm} disabled={busy || !challenge}>
            Verify my email
          </button>
          {message && (
            <p role="alert">
              {message} <Link href="/renter">Start again</Link>
            </p>
          )}
        </>
      )}
    </article>
  );
}
