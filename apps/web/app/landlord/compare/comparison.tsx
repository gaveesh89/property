'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  example,
  keep,
  sell,
  type Assumptions,
} from '@stay-own/shared/landlord-comparison';

const gbp = new Intl.NumberFormat('en-GB', {
  style: 'currency',
  currency: 'GBP',
  maximumFractionDigits: 0,
});
const money = (n: number) => gbp.format(n);
type NumericKey = Exclude<keyof Assumptions, 'repayment'>;
type Field = [NumericKey, string, number?, number?, boolean?];
const primary: Field[] = [
  ['value', 'Comparison value (£)', 1],
  ['marketLow', 'Open-market price, low (£)', 1],
  ['marketHigh', 'Open-market price, high (£)', 1],
];
const letting: Field[] = [
  ['rent', 'Monthly rent when let (£)'],
  ['expenses', 'Monthly running costs (£)'],
  ['voids', 'Rent lost to voids (%)', 0, 100],
  ['growth', 'Annual property price change (%)', -99, 100],
  ['exitFees', 'Selling costs at the end of the holding period (£)'],
];
const mortgage: Field[] = [
  ['debt', 'Outstanding mortgage (£)'],
  ['mortgageRate', 'Annual mortgage rate (%)', 0, 100],
  ['mortgageYears', 'Remaining repayment term (years)', 1, 50, true],
];
const sale: Field[] = [
  ['tenantMonths', 'Months to tenant sale', 0, 120, true],
  ['tenantFees', 'Tenant-sale costs (£)'],
  ['tenantCarrying', 'Extra monthly costs until the tenant sale (£)'],
  ['marketCarrying', 'Extra monthly costs until the open-market sale (£)'],
  ['marketMonths', 'Months to open-market sale', 0, 120, true],
  ['marketFees', 'Open-market selling costs (£)'],
  ['marketVoids', 'Rent lost while marketing (%)', 0, 100],
  ['earlyCharge', 'Early repayment charge on either sale (£)'],
];
const returns: Field[] = [
  ['yieldRate', 'Initial annual investment return (%)', 0, 100],
  ['yieldYears', 'Initial rate term (years)', 1, 10, true],
  ['renewalRate', 'Annual return after that term (%)', 0, 100],
];
const taxes: Field[] = [
  ['rentalTax', 'Annual estimated tax on letting (£)'],
  ['disposalTax', 'Estimated tax per disposal (£)'],
  ['investmentTax', 'Estimated tax on investment income (%)', 0, 100],
];
const discount: Field = ['concession', 'Tenant concession (%)', 0, 100];
const fields = [
  ...primary,
  discount,
  ...letting,
  ...mortgage,
  ...sale,
  ...returns,
  ...taxes,
];
const seed = Object.fromEntries(
  fields.map(([k]) => [k, String(example[k] ?? '')])
) as Record<NumericKey, string>;
export type ProposalDraft = {
  route: 'sell' | 'sell_to_tenant';
  values: Record<string, string | number>;
};
type Props = {
  occupancy?: 'vacant' | 'tenanted';
  draftRoutes?: string[];
  onFinish?: (event: 'keep_private' | 'keep_letting') => void;
  onDraft?: (d: ProposalDraft) => void;
};

export function Comparison({
  occupancy,
  draftRoutes = [],
  onFinish,
  onDraft,
}: Props) {
  const [raw, setRaw] = useState(seed),
    [repayment, setRepayment] = useState(false),
    [demoOccupied, occupy] = useState(true),
    [finished, finish] = useState(false);
  const tenanted = occupancy ? occupancy === 'tenanted' : demoOccupied;
  useEffect(() => {
    function clear(e: PageTransitionEvent) {
      if (e.persisted) {
        setRaw(seed);
        setRepayment(false);
        occupy(true);
        finish(false);
      }
    }
    window.addEventListener('pageshow', clear);
    return () => window.removeEventListener('pageshow', clear);
  }, []);
  const a: Assumptions = { ...example, repayment };
  const errors: string[] = [];
  const visible = (k: NumericKey) =>
    (tenanted ||
      !['concession', 'tenantFees', 'tenantMonths', 'tenantCarrying'].includes(
        k
      )) &&
    (repayment || k !== 'mortgageYears');
  for (const [k, label, min = 0, max = 1e10, integer] of fields) {
    if (!visible(k)) continue;
    if (raw[k] === '' && taxes.some(([key]) => key === k)) continue;
    const n = Number(raw[k]);
    if (
      raw[k].trim() === '' ||
      !Number.isFinite(n) ||
      n < min ||
      n > max ||
      (integer && !Number.isInteger(n))
    )
      errors.push(label);
    else a[k] = n;
  }
  if (a.marketHigh < a.marketLow)
    errors.push('Open-market high price must be at least the low price');
  function change(k: NumericKey, v: string) {
    setRaw((prev) => ({ ...prev, [k]: v }));
  }
  function controls(group: Field[]) {
    return (
      <div className="compare-fields">
        {group
          .filter(([k]) => visible(k))
          .map(([k, label, min = 0, max = 1e10, integer]) => (
            <label className="entry" key={k}>
              {label}
              <input
                type="number"
                min={min}
                max={max}
                step={integer ? 1 : 'any'}
                value={raw[k]}
                onChange={(e) => change(k, e.target.value)}
              />
            </label>
          ))}
      </div>
    );
  }
  const tenantPrice = a.value * (1 - a.concession / 100);
  const tenant = (m: number) => sell(a, 'tenant', tenantPrice, m);
  const market = (price: number, m: number) => sell(a, 'market', price, m);
  const tenantCompletion = Math.max(a.tenantMonths, 0);
  const marketCompletion = Math.max(a.marketMonths, 0);
  const range = (lo: number, hi: number) =>
    Math.round(lo) === Math.round(hi)
      ? money(lo)
      : money(Math.min(lo, hi)) + ' to ' + money(Math.max(lo, hi));
  const marketRow = (
    m: number,
    k: 'proceeds' | 'income' | 'interest' | 'wealth' | 'shortfall'
  ) => range(market(a.marketLow, m)[k], market(a.marketHigh, m)[k]);
  function row(label: string, hold: string, t: string, open: string) {
    return (
      <tr>
        <th scope="row">{label}</th>
        <td>{hold}</td>
        {tenanted && <td>{t}</td>}
        <td>{open}</td>
      </tr>
    );
  }
  if (finished)
    return (
      <section>
        <h2>Your comparison is closed</h2>
        <p>Your trial figures have been discarded.</p>
        <button onClick={() => finish(false)}>Start a fresh comparison</button>
      </section>
    );
  return (
    <section className="estimate landlord-compare">
      <p>
        Try made-up figures for one property. Your trial stays in this page
        until you close it.
      </p>
      {!occupancy && (
        <label className="entry">
          Example property
          <select
            value={tenanted ? 'tenanted' : 'vacant'}
            onChange={(e) => occupy(e.target.value === 'tenanted')}
          >
            <option value="tenanted">Tenanted home</option>
            <option value="vacant">Vacant home</option>
          </select>
        </label>
      )}
      {controls(primary)}
      {tenanted && (
        <>
          <div className="journey-actions">
            <button type="button" onClick={() => change('concession', '0')}>
              Try full price
            </button>
            <button type="button" onClick={() => change('concession', '10')}>
              Try a 10% concession
            </button>
          </div>
          {controls([discount])}
        </>
      )}
      <details>
        <summary>Rent, voids and running costs</summary>
        {controls(letting)}
        {!tenanted && (
          <p>
            Use the expected void percentage to allow for the time before a new
            tenant moves in.
          </p>
        )}
      </details>
      <details>
        <summary>Mortgage balance and repayments</summary>
        <label className="entry">
          Mortgage type
          <select
            value={repayment ? 'repayment' : 'interest'}
            onChange={(e) => setRepayment(e.target.value === 'repayment')}
          >
            <option value="interest">Interest only</option>
            <option value="repayment">Capital and interest</option>
          </select>
        </label>
        {controls(mortgage)}
      </details>
      <details>
        <summary>Sale timing and costs</summary>
        {controls(sale)}
        <p>
          Enter expected achieved prices at completion. Rent and carrying costs
          continue until the sale completes.
        </p>
      </details>
      <details>
        <summary>Investment return and renewal</summary>
        {controls(returns)}
      </details>
      <details>
        <summary>Optional tax estimates</summary>
        <p>
          Leave unknown amounts blank. Blank tax is excluded from the figures.
          Enter zero only when you want to model zero tax. The disposal estimate
          applies to all three sales, including an assumed sale at the end of
          the holding period.
        </p>
        {controls(taxes)}
      </details>
      {errors.length ? (
        <p role="status">
          Check these inputs to see a comparison: {errors.join(', ')}.
        </p>
      ) : (
        <>
          <h2>Your comparison</h2>
          <p>
            All choices start today. Income is available to spend. For the
            wealth figures, rent and investment income are retained as cash
            without further interest.
          </p>
          <p>
            {taxes.some(([k]) => a[k] === null)
              ? 'Tax is excluded from these figures because one or more tax amounts are unknown. These are not complete after-tax results.'
              : 'Includes your entered tax estimates.'}
          </p>
          <table>
            <caption>
              Estimated amounts in pounds
              {taxes.some(([k]) => a[k] === null)
                ? ', excluding unknown tax'
                : ''}
            </caption>
            <thead>
              <tr>
                <th scope="col">Measure</th>
                <th scope="col">Keep letting</th>
                {tenanted && <th scope="col">Tenant sale</th>}
                <th scope="col">Open market</th>
              </tr>
            </thead>
            <tbody>
              {row(
                'Sale price at completion',
                '—',
                money(tenantPrice),
                range(a.marketLow, a.marketHigh)
              )}
              {row(
                'Cash released at completion',
                '—',
                money(tenant(tenantCompletion).invested),
                range(
                  market(a.marketLow, marketCompletion).invested,
                  market(a.marketHigh, marketCompletion).invested
                )
              )}
              {row(
                'Extra cash needed at completion',
                '—',
                money(tenant(tenantCompletion).shortfall),
                range(
                  market(a.marketHigh, marketCompletion).shortfall,
                  market(a.marketLow, marketCompletion).shortfall
                )
              )}
              {row(
                'Year 1 investment income',
                '—',
                money(tenant(12).interest),
                marketRow(12, 'interest')
              )}
              {row(
                'Year 1 total spendable income',
                money(keep(a, 12).income),
                money(tenant(12).income),
                marketRow(12, 'income')
              )}
              {[5, 10].map((year) => (
                <tr key={year}>
                  <th scope="row">Year {year} end wealth</th>
                  <td>{money(keep(a, year * 12).wealth)}</td>
                  {tenanted && <td>{money(tenant(year * 12).wealth)}</td>}
                  <td>{marketRow(year * 12, 'wealth')}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            Cash released is the amount left after the mortgage and selling
            costs at the entered completion month. If a sale completes after
            year 1, the year 1 wealth figure still includes the property.
            End wealth includes remaining property equity or sale proceeds and
            retained cash. Mortgage principal repaid reduces the outstanding
            balance. An assumed investment return starts at completion and
            applies only to positive proceeds.
          </p>
          {onDraft && (
            <>
              {draftRoutes.includes('sell_to_tenant') && tenanted && (
                <button
                  onClick={() =>
                    onDraft({
                      route: 'sell_to_tenant',
                      values:
                        a.concession === 0
                          ? {
                              stance: 'intended_price',
                              indicativePrice: a.value,
                            }
                          : {
                              stance: 'offer',
                              unit: 'percentage',
                              value: a.concession,
                              figure: a.value,
                            },
                    })
                  }
                >
                  Draft tenant-sale terms from this scenario
                </button>
              )}
              {draftRoutes.includes('sell') && (
                <>
                  {tenanted && (
                    <button
                      onClick={() =>
                        onDraft({
                          route: 'sell',
                          values: {
                            indicativePrice:
                              Math.round(tenantPrice * 100) / 100,
                          },
                        })
                      }
                    >
                      Draft the tenant sale price
                    </button>
                  )}
                  <button
                    onClick={() =>
                      onDraft({
                        route: 'sell',
                        values: {
                          indicativePrice:
                            Math.round((a.marketLow + a.marketHigh) * 50) / 100,
                        },
                      })
                    }
                  >
                    Draft the open-market midpoint price
                  </button>
                </>
              )}
            </>
          )}
        </>
      )}
      <div className="journey-actions">
        <button
          onClick={() => {
            onFinish?.('keep_private');
            setRaw(seed);
            setRepayment(false);
            occupy(true);
            finish(true);
          }}
        >
          Keep this private and finish
        </button>
        {onFinish && (
          <button
            onClick={() => {
              onFinish('keep_letting');
              setRaw(seed);
              setRepayment(false);
              occupy(true);
              finish(true);
            }}
          >
            I plan to keep letting
          </button>
        )}
        {!onDraft && <Link href="/manage">Manage my proposed terms</Link>}
      </div>
    </section>
  );
}
