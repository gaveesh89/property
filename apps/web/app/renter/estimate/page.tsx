'use client';

import { recordUsage } from '../../../lib/decision-usage';
function measure(
  event: 'estimate' | 'finish_private' | 'share' | 'revisit' | 'ask_help'
) {
  if (location.hash === '#managed') recordUsage({ role: 'renter', event });
}
import Link from 'next/link';
import { useEffect, useState } from 'react';
import scenarios from './scenarios.json';

const pounds = new Intl.NumberFormat('en-GB', {
  style: 'currency',
  currency: 'GBP',
  maximumFractionDigits: 0,
});
const money = (value: number) => pounds.format(value);
type Scenario = (typeof scenarios)[number];

function Choice({
  label,
  values,
  value,
  update,
  format = String,
}: {
  label: string;
  values: number[];
  value: number;
  update: (v: number) => void;
  format?: (v: number) => string;
}) {
  return (
    <label className="entry">
      {label}
      <select value={value} onChange={(e) => update(Number(e.target.value))}>
        {values.map((n) => (
          <option key={n} value={n}>
            {format(n)}
          </option>
        ))}
      </select>
    </label>
  );
}

function Comparison({ full, trial }: { full: Scenario; trial: Scenario }) {
  const pairs = [
    ['Purchase price', full.price, trial.price],
    [
      'Cash needed upfront, including deposit and fees',
      full.upfront,
      trial.upfront,
    ],
    ['Monthly ownership outgoings', full.monthly, trial.monthly],
    ['Mortgage payment within those outgoings', full.payment, trial.payment],
    ['Monthly rent', full.rent, trial.rent],
  ] as const;
  return (
    <section aria-label="Estimated costs">
      <h2>What you would pay</h2>
      <table>
        <caption>
          Full price and a hypothetical {trial.discount}% concession
        </caption>
        <thead>
          <tr>
            <th scope="col">Amount</th>
            <th scope="col">Full price</th>
            <th scope="col">With concession</th>
          </tr>
        </thead>
        <tbody>
          {pairs.map(([label, a, b]) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td>{money(a)}</td>
              <td>{money(b)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {trial.years.map((year, i) => (
        <details key={year.year}>
          <summary>After {year.year} years</summary>
          <table>
            <caption>Illustrative central scenario</caption>
            <thead>
              <tr>
                <th scope="col">Estimate</th>
                <th scope="col">Full price</th>
                <th scope="col">With concession</th>
              </tr>
            </thead>
            <tbody>
              {(
                [
                  ['Mortgage principal repaid', 'loan_repaid'],
                  ['Change in home value', 'price_growth_gain'],
                  ['Remaining mortgage', 'mortgage_balance'],
                  ['Net cost of owning', 'own_net_cost'],
                  ['Net cost of renting', 'rent_net_cost'],
                ] as const
              ).map(([label, key]) => (
                <tr key={key}>
                  <th scope="row">{label}</th>
                  <td>{money(full.years[i][key])}</td>
                  <td>{money(year[key])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      ))}
      <p>
        Repaying principal reduces your mortgage balance. The model counts this
        towards equity. Net ownership cost includes purchase and sale costs and
        allows for changes in the home’s value. Net rental cost allows for the
        assumed return on the upfront cash you keep.
      </p>
    </section>
  );
}

export default function Estimate() {
  const [rate, setRate] = useState(5),
    [deposit, setDeposit] = useState(90000),
    [rent, setRent] = useState(1800),
    [discount, setDiscount] = useState(10);
  const [finished, setFinished] = useState(false),
    [sharing, setSharing] = useState(false);
  useEffect(() => {
    measure('estimate');
    const clear = (event: PageTransitionEvent) => {
      if (event.persisted) location.reload();
    };
    window.addEventListener('pageshow', clear);
    return () => window.removeEventListener('pageshow', clear);
  }, []);
  const select = (d: number) =>
    scenarios.find(
      (s) =>
        s.rate === rate &&
        s.deposit === deposit &&
        s.rent === rent &&
        s.discount === d
    )!;
  function finish() {
    measure('finish_private');
    setRate(5);
    setDeposit(90000);
    setRent(1800);
    setDiscount(10);
    setSharing(false);
    setFinished(true);
  }
  if (finished)
    return (
      <article className="article">
        <h1>Your estimate is closed</h1>
        <p>
          Your figures have been discarded. Your registered preferences stay as
          they were. Nobody has been contacted.
        </p>
        <button onClick={() => setFinished(false)}>
          Start a fresh estimate
        </button>
      </article>
    );
  return (
    <article className="article journey estimate">
      <h1>What might buying this home cost me?</h1>
      <p>
        This private pilot uses a made-up flat worth £475,000 to £525,000, with
        £500,000 as the comparison price. The range is a test assumption. No
        address lookup is made.
      </p>
      <h2>Try the assumptions</h2>
      <Choice
        label="Deposit"
        values={[90000, 120000]}
        value={deposit}
        update={setDeposit}
        format={money}
      />
      <Choice
        label="Mortgage rate over the example term"
        values={[4, 5, 6]}
        value={rate}
        update={setRate}
        format={(v) => v + '%'}
      />
      <Choice
        label="Current monthly rent"
        values={[1500, 1800, 2100]}
        value={rent}
        update={setRent}
        format={money}
      />
      <Choice
        label="Hypothetical concession"
        values={[0, 5, 10]}
        value={discount}
        update={setDiscount}
        format={(v) => v + '%'}
      />
      <p>
        No landlord has proposed these figures. Choose an example to see how the
        costs change.
      </p>
      <Comparison full={select(0)} trial={select(discount)} />
      <details>
        <summary>Where the figures come from</summary>
        <p>
          These examples use the Home Decision File cost model 0.1 and its
          November 2026 assumptions, a first-time buyer and a 25-year repayment
          mortgage. The examples include upkeep. Service charge, ground rent and
          buildings insurance are set to £0 in this fixture. Actual costs could
          be higher. The central example assumes annual home price growth of
          3.5%, rent growth of 3.3%, cost growth of 2% and a 4.65% return on the
          upfront cash retained by a renter. Annual upkeep starts at 0.5% of the
          purchase price.
        </p>
      </details>
      <h2>What would you like to do?</h2>
      <p>
        Leaving discards these figures. You can open a fresh estimate through
        renter management. Your choices here give nobody permission to approach
        your landlord.
      </p>
      <div className="journey-actions">
        <button onClick={finish}>Keep this private</button>
        <Link onClick={() => measure('revisit')} href="/manage">
          Revisit later through management
        </Link>
        <button
          onClick={() => {
            measure('share');
            setSharing(true);
          }}
        >
          Share a landlord sign-up link myself
        </button>
        <Link onClick={() => measure('ask_help')} href="/manage#renter-help">
          Ask the team for help
        </Link>
      </div>
      {sharing && (
        <p>
          Copy this neutral link and send it yourself:{' '}
          <Link href="/landlord">{location.origin}/landlord</Link>
        </p>
      )}
    </article>
  );
}
