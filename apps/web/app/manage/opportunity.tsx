'use client';
import { useState } from 'react';
import type { Change } from '@stay-own/shared/manage';
import { terms } from '@stay-own/shared/landlord';
import { timings } from '@stay-own/shared/renter';
import { estimate } from '../renter/estimate/model';

export interface Notice {
  review_id: string;
  answered: number | null;
  version: number | null;
  terms: string | null;
  programme_start: string | null;
  opened: number | null;
  delivered: number;
  response: 'discuss' | 'question' | null;
}
const money = (n: number) =>
  n.toLocaleString('en-GB', {
    style: 'currency',
    currency: 'GBP',
    maximumFractionDigits: 2,
  });
function Comparison({ price }: { price?: number }) {
  const [rent, setRent] = useState('1800');
  const [value, setValue] = useState('');
  const [cash, setCash] = useState('10');
  const [rate, setRate] = useState('5');
  const [buyer, setBuyer] = useState<'unknown' | 'first_time' | 'standard'>(
    'unknown'
  );
  const amount = price ?? Number(value);
  const result =
    amount > 0 &&
    cash &&
    rate &&
    rent &&
    +rent >= 0 &&
    +cash >= 0 &&
    +cash <= 100 &&
    +rate >= 0 &&
    +rate <= 25
      ? estimate(
          {
            price: amount,
            value: amount,
            deposit: +cash,
            percentage: true,
            rate: +rate,
            term: 25,
            rent: +rent,
            growth: 0,
            extras: 0,
            buyer,
          },
          0
        )
      : null;
  return (
    <details>
      <summary>Compare these terms privately</summary>
      <p>
        Illustrative 25-year repayment example. No figures are saved. Use
        fictional values only.
      </p>
      {price === undefined && (
        <label className="entry">
          Assumed price (£) · the owner hasn’t provided a fixed amount
          <input
            type="number"
            min="1"
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </label>
      )}
      <label className="entry">
        Monthly rent (£)
        <input
          type="number"
          value={rent}
          onChange={(e) => setRent(e.target.value)}
        />
      </label>
      <label className="entry">
        Illustrative deposit (%)
        <input
          type="number"
          value={cash}
          onChange={(e) => setCash(e.target.value)}
        />
      </label>
      <label className="entry">
        Annual interest (%)
        <input
          type="number"
          value={rate}
          onChange={(e) => setRate(e.target.value)}
        />
      </label>
      <label className="entry">
        Buyer status for stamp duty
        <select
          value={buyer}
          onChange={(e) =>
            setBuyer(e.target.value as 'unknown' | 'first_time' | 'standard')
          }
        >
          <option value="unknown">Not sure yet</option>
          <option value="first_time">First-time buyer</option>
          <option value="standard">Not a first-time buyer</option>
        </select>
      </label>
      {result ? (
        <p>
          At {money(amount)}, estimated upfront cash is{' '}
          {result.upfront === null
            ? 'not shown until buyer status is chosen'
            : money(result.upfront)}
          . Monthly ownership costs are {money(result.monthly)}, including{' '}
          {money(result.payment)} mortgage repayment and estimated upkeep.
          That’s {money(Math.abs(result.monthly - Number(rent)))}{' '}
          {result.monthly >= +rent ? 'more' : 'less'} than rent. Insurance,
          service charges and ground rent are excluded. No automatic deposit
          credit is assumed.
        </p>
      ) : (
        <p>Check the price, rent, deposit and rate to see a comparison.</p>
      )}
    </details>
  );
}
function Proposal({ item }: { item: Notice }) {
  const parsed = terms.safeParse(JSON.parse(item.terms!));
  if (!parsed.success) return <p>These terms need clarification.</p>;
  const t = parsed.data;
  const c = t.route === 'sell_to_tenant' ? t.concession : null;
  const offer = c?.stance === 'offer' ? c : null;
  const price =
    t.route === 'sell'
      ? t.indicativePrice
      : c?.stance === 'intended_price'
        ? c.indicativePrice
        : offer
          ? offer.figure -
            (offer.unit === 'amount'
              ? offer.value
              : (offer.figure * offer.value) / 100)
          : undefined;
  const window =
    t.route === 'sell'
      ? t.window
      : c?.stance === 'intended_price'
        ? c.window
        : null;
  return (
    <>
      <p>Simulated owner proposal · version {item.version}</p>
      {t.route === 'later_purchase' ? (
        <>
          <p>
            {t.sale === 'decides_later'
              ? 'The owner will decide later.'
              : 'The owner intends to sell if the conditions are met.'}{' '}
            {t.price === 'valuation_at_time'
              ? 'The price depends on a valuation at the time.'
              : t.price === 'agreed_now'
                ? 'The price is to be agreed now.'
                : 'The price is still open for discussion.'}
          </p>
          <p>
            Rent for {t.months} months.{' '}
            {t.prior === 'yes'
              ? 'Previous occupancy counts.'
              : 'Programme start · ' + item.programme_start + '.'}{' '}
            The decision window is {t.decisionMonths} months. No calendar
            deadline is specified.
          </p>
          <p>
            If you decline,{' '}
            {t.after === 'continue_renting'
              ? 'the proposal allows continued renting.'
              : 'the owner proposes discussing next steps.'}
          </p>
        </>
      ) : (
        <>
          <p>
            {offer ? 'Proposed price' : 'Indicative price'} ·{' '}
            {price === undefined ? 'To be agreed' : money(price)}. A sale
            depends on agreement with the owner.
          </p>
          {offer ? (
            <p>
              The owner proposes{' '}
              {offer.unit === 'amount' ? money(offer.value) : offer.value + '%'}{' '}
              off the {offer.basis.replaceAll('_', ' ')} of{' '}
              {money(offer.figure)}. To meet the terms,{' '}
              {offer.action.replaceAll('_', ' ')} by {offer.until}.
            </p>
          ) : (
            <p>
              Proposed sale window · {window ? timings[window] : 'Unspecified'}.
              No fixed deadline was provided.
            </p>
          )}
          <p>
            Declining closes this opportunity. The proposal does not specify any
            further consequences.
          </p>
        </>
      )}
      <Comparison price={price} />
    </>
  );
}
export function Opportunity({
  item,
  busy,
  change,
}: {
  item: Notice;
  busy: boolean;
  change: (data: Change) => Promise<void>;
}) {
  const review = item.review_id;
  return (
    <section className="panel">
      <h3>Private opportunity · simulation</h3>
      {!item.opened || !item.terms ? (
        <>
          <p>
            A proposal is ready for private review. Confirm you still rent this
            home and would consider buying it. This won’t renew checks or share
            your details.
          </p>
          <button
            disabled={busy}
            onClick={() =>
              change({
                kind: 'open_notice',
                review,
                resident: true,
                interested: true,
              })
            }
          >
            I still rent here and would consider buying
          </button>{' '}
          <button
            type="button"
            disabled={busy}
            onClick={() => change({ kind: 'cancel_check' })}
          >
            I’ve moved · stop checks for this home
          </button>
        </>
      ) : (
        <>
          <Proposal item={item} />
          {item.response === 'question' && (
            <p>
              {item.answered
                ? 'The founder has recorded a simulated reply.'
                : 'Your question request is waiting for team follow-up.'}{' '}
              You can still respond below.
            </p>
          )}
          {item.response === 'discuss' ? (
            <>
              <p>
                You want to discuss this proposal. Review what would be shared
                before deciding on an introduction.
              </p>
              <button
                disabled={busy}
                onClick={() => change({ kind: 'preview_permission', review })}
              >
                Review introduction permission
              </button>
            </>
          ) : (
            <>
              <p>
                Choose how to respond. This does not grant introduction
                permission.
              </p>
              {(['discuss', 'timing', 'question'] as const).map(
                (response, i) =>
                  item.response === response ? null : (
                    <button
                      key={response}
                      disabled={busy}
                      onClick={() =>
                        change({ kind: 'notice_response', review, response })
                      }
                    >
                      {
                        [
                          'Interested in discussing',
                          'Timing doesn’t work',
                          'Ask a question',
                        ][i]
                      }
                    </button>
                  )
              )}
            </>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              change({ kind: 'notice_response', review, response: 'decline' })
            }
          >
            Decline
          </button>
        </>
      )}
    </section>
  );
}
