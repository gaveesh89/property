import test from 'node:test';
import assert from 'node:assert/strict';
import { estimate } from '../apps/web/app/renter/estimate/model.ts';
import examples from '../apps/web/app/renter/estimate/scenarios.json' with { type: 'json' };

const base = {
  price: 500000,
  value: 500000,
  rent: 1800,
  deposit: 90000,
  percentage: false,
  term: 25,
  rate: 5,
  growth: 3.5,
  extras: 0,
  buyer: 'first_time',
};
test('browser comparison reproduces all Home Decision File fixtures to the penny', () => {
  const check = (actual, expected) =>
    assert.equal(Number(actual.toFixed(2)), expected);
  for (const sample of examples) {
    const purchase = Math.round(500000 * (100 - sample.discount)) / 100;
    const result = estimate(
      {
        ...base,
        rate: sample.rate,
        deposit: sample.deposit,
        rent: sample.rent,
        value: purchase,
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
test('buyer status, estimated value and purchase price stay separate', () => {
  const unknown = estimate({ ...base, buyer: 'unknown' }, 0);
  assert.equal(unknown.duty, null);
  assert.equal(unknown.upfront, null);
  assert.equal(estimate({ ...base, buyer: 'first_time' }, 0).duty, 10000);
  assert.equal(estimate({ ...base, buyer: 'standard' }, 0).duty, 15000);
  assert.equal(estimate({ ...base, buyer: 'first_time' }, 10).duty, 7500);
  assert.equal(estimate({ ...base, buyer: 'standard' }, 10).duty, 12500);
  const concession = estimate({ ...base, value: 500000 }, 10);
  assert.equal(concession.price, 450000);
  assert.equal(concession.value, 500000);
  assert.equal(concession.upkeep, (500000 * 0.005) / 12);
  const cheaperHome = estimate({ ...base, value: 450000 }, 10);
  assert.notEqual(concession.years[1].resale, cheaperHome.years[1].resale);
  assert.equal(
    Number(concession.years[1].growth.toFixed(2)),
    Number((500000 * 1.035 ** 10 - 500000).toFixed(2))
  );
});
