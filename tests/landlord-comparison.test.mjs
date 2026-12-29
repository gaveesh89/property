import assert from 'node:assert/strict';
import test from 'node:test';
import {
  example,
  keep,
  sell,
} from '../packages/shared/src/landlord-comparison.ts';

test('tenant and open market fixtures cover costs, timing, unknown tax and shortfall', () => {
  const a = { ...example, disposalTax: 0, rentalTax: 0, investmentTax: 0 };
  const trial = (changes = {}, price = 450000) =>
    sell({ ...a, ...changes }, 'tenant', price, 12);
  assert.deepEqual([trial().proceeds, trial().interest], [250000, 12500]);
  assert.equal(sell(a, 'market', 500000, 12).interest, 15000);
  assert.deepEqual(trial({}, 500000), sell(a, 'market', 500000, 12));
  assert.equal(trial({ tenantFees: 10000 }).proceeds, 240000);
  assert.equal(trial({ tenantFees: 10000 }).interest, 12000);
  assert.equal(trial({ tenantMonths: 6 }).interest, 6250);
  assert.equal(trial({ tenantMonths: 6, tenantCarrying: 100 }).income, trial({ tenantMonths: 6 }).income - 600);
  assert.equal(trial({ tenantMonths: 6 }).income, 6250 + keep(a, 6).income);
  assert.equal(trial({ debt: 460000, tenantFees: 10000 }).shortfall, 20000);
  assert.equal(trial({ debt: 460000, tenantFees: 10000 }).interest, 0);
  assert.equal(
    trial({ disposalTax: null, tenantFees: 10000 }).proceeds,
    240000
  );
  assert.equal(trial({ disposalTax: 10000, investmentTax: 20 }).interest, 9600);
  assert.equal(trial({ tenantMonths: 24 }).wealth, keep(a, 12).wealth);
  assert.equal(trial({ tenantMonths: 24 }).invested, trial().invested);
  assert.equal(
    sell({ ...a, marketMonths: 18 }, 'market', 500000, 12).invested,
    sell(a, 'market', 500000, 12).invested
  );
});

test('principal repayment, retained income and renewal are each counted once', () => {
  const a = {
    ...example,
    mortgageRate: 0,
    mortgageYears: 10,
    repayment: true,
    debt: 120000,
    rent: 1000,
    expenses: 0,
  };
  assert.deepEqual(keep(a, 12), { debt: 108000, income: 0, wealth: 392000 });
  assert.equal(
    sell({ ...a, tenantMonths: 12 }, 'tenant', 500000, 12).wealth,
    392000
  );
  assert.equal(
    sell({ ...example, yieldYears: 1, renewalRate: 0 }, 'tenant', 450000, 120)
      .wealth,
    262500
  );
});
