'use client';

import Link from 'next/link';
import { useEffect, useState, useRef } from 'react';
import { offerHandoff } from '../../../lib/comparison-session';
import { estimate, type BuyerStatus } from './model';

const pounds = new Intl.NumberFormat('en-GB', {
  style: 'currency',
  currency: 'GBP',
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
});
const money = (n: number) => pounds.format(Math.round(n * 100) / 100);
const defaults = {
  price: '500000',
  value: '500000',
  rent: '1800',
  deposit: '90000',
  rate: '5',
  term: '25',
  service: '',
  ground: '',
  insurance: '',
  growth: '3.5',
};
const reductions = [0, 5, 10];
export default function Estimate() {
  const [raw, setRaw] = useState(defaults);
  const [buyer, setBuyer] = useState<BuyerStatus>('unknown');
  const [percentage, setPercentage] = useState(false);
  const [finished, setFinished] = useState(false);
  const [sharing, setSharing] = useState(false);
  const session = useRef('');
  const sent = useRef(new Set<string>());
  const [selected, select] = useState<number | null>(null);
  function measure(
    event: 'starts' | 'completed' | 'full' | 'lower5' | 'lower10'
  ) {
    if (sent.current.has(event)) return;
    if (!session.current) session.current = crypto.randomUUID();
    sent.current.add(event);
    void fetch('/api/comparison', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'omit',
      referrerPolicy: 'same-origin',
      keepalive: true,
      body: JSON.stringify({ session: session.current, event }),
    }).catch(() => {});
  }
  function handoff() {
    offerHandoff(sent.current.has('completed') ? session.current : undefined);
  }
  useEffect(() => {
    if (!finished) measure('starts');
  }, [finished]);
  useEffect(() => {
    function resetOnReturn(event: PageTransitionEvent) {
      if (event.persisted) location.reload();
    }
    window.addEventListener('pageshow', resetOnReturn);
    return () => window.removeEventListener('pageshow', resetOnReturn);
  }, []);
  function finish() {
    session.current = '';
    sent.current.clear();
    select(null);
    offerHandoff();
    setRaw(defaults);
    setBuyer('unknown');
    setPercentage(false);
    setSharing(false);
    setFinished(true);
    window.scrollTo(0, 0);
  }
  const closed = finished ? (
    <article className="article journey">
      <h1>Your estimate is closed</h1>
      <p>Your figures have been cleared. Nobody has been contacted.</p>
      <button onClick={() => setFinished(false)}>
        Start a fresh estimate
      </button>{' '}
      <Link href="/renter">See all routes</Link>
    </article>
  ) : null;
  const errors: string[] = [];
  function field(
    key: keyof typeof defaults,
    label: string,
    min = 0,
    max = 10000000,
    optional = false
  ) {
    const value = raw[key];
    const step = key === 'term' ? 1 : 0.01;
    const invalid =
      !(optional && value === '') &&
      (value === '' ||
        Number(value) < min ||
        Number(value) > max ||
        !Number.isFinite(Number(value)) ||
        Math.abs(Number(value) / step - Math.round(Number(value) / step)) >
          0.000001);
    if (invalid) errors.push(label);
    return (
      <label className="entry">
        {label}
        <input
          type="number"
          autoComplete="off"
          inputMode={key === 'term' ? 'numeric' : 'decimal'}
          min={min}
          max={max}
          step={step}
          value={value}
          aria-invalid={invalid}
          onChange={(e) => setRaw({ ...raw, [key]: e.target.value })}
        />
        {invalid && (
          <span>
            Enter{' '}
            {step === 1
              ? 'a whole number'
              : 'a value with up to two decimal places'}{' '}
            from {min} to {max}.
          </span>
        )}
      </label>
    );
  }
  const basics = (
    <div className="renter-fields">
      {field('rent', 'Monthly rent (£)', 0, 100000)}
      {field('price', 'Purchase price (£)', 1)}
      {field('value', 'Estimated home value (£)', 1)}
      <label className="entry">
        Buyer status for stamp duty
        <select
          value={buyer}
          onChange={(e) => setBuyer(e.target.value as BuyerStatus)}
        >
          <option value="unknown">Not sure yet</option>
          <option value="first_time">First-time buyer</option>
          <option value="standard">Not a first-time buyer</option>
        </select>
      </label>
      <label className="entry">
        Deposit unit
        <select
          value={percentage ? 'percent' : 'cash'}
          onChange={(e) => {
            const next = e.target.value === 'percent';
            const value = Number(raw.deposit),
              price = Number(raw.price);
            const converted = next
              ? (value * 100) / price
              : (price * value) / 100;
            setRaw({
              ...raw,
              deposit:
                raw.deposit && price > 0 && Number.isFinite(converted)
                  ? String(Math.round(converted * 100) / 100)
                  : '',
            });
            setPercentage(next);
          }}
        >
          <option value="cash">Pounds (£)</option>
          <option value="percent">Percentage of price (%)</option>
        </select>
      </label>
      {field(
        'deposit',
        percentage ? 'Assumed deposit (%)' : 'Assumed deposit (£)',
        0,
        percentage ? 100 : Number(raw.price) || 10000000
      )}
      {field('rate', 'Annual mortgage rate (%)', 0, 30)}
      {field('term', 'Mortgage term (years)', 1, 50)}
    </div>
  );
  const extras = (
    <div className="renter-fields">
      {field('service', 'Service charge (£/month)', 0, 100000, true)}
      {field('ground', 'Ground rent (£/month)', 0, 100000, true)}
      {field('insurance', 'Buildings insurance (£/month)', 0, 100000, true)}
      {field('growth', 'Annual home price change (%)', -20, 20)}
    </div>
  );
  const input = {
    price: Number(raw.price),
    value: Number(raw.value),
    rent: Number(raw.rent),
    deposit: Number(raw.deposit),
    percentage,
    rate: Number(raw.rate),
    term: Number(raw.term),
    growth: Number(raw.growth),
    extras: Number(raw.service) + Number(raw.ground) + Number(raw.insurance),
    buyer,
  };
  const scenarios = errors.length
    ? []
    : reductions.map((d) => estimate(input, d));
  const fullPrice = scenarios[0];
  const personalised =
    !finished &&
    !!fullPrice &&
    (percentage ||
      buyer !== 'unknown' ||
      Object.entries(defaults).some(
        ([key, value]) => raw[key as keyof typeof defaults] !== value
      ));
  useEffect(() => {
    if (personalised) measure('completed');
  }, [personalised]);
  if (closed) return closed;
  type Result = NonNullable<ReturnType<typeof estimate>>;
  function row(
    label: string,
    read: (r: Result) => number | null,
    emphasis = false
  ) {
    return (
      <tr key={label} className={emphasis ? 'result-total' : ''}>
        <th scope="row">{label}</th>
        {scenarios.map((r, i) => {
          const amount = r ? read(r) : null;
          return <td key={i}>{amount === null ? '—' : money(amount)}</td>;
        })}
      </tr>
    );
  }
  const head = (
    <thead>
      <tr>
        <th scope="col">Purchase scenario</th>
        <th scope="col">Full price</th>
        <th scope="col">5% lower</th>
        <th scope="col">10% lower</th>
      </tr>
    </thead>
  );
  const missing = [
    'service charge',
    'ground rent',
    'buildings insurance',
  ].filter((_, i) => [raw.service, raw.ground, raw.insurance][i] === '');
  return (
    <article className="article journey estimate renter-cost">
      <Link href="/renter?route=current" className="back">
        ← Buying the home I rent
      </Link>
      <h1>What might buying this home cost me?</h1>
      <p>
        Try a private comparison with made-up figures. The pilot example assumes
        a purchase price and estimated value of £500,000. A lower purchase price
        does not automatically mean the home is worth less. Change the figures
        to explore another example.
      </p>
      {fullPrice && (
        <section
          className="cost-snapshot"
          aria-label="Full price estimate"
          aria-live="polite"
        >
          <strong>At full price</strong>
          <div>
            {fullPrice.upfront === null
              ? 'Stamp duty needs buyer status'
              : money(fullPrice.upfront) + ' upfront'}
          </div>
          <div>{money(fullPrice.monthly)} a month</div>
          <span>
            {Math.abs(fullPrice.monthly - input.rent) < 0.005
              ? 'The same as rent'
              : money(Math.abs(fullPrice.monthly - input.rent)) +
                (fullPrice.monthly > input.rent ? ' more' : ' less') +
                ' per month than rent'}
          </span>
          {!!missing.length && <small>Excludes {missing.join(', ')}.</small>}
          <a href="#comparison">Compare all three prices ↓</a>
        </section>
      )}
      {basics}
      <details>
        <summary>Property costs and future price changes</summary>
        {extras}
      </details>
      {errors.length > 0 ? (
        <p role="alert">Check your entries for {errors.join(', ')}.</p>
      ) : (
        <>
          <h2 id="comparison">Renting and buying side by side</h2>
          <p>
            The two lower prices are hypothetical purchase prices. Estimated
            value stays at the figure you entered. Each uses{' '}
            {percentage
              ? 'the same deposit percentage'
              : 'the same cash deposit'}
            . The model gives no deposit credit for a price reduction. Later
            figures grow from the estimated value, not from a lower purchase
            price.
            {buyer === 'unknown'
              ? ' Stamp duty and cash needed upfront stay blank until you choose a buyer status.'
              : ''}
          </p>
          {scenarios.includes(null) && (
            <p role="status">
              The cash deposit exceeds a lower price. Reduce it to see that
              scenario.
            </p>
          )}
          <div className="scenario-pick" aria-label="Highlight a price">
            {['Full price', '5% lower', '10% lower'].map((label, i) => (
              <button
                key={i}
                type="button"
                aria-pressed={selected === i}
                disabled={!scenarios[i]}
                onClick={() => {
                  select(i);
                  measure(i === 0 ? 'full' : i === 1 ? 'lower5' : 'lower10');
                }}
              >
                {label}
              </button>
            ))}
          </div>
          {selected !== null && scenarios[selected] && (
            <p role="status">
              At {money(scenarios[selected].price)} ·{' '}
              {scenarios[selected].upfront === null
                ? 'stamp duty needs buyer status'
                : money(scenarios[selected].upfront) + ' upfront'}{' '}
              · {money(scenarios[selected].monthly)} a month
            </p>
          )}
          <table aria-label="Upfront and monthly comparison">
            {head}
            <tbody>
              {row('Purchase price', (r) => r.price)}
              {row('Estimated home value', (r) => r.value)}
              {row('Cash needed upfront', (r) => r.upfront, true)}
              {row('Deposit', (r) => r.deposit)}
              {row('Illustrative stamp duty', (r) => r.duty)}
              {row('Other purchase fees', (r) => r.fees)}
              {row('Monthly ownership', (r) => r.monthly, true)}
              {row('Monthly rent', () => input.rent)}
              {row(
                'Monthly difference vs rent',
                (r) => r.monthly - input.rent,
                true
              )}
              {row('Mortgage payment', (r) => r.payment)}
              {row('Of which reduces debt', (r) => r.principal)}
              {row('Of which is interest', (r) => r.interest)}
              {row('Upkeep', (r) => r.upkeep)}
              {row('Other property costs', () => input.extras)}
            </tbody>
          </table>
          <p>
            Positive differences mean buying takes more cash each month. The
            full mortgage payment leaves your account. Only the principal
            reduces your debt.
          </p>
          <p>
            {missing.length
              ? 'Excluded until entered: ' + missing.join(', ') + '. '
              : ''}
            Council tax and utilities are excluded on both sides.
          </p>
          {[5, 10].map((year, index) => (
            <details key={year}>
              <summary>After {year} years</summary>
              <table
                aria-label={'Illustrative position after ' + year + ' years'}
              >
                {head}
                <tbody>
                  {row(
                    'Mortgage principal repaid',
                    (r) => r.years[index].repaid
                  )}
                  {row('Mortgage remaining', (r) => r.years[index].balance)}
                  {row(
                    'Later modelled resale',
                    (r) => r.years[index].resale
                  )}
                  {row(
                    'Value change from estimated value',
                    (r) => r.years[index].growth
                  )}
                  {row(
                    'Equity after selling fees',
                    (r) => r.years[index].equity
                  )}
                  {row(
                    'Return on upfront cash if renting',
                    (r) => r.years[index].gain
                  )}
                  {row('Net cost of owning', (r) => r.years[index].owning)}
                  {row('Net cost of renting', (r) => r.years[index].renting)}
                  {row(
                    'Buying advantage with monthly savings invested',
                    (r) => r.years[index].adjustedDifference,
                    true
                  )}
                </tbody>
              </table>
              <p>
                Net costs include sale expenses and price changes for owners,
                and gains on invested upfront cash for renters. The last row
                also invests each month’s spare cash on whichever side pays
                less. A negative figure favours renting.
              </p>
            </details>
          ))}
          <details>
            <summary>Where the figures come from</summary>
            <p>
              Home Decision File 0.1, November 2026 pilot assumptions. Stamp
              duty uses current English rates for a single home. First-time
              buyer relief applies only if you choose that status and the
              purchase price is £500,000 or less. Higher rates for additional
              properties and the non-resident surcharge are excluded. Purchase
              fees cover legal work (£1,509), survey (£590), moving (£543) and
              mortgage arrangement (£1,000 if borrowing). Selling costs are
              1.42% plus £929. Annual upkeep is 0.5% of estimated home value.
            </p>
            <p>
              The repayment rate stays fixed. Rent rises 3.3% a year, other property costs rise 2%
              and investments earn an illustrative 4.65%. Change the mortgage
              rate or price growth above to see how sensitive the results are.
            </p>
          </details>
        </>
      )}
      <h2>What would you like to do?</h2>
      <p>
        Leaving clears the figures. Registering your interest keeps your
        landlord out of the conversation until you ask us to involve them.
      </p>
      <Link
        className="renter-choice"
        onClick={handoff}
        href="/renter?route=buy_current&from=comparison"
      >
        <strong>Register my interest in buying this home</strong>
        <span aria-hidden="true">→</span>
      </Link>
      <div className="journey-actions">
        <button onClick={finish}>Finish privately</button>
        <button
          type="button"
          onClick={() => {
            setSharing(true);
          }}
        >
          Share a landlord sign-up link myself
        </button>
      </div>
      {sharing && (
        <p>
          Copy this neutral link to share yourself:{' '}
          <Link href="/landlord">{location.origin}/landlord</Link>
        </p>
      )}
      <p>
        <Link
          onClick={handoff}
          href="/renter?route=buy_current&from=comparison&next=checks"
        >
          Keep me informed about this home
        </Link>{' '}
        ·{' '}
        <Link
          onClick={handoff}
          href="/renter?route=buy_current&from=comparison&next=help"
        >
          Get help
        </Link>
      </p>
      <p>
        Already registered? <Link href="/manage">Manage my private check</Link>{' '}
        or <Link href="/manage#renter-help">ask for help</Link>.
      </p>
    </article>
  );
}
