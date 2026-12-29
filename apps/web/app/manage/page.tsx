'use client';
import { LocalInbox, useLocalInbox } from '../local-inbox';
import { useState, useEffect } from 'react';
import { recordUsage } from '../../lib/decision-usage';
import Link from 'next/link';
import { labels, type Offer } from '@stay-own/shared/landlord';
import { Challenge } from '../renter/challenge';
import { Account, type ManagedProfile } from './account';
import { Comparison, type ProposalDraft } from '../landlord/compare/comparison';
import { TermsForm } from './terms';
async function fetchOffers(): Promise<Offer[]> {
  const res = await fetch('/api/offers', { cache: 'no-store' });
  if (res.status === 401 || res.status === 404) return [];
  if (!res.ok) throw Error();
  return res.json();
}
async function fetchProfile(): Promise<ManagedProfile | null> {
  const r = await fetch('/api/profile', { cache: 'no-store' });
  if (r.status === 401 || r.status === 404) return null;
  if (!r.ok) throw Error();
  return r.json();
}
export default function Page() {
  const inbox = useLocalInbox();
  const [profile, setProfile] = useState<ManagedProfile | null>(null),
    [scope, setScope] = useState('renter');
  const [comparing, setComparing] = useState(false);
  const [draft, setDraft] = useState<ProposalDraft>();
  const [offers, setOffers] = useState<Offer[]>(),
    [selected, choose] = useState(''),
    [email, setEmail] = useState(''),
    [challenge, setChallenge] = useState(''),
    [message, setMessage] = useState(''),
    [attempt, retry] = useState(0),
    [busy, setBusy] = useState(false);
  async function load() {
    const [rows, p] = await Promise.all([fetchOffers(), fetchProfile()]);
    setOffers(rows);
    setProfile(p);
  }
  useEffect(() => {
    let current = true;
    Promise.all([fetchOffers(), fetchProfile()])
      .then(([rows, p]) => {
        if (current) {
          setComparing(location.hash === '#compare');
          setOffers(rows);
          setProfile(p);
        }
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
  const loadedScope = profile?.scope;
  useEffect(() => {
    if (
      loadedScope &&
      ['#interest', '#checks', '#renter-help'].includes(location.hash)
    )
      document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, [loadedScope]);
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
        body: JSON.stringify({ email, challenge, scope }),
      });
      if (res.status !== 202) throw Error();
      if (await inbox.receive(res)) return;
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
  const propertyId = active?.property_id;
  useEffect(() => {
    if (propertyId)
      recordUsage({
        role: 'landlord',
        property: propertyId,
        event: comparing ? 'compare' : 'direct',
      });
  }, [propertyId, comparing]);
  if (inbox.letter) return <LocalInbox letter={inbox.letter} access />;
  return (
    <article className="article journey">
      {profile?.scope === 'renter' && profile.status === 'active' ? (
        <>
          <p className="status">Private dashboard · Simulated pilot</p>
          <h1>My homeownership journey</h1>
          <p>
            Welcome back, {profile.renter?.firstName ?? profile.firstName}. You
            decide what happens next.
          </p>
        </>
      ) : (
        <h1>Manage your details</h1>
      )}
      {offers === undefined ? (
        <p role="status">Loading…</p>
      ) : active ? (
        <>
          <label className="entry">
            Property and route
            <select
              value={active.id}
              onChange={(e) => {
                choose(e.target.value);
                setDraft(undefined);
              }}
            >
              {offers?.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.property} · {o.rank}. {labels[o.route]}
                </option>
              ))}
            </select>
          </label>
          <button
            onClick={() => {
              setComparing(!comparing);
              setDraft(undefined);
            }}
          >
            {comparing
              ? 'I know my terms'
              : 'Compare keeping and selling this property'}
          </button>
          {comparing ? (
            <Comparison
              key={active.property_id}
              occupancy={active.occupancy}
              draftRoutes={offers
                .filter((o) => o.property_id === active.property_id)
                .map((o) => o.route)}
              onFinish={(event) =>
                recordUsage({
                  role: 'landlord',
                  property: active.property_id,
                  event,
                })
              }
              onDraft={(proposal) => {
                recordUsage({
                  role: 'landlord',
                  property: active.property_id,
                  event: 'draft',
                });
                const target = offers.find(
                  (o) =>
                    o.property_id === active.property_id &&
                    o.route === proposal.route
                );
                if (target) {
                  choose(target.id);
                  setDraft(proposal);
                  setComparing(false);
                }
              }}
            />
          ) : (
            <TermsForm
              key={active.id}
              offer={active}
              draft={draft?.values}
              onSaved={load}
            />
          )}
        </>
      ) : profile ? null : (
        <>
          <p>
            Request a fresh link to view, change or delete your details. Use
            made-up details only.
          </p>
          <form onSubmit={requestLink}>
            <label className="entry">
              Which registration would you like to manage?
              <select value={scope} onChange={(e) => setScope(e.target.value)}>
                <option value="renter">Renter</option>
                <option value="landlord">Landlord</option>
              </select>
            </label>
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
      {profile && (
        <Account
          key={active?.property_id ?? profile.scope}
          profile={profile}
          offers={offers ?? []}
          active={active}
          reload={load}
          closed={(text) => {
            setProfile(null);
            setOffers([]);
            setMessage(text);
          }}
        />
      )}
      {message && <p role="status">{message}</p>}
      <p>
        <Link href="/">Back to home</Link>
      </p>
    </article>
  );
}
