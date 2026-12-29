'use client';
import { useState } from 'react';
import { terms, type Offer, type Edit } from '@stay-own/shared/landlord';
import { timings } from '@stay-own/shared/renter';
import { Challenge } from '../renter/challenge';

const yesNo = { yes: 'Yes', no: 'No' };
export function TermsForm({
  offer,
  onSaved,
  draft,
}: {
  offer: Offer;
  draft?: Record<string, string | number>;
  onSaved: () => Promise<void>;
}) {
  const saved = offer.terms;
  const old: Record<string, unknown> = {
    ...(saved?.route === 'sell_to_tenant' ? saved.concession : saved),
    ...draft,
  };
  const [stance, setStance] = useState(String(old.stance ?? '')),
    [sale, setSale] = useState(String(old.sale ?? ''));
  const [challenge, setChallenge] = useState(''),
    [message, setMessage] = useState(''),
    [attempt, setAttempt] = useState(0),
    [busy, setBusy] = useState(false);
  function select(
    name: string,
    label: string,
    options: Record<string, string>,
    change?: (v: string) => void
  ) {
    return (
      <label className="entry">
        {label}
        <select
          name={name}
          required
          defaultValue={String(old[name] ?? '')}
          onChange={(e) => change?.(e.target.value)}
        >
          <option value="">Choose</option>
          {Object.entries(options).map(([v, text]) => (
            <option key={v} value={v}>
              {text}
            </option>
          ))}
        </select>
      </label>
    );
  }
  function number(name: string, label: string, min: number, step: string) {
    return (
      <label className="entry">
        {label}
        <input
          required
          type="number"
          name={name}
          defaultValue={String(old[name] ?? '')}
          min={min}
          step={step}
        />
      </label>
    );
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage('');
    const help =
      ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement)?.value ===
      'help';
    let edit: Edit = { intent: 'help', offerId: offer.id };
    if (!help) {
      const data = new FormData(e.currentTarget);
      // The widget adds a hidden field. Its token travels separately as challenge.
      data.delete('cf-turnstile-response');
      const entries = Object.fromEntries(data.entries());
      const fields: Record<string, unknown> = { ...entries };
      for (const key of ['value', 'figure', 'months', 'decisionMonths'])
        if (key in fields) fields[key] = Number(fields[key]);
      if (fields.indicativePrice === '') delete fields.indicativePrice;
      else if ('indicativePrice' in fields)
        fields.indicativePrice = Number(fields.indicativePrice);
      const candidate =
        offer.route === 'sell_to_tenant'
          ? { route: offer.route, concession: fields }
          : { route: offer.route, ...fields };
      const parsed = terms.safeParse(candidate);
      if (!parsed.success) {
        setMessage('Check the figures and choices, then save again.');
        return;
      }
      edit = { offerId: offer.id, intent: 'save', terms: parsed.data };
    }
    if (!challenge) {
      setMessage('Complete the security check first.');
      return;
    }
    setBusy(true);
    try {
      const response = await fetch('/api/terms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ challenge, edit }),
      });
      if (!response.ok) throw Error();
      await onSaved();
      setMessage(
        help
          ? 'Your request for help has been saved.'
          : 'Your proposed terms have been saved.'
      );
    } catch {
      setMessage(
        'We could not save this. Your entries are still here. If your session expired, request a fresh link.'
      );
    } finally {
      setBusy(false);
      setChallenge('');
      setAttempt((n) => n + 1);
    }
  }
  return (
    <form onSubmit={submit}>
      <h2>Private proposal for team review</h2>
      {draft && (
        <p>
          Review the figures copied from your comparison. Select Save terms when
          you are ready.
        </p>
      )}
      {offer.route === 'sell' ? (
        <>
          <label className="entry">
            Indicative sale price (£, optional)
            <input
              name="indicativePrice"
              type="number"
              min="0.01"
              step="0.01"
              defaultValue={String(old.indicativePrice ?? '')}
            />
          </label>
          {select('window', 'When would you consider selling?', timings)}
          {offer.occupancy === 'tenanted' &&
            select(
              'sitting',
              'Would you consider your sitting tenant as buyer?',
              { ...yesNo, maybe: 'Maybe' }
            )}
        </>
      ) : offer.route === 'sell_to_tenant' ? (
        <>
          {select(
            'stance',
            'Would you consider a concession for your tenant?',
            {
              offer: 'I would offer a concession',
              open_to_discuss: 'I am open to discussing one',
              intended_price: 'I would seek my intended price',
            },
            setStance
          )}
          {stance === 'intended_price' && <>
            <label className="entry">Indicative full sale price (£, optional)<input name="indicativePrice" type="number" min="0.01" step="0.01" defaultValue={String(old.indicativePrice??'')}/></label>
            {select('window','When would you consider selling?',timings)}
          </>}
          {stance === 'offer' && (
            <>
              {select('unit', 'How would you express the concession?', {
                amount: 'Amount in pounds',
                percentage: 'Percentage',
              })}
              {number('value', 'Concession amount or percentage', 0.01, '0.01')}
              {select('basis', 'What is the concession measured against?', {
                independent_valuation: 'Independent valuation',
                asking_price: 'Asking price',
              })}
              {number('figure', 'Value used for comparison (£)', 0.01, '0.01')}
              <label className="entry">
                Available until
                <input
                  required
                  type="date"
                  name="until"
                  defaultValue={String(old.until ?? '')}
                />
              </label>
              {select(
                'action',
                'What would your tenant need to do by that date?',
                {
                  express_interest: 'Express interest',
                  agree_price: 'Agree a price',
                  complete_purchase: 'Complete the purchase',
                }
              )}
            </>
          )}
        </>
      ) : (
        <>
          {select('tenant', 'Who would you consider this for?', {
            ...(offer.occupancy === 'tenanted'
              ? { current: 'Current tenant' }
              : ({} as Record<string, string>)),
            future: 'Future tenant',
          })}
          {number(
            'months',
            'After how many months of renting could the tenant ask to buy?',
            0,
            '1'
          )}
          {select('prior', 'Does time already lived there count?', yesNo)}
          {number(
            'decisionMonths',
            'How many months would the tenant have to decide?',
            1,
            '1'
          )}
          {select('price', 'How would the price be set?', {
            valuation_at_time: 'Valuation at the time',
            agreed_now: 'Agreed now',
            to_discuss: 'To discuss',
          })}
          {select(
            'sale',
            'Would you intend to sell if the terms were met?',
            {
              intends_to_sell_if_terms_met:
                'I intend to sell if the terms are met',
              decides_later: 'I would decide later',
            },
            setSale
          )}
          {sale === 'decides_later' && (
            <p>Landlord willing to discuss a future sale</p>
          )}
          {select(
            'after',
            'If the tenant does not buy, what would you consider?',
            {
              continue_renting: 'Continue renting',
              discuss: 'Discuss the next step',
            }
          )}
        </>
      )}
      <Challenge action="terms" onChange={setChallenge} key={attempt} />
      <div className="journey-actions">
        <button disabled={busy}>Save terms</button>
        <button disabled={busy} formNoValidate value="help">
          I&apos;d like help working out the terms
        </button>
      </div>

      {message && <p role="status">{message}</p>}
    </form>
  );
}
