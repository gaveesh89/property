// Browser implementation of Home Decision File 0.1, November 2026 synthetic assumptions.
// Purchase price, estimated value and buyer status are separate inputs.
export type BuyerStatus = 'unknown' | 'first_time' | 'standard';

export interface Inputs {
  price: number;
  value?: number;
  rent: number;
  deposit: number;
  percentage: boolean;
  rate: number;
  term: number;
  extras: number;
  growth: number;
  buyer?: BuyerStatus;
}

function standardDuty(price: number) {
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

export function stampDuty(price: number, buyer: BuyerStatus = 'unknown') {
  if (buyer === 'unknown') return null;
  if (buyer === 'first_time' && price <= 500000)
    return Math.floor(Math.max(0, price - 300000) * 0.05);
  return standardDuty(price);
}

export function estimate(input: Inputs, reduction: number) {
  const price = Math.round(input.price * (100 - reduction)) / 100;
  const startValue = input.value ?? input.price;
  const buyer = input.buyer ?? 'unknown';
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
  const duty = stampDuty(price, buyer);
  const fees = 1509 + 590 + 543 + (loan ? 1000 : 0);
  const upfront = duty === null ? null : deposit + duty + fees;
  const upkeep = (startValue * 0.005) / 12;
  const monthly = payment + upkeep + input.extras;
  let balance = loan;
  let ownerCost = duty === null ? null : fees + duty;
  let rentPaid = 0;
  let value = startValue;
  let investedDifference = 0;
  const years = [];
  for (let month = 1; month <= 120; month++) {
    const year = Math.floor((month - 1) / 12);
    const rent = input.rent * 1.033 ** year;
    const costs = (value * 0.005) / 12 + input.extras * 1.02 ** year;
    const charge = balance * rate;
    const instalment = month <= months ? payment : 0;
    balance = month >= months ? 0 : Math.max(0, balance + charge - payment);
    if (ownerCost !== null) ownerCost += charge + costs;
    rentPaid += rent;
    // Either household can invest its monthly surplus at the same rate.
    investedDifference =
      investedDifference * 1.0465 ** (1 / 12) + instalment + costs - rent;
    if (month % 12 === 0) value *= 1 + input.growth / 100;
    if (month === 60 || month === 120) {
      const selling = value * 0.0142 + 929;
      const gain =
        upfront === null ? null : upfront * (1.0465 ** (month / 12) - 1);
      const owning =
        ownerCost === null ? null : ownerCost + selling - (value - price);
      const renting = gain === null ? null : rentPaid - gain;
      years.push({
        year: month / 12,
        repaid: loan - balance,
        balance,
        growth: value - startValue,
        resale: value,
        equity: value - balance - selling,
        gain,
        owning,
        renting,
        adjustedDifference:
          upfront === null || gain === null
            ? null
            : value - balance - selling - upfront - gain - investedDifference,
      });
    }
  }
  return {
    price,
    value: startValue,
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
