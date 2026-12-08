'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { labels, type Offer } from '@stay-own/shared/landlord';
import { Challenge } from '../renter/challenge';
import { TermsForm } from './terms';
async function fetchOffers(): Promise<Offer[]> {
  const res = await fetch('/api/offers', { cache: 'no-store' });
  if (res.status === 401 || res.status === 404) return [];
  if (!res.ok) throw Error();
  return res.json();
}
export default function Page() {
  const [offers, setOffers] = useState<Offer[]>(),
    [selected, choose] = useState(''),
    [email, setEmail] = useState(''),
    [challenge, setChallenge] = useState(''),
    [message, setMessage] = useState(''),
    [attempt, retry] = useState(0),
    [busy, setBusy] = useState(false);
  async function load() {
    setOffers(await fetchOffers());
  }
  useEffect(() => {
    let current = true;
    fetchOffers()
      .then((rows) => {
        if (current) setOffers(rows);
      })
      .catch(() => {
        if (current) {
          setOffers([]);
          setMessage('We could not load your property. Try a fresh link.');
        }
      });
    return () => {
      current = false;
    };
  }, []);
  async function requestLink(e: React.FormEvent) {
    e.preventDefault();
    if (!email.toLowerCase().trim().endsWith('@example.com')) {
      setMessage('Use a made-up address ending in @example.com.');
      return;
    }
    if (!challenge) {
      setMessage('Complete the security check first.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, challenge }),
      });
      if (res.status !== 202) throw Error();
      setMessage('Check your email for the link. It lasts 30 minutes.');
    } catch {
      setMessage('We could not request the link. Please try again.');
    } finally {
      setBusy(false);
      setChallenge('');
      retry((n) => n + 1);
    }
  }
  const active = offers?.find((o) => o.id === selected) ?? offers?.[0];
  return (
    <article className="article journey">
      <h1>Manage your details</h1>
      {offers === undefined ? (
        <p role="status">Loading…</p>
      ) : active ? (
        <>
          <label className="entry">
            Property and route
            <select value={active.id} onChange={(e) => choose(e.target.value)}>
              {offers?.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.property} · {o.rank}. {labels[o.route]}
                </option>
              ))}
            </select>
          </label>
          <TermsForm key={active.id} offer={active} onSaved={load} />
        </>
      ) : (
        <>
          <p>
            Request a fresh link to your landlord terms. Use made-up details
            only. Renter editing and withdrawal will open in a later preview.
          </p>
          <form onSubmit={requestLink}>
            <label className="entry">
              Email address
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <Challenge action="access" onChange={setChallenge} key={attempt} />
            <button disabled={busy}>Request a link</button>
          </form>
        </>
      )}
      {message && <p role="status">{message}</p>}
      <p>
        <Link href="/">Back to home</Link>
      </p>
    </article>
  );
}
