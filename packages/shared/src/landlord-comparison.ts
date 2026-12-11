// All periods begin today. Rental cash and investment income are retained as cash.
export const defaults = {
  value: 500000,
  concession: 10,
  marketLow: 500000,
  marketHigh: 500000,
  debt: 200000,
  mortgageRate: 4,
  mortgageYears: 25,
  rent: 1800,
  expenses: 350,
  voids: 0,
  marketVoids: 0,
  tenantMonths: 0,
  marketMonths: 0,
  tenantFees: 0,
  tenantCarrying: 0,
  marketCarrying: 0,
  marketFees: 0,
  exitFees: 0,
  earlyCharge: 0,
  growth: 0,
  yieldRate: 5,
  yieldYears: 5,
  renewalRate: 5,
};
export type Assumptions = typeof defaults & {
  repayment: boolean;
  rentalTax: number | null;
  disposalTax: number | null;
  investmentTax: number | null;
};
export const example: Assumptions = {
  ...defaults,
  repayment: false,
  rentalTax: null,
  disposalTax: null,
  investmentTax: null,
};

function letting(a: Assumptions, months: number, voidPercent: number, extraMonthlyCost = 0) {
  const rate = a.mortgageRate / 1200;
  const term = a.mortgageYears * 12;
  const payment = rate
    ? (a.debt * rate) / -Math.expm1(-term * Math.log1p(rate))
    : a.debt / term;
  let debt = a.debt,
    cash = 0;
  for (let m = 1; m <= months; m++) {
    const interest = debt * rate;
    const principal = a.repayment
      ? Math.min(debt, Math.max(0, payment - interest))
      : 0;
    cash +=
      a.rent * (1 - voidPercent / 100) -
      a.expenses - extraMonthlyCost -
      interest -
      principal -
      (a.rentalTax ?? 0) / 12;
    debt -= principal;
  }
  return { debt, cash };
}

export function keep(a: Assumptions, months: number) {
  const held = letting(a, months, a.voids);
  const endValue = a.value * (1 + a.growth / 100) ** (months / 12);
  return {
    income: held.cash,
    wealth:
      held.cash + endValue - held.debt - a.exitFees - (a.disposalTax ?? 0),
    debt: held.debt,
  };
}

export function sell(
  a: Assumptions,
  route: 'tenant' | 'market',
  achievedPrice: number,
  months: number
) {
  const tenant = route === 'tenant';
  const completion = tenant ? a.tenantMonths : a.marketMonths;
  const voids = tenant ? a.voids : a.marketVoids;
  const extraCosts = tenant ? a.tenantCarrying : a.marketCarrying;
  const atSale = letting(a, completion, voids, extraCosts);
  const proceeds =
    achievedPrice -
    atSale.debt -
    (tenant ? a.tenantFees : a.marketFees) -
    a.earlyCharge -
    (a.disposalTax ?? 0);
  const invested = Math.max(0, proceeds);
  const years = Math.max(0, months - completion) / 12;
  const interest =
    (invested *
      (Math.min(years, a.yieldYears) * a.yieldRate +
        Math.max(0, years - a.yieldYears) * a.renewalRate)) /
    100;
  const netInterest =
    interest - (Math.max(0, interest) * (a.investmentTax ?? 0)) / 100;
  const held = letting(a, Math.min(completion, months), voids, extraCosts);
  const wealth =
    months < completion
      ? held.cash +
        a.value * (1 + a.growth / 100) ** (months / 12) -
        held.debt -
        a.exitFees -
        (a.disposalTax ?? 0)
      : atSale.cash + proceeds + netInterest;
  return {
    price: achievedPrice,
    proceeds,
    invested,
    shortfall: Math.max(0, -proceeds),
    interest: netInterest,
    income: held.cash + netInterest,
    wealth,
  };
}
