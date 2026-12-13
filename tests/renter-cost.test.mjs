import test from 'node:test';
import assert from 'node:assert/strict';
import { estimate } from '../apps/web/app/renter/estimate/model.ts';
import examples from '../apps/web/app/renter/estimate/scenarios.json' with { type: 'json' };

const base = {
  price: 500000,
  rent: 1800,
  deposit: 90000,
  percentage: false,
  term: 25,
  rate: 5,
  growth: 3.5,
  extras: 0,
};
test('browser comparison reproduces all Home Decision File fixtures to the penny', () => {
  const check = (actual, expected) =>
    assert.equal(Number(actual.toFixed(2)), expected);
  for (const sample of examples) {
    const result = estimate(
      {
        ...base,
        rate: sample.rate,
        deposit: sample.deposit,
        rent: sample.rent,
      },
      sample.discount
    );
    for (const key of ['price', 'monthly', 'payment', 'upfront'])
      check(result[key], sample[key]);
    result.years.forEach((year, index) => {
      const expected = sample.years[index];
      check(year.repaid, expected.loan_repaid);
      check(year.balance, expected.mortgage_balance);
      check(year.growth, expected.price_growth_gain);
      check(year.owning, expected.own_net_cost);
      check(year.renting, expected.rent_net_cost);
    });
  }
});
test('percentage deposits, cash purchases and early payoff', () => {
  const result = estimate(
    { ...base, rate: 0, term: 3, percentage: true, deposit: 20 },
    10
  );
  assert.equal(result.deposit, 90000);
  assert.equal(result.payment, 10000);
  assert.equal(result.years[0].balance, 0);
  assert.equal(estimate({ ...base, deposit: 500000 }, 0).fees, 2642);
  assert.equal(estimate({ ...base, deposit: 500000 }, 5), null);
  assert.equal(
    estimate({ ...base, extras: 100 }, 0).monthly,
    estimate(base, 0).monthly + 100
  );
});
