'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLayoutEffect, useRef, useState } from 'react';
import { shortLabels, summary, type Summary } from '@stay-own/shared/renter';
import { Challenge } from '../renter/challenge';

export default function Page() {
  const router = useRouter();
  const [owner, setOwner] = useState<{
    property: string;
    name?: string;
    outside: boolean;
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
          <Link href="/manage">Manage your property terms</Link>
        </>
      ) : result ? (
        <>
          <h1>Thanks, {result.firstName}.</h1>
          <p>
            You told us you&apos;d consider{' '}
            {result.routes.map((r) => shortLabels[r]).join(', ')}, starting with{' '}
            {shortLabels[result.firstChoice]}. Nothing has been sent to your
            landlord.
          </p>
          {result.outside && <p>We are not operating in your area yet.</p>}
          {result.routes.some((r) => r !== 'buy_current') && (
            <p>
              No home is available for this yet. We&apos;ve saved your
              preference and will contact you if that changes.
            </p>
          )}
          <p>Your interest stays private.</p>
          <Link href="/manage">Change or delete your details</Link>
          {result.routes.includes('buy_current') && (
            <p>
              <Link href="/manage">
                Ask Stay &amp; Own to help approach my landlord
              </Link>
            </p>
          )}
          {result.routes.includes('buy_current') && (
            <p>
              You can share this neutral link yourself:{' '}
              <Link href="/landlord">Landlord registration</Link>.
            </p>
          )}
          <p>
            <button disabled>Home Decision File · Coming later</button>
          </p>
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
