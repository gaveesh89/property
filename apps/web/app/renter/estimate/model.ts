// Browser implementation of Home Decision File 0.1, November 2026 synthetic assumptions.
export interface Inputs {
  price: number;
  rent: number;
  deposit: number;
  percentage: boolean;
  rate: number;
  term: number;
  extras: number;
  growth: number;
}

function stampDuty(price: number) {
  if (price <= 500000) return Math.floor(Math.max(0, price - 300000) * 0.05);
  const bands = [
    [125000, 0.02],
    [250000, 0.03],
    [925000, 0.05],
    [1500000, 0.02],
  ];
  return Math.floor(
    bands.reduce(
      (sum, [threshold, increment]) =>
        sum + Math.max(0, price - threshold) * increment,
      0
    )
  );
}

export function estimate(input: Inputs, reduction: number) {
  const price = Math.round(input.price * (100 - reduction)) / 100;
  const deposit = input.percentage
    ? Math.round(price * input.deposit) / 100
    : input.deposit;
  if (deposit > price) return null;
  const loan = price - deposit;
  const rate = input.rate / 1200;
  const months = input.term * 12;
  const payment = rate
    ? (loan * rate) / -Math.expm1(-months * Math.log1p(rate))
    : loan / months;
  const interest = loan * rate;
  const duty = stampDuty(price);
  const fees = 1509 + 590 + 543 + (loan ? 1000 : 0);
  const upfront = deposit + duty + fees;
  const upkeep = (price * 0.005) / 12;
  const monthly = payment + upkeep + input.extras;
  let balance = loan;
  let ownerCost = fees + duty;
  let rentPaid = 0;
  let value = price;
  let investedDifference = 0;
  const years = [];
  for (let month = 1; month <= 120; month++) {
    const year = Math.floor((month - 1) / 12);
    const rent = input.rent * 1.033 ** year;
    const costs = (value * 0.005) / 12 + input.extras * 1.02 ** year;
    const charge = balance * rate;
    const instalment = month <= months ? payment : 0;
    balance = month >= months ? 0 : Math.max(0, balance + charge - payment);
    ownerCost += charge + costs;
    rentPaid += rent;
    // Either household can invest its monthly surplus at the same rate.
    investedDifference =
      investedDifference * 1.0465 ** (1 / 12) + instalment + costs - rent;
    if (month % 12 === 0) value *= 1 + input.growth / 100;
    if (month === 60 || month === 120) {
      const selling = value * 0.0142 + 929;
      const gain = upfront * (1.0465 ** (month / 12) - 1);
      const owning = ownerCost + selling - (value - price);
      const renting = rentPaid - gain;
      years.push({
        year: month / 12,
        repaid: loan - balance,
        balance,
        growth: value - price,
        equity: value - balance - selling,
        gain,
        owning,
        renting,
        adjustedDifference:
          value - balance - selling - upfront - gain - investedDifference,
      });
    }
  }
  return {
    price,
    deposit,
    duty,
    fees,
    upfront,
    monthly,
    payment,
    interest,
    principal: payment - interest,
    upkeep,
    years,
  };
}
