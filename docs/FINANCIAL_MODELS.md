# Stay & Own | Financial models

This document describes the two browser calculators, records an independent reproduction of the Phase 8 landlord illustration, and lists remaining model limits. None of these figures is advice, a valuation, a quote or a fee.

## Status

| Item | Status |
| --- | --- |
| Renter comparison at `/renter/estimate` | Implemented |
| Landlord comparison at `/landlord/compare` | Implemented |
| Home Decision File 0.1 regression fixtures | Implemented as historical reference figures |
| Phase 8 landlord illustration | Working assumption, independently reproduced in this increment |
| Professional validation of either model | Unresolved |
| Public use of the £12,060 figure | Not approved |

## Renter comparison

**Implemented method.** `apps/web/app/renter/estimate/model.ts` estimates purchase cash, monthly ownership cost, rent paid, and five- and ten-year positions. Defaults used in review are a £500,000 purchase price, £500,000 estimated value, £90,000 deposit, 5% mortgage rate, 25-year term, £1,800 rent and 3.5% growth. The page compares a full purchase price with 5% and 10% lower purchase prices. Estimated value stays at the entered figure.

**Increment 8.2 corrections.**
- Buyer status is asked before stamp duty is shown. Until then, duty and cash needed upfront stay blank.
- First-time buyer relief applies only when that status is chosen and the purchase price is £500,000 or less. Other buyers use the current English standard rates for a single home.
- Growth and upkeep start from estimated value. A lower purchase price is not treated as a lower independent value.
- Home Decision File fixtures remain a regression check only when estimated value equals the purchase price and first-time buyer relief applies.

**Known limits, factual:**
- Additional-property rates and the non-resident surcharge are excluded.
- Purchase fees, selling costs, rent growth, cost growth and the investment return are fixed pilot assumptions.
- The model does not assess mortgage eligibility, collect income, or value the home.
- Professional validation remains outstanding.

## Landlord comparison

**Implemented method.** `packages/shared/src/landlord-comparison.ts` compares three routes from today:

- Keep letting, then value the property at the end of the chosen period, subtract remaining debt and holding-period exit costs.
- Sell to the tenant after the entered tenant-sale delay.
- Sell on the open market after the entered marketing delay.

Rental cash is retained as cash. After a sale, released proceeds earn simple interest. Investment income is not compounded. Property growth applies only while the property is still held. Blank tax is excluded from the arithmetic and the page says the results are not complete after-tax figures.

**Default example.** The standalone page starts from a £500,000 synthetic home, £200,000 interest-only mortgage at 4%, £1,800 rent and £350 monthly costs. Several timing and cost fields default to zero. Those defaults do not produce the £12,060 illustration.

**Increment 8.2 presentation.** Cash released is read from the completion calculation. If a sale completes after year 1, the page says that year 1 wealth still includes the property. The underlying sale proceeds were already calculated at completion; the earlier defect was the 12-month lookup and the delayed-sale presentation.

## Phase 8 landlord illustration

The founder asked for an independent reproduction of a £12,060 illustration that used the existing landlord calculator with assumptions different from the defaults.

### Inputs used

| Variable | Assumption |
| --- | --- |
| Property value | £450,000 |
| Open-market achieved price | £450,000 |
| Interest-only mortgage | £200,000 |
| Mortgage rate | 4% |
| Monthly rent | £1,800 |
| Monthly expenses | £350 |
| Open-market selling costs | £9,000 |
| Tenant selling costs | £2,000 |
| Open-market completion | 6 months |
| Tenant completion | 2 months |
| Rent lost during open-market sale | 50% |
| Rent lost during tenant sale | 0% |
| Alternative investment return | 5% |
| Property growth | 0% |
| Holding-period exit costs | £9,000 |
| Comparison period | 5 years |
| Taxes | Excluded |
| Other costs | £0 |

Mapped onto the current model as: `value` and both market prices £450,000; `debt` £200,000; `repayment` false; `mortgageRate` 4; `rent` £1,800; `expenses` £350; `marketFees` £9,000; `tenantFees` £2,000; `marketMonths` 6; `tenantMonths` 2; `marketVoids` 50; `voids` 0; `yieldRate` 5; `growth` 0; `exitFees` £9,000; tax fields 0; carrying costs, early repayment charge and concession unused. Mortgage term does not affect an interest-only calculation. The five-year comparison does not use the renewal rate.

### Method

The question is the tenant sale price that produces the same five-year wealth as the best alternative. The best alternative is the higher of keep-letting wealth and open-market sale wealth at five years.

The current model was run directly. A separate arithmetic reconstruction used the same rules:

1. Monthly interest-only cost = `200000 × 0.04 / 12` = £666.67.
2. Keep-letting monthly cash = `1800 − 350 − 666.67` = £783.33. Over 60 months that is £47,000. Five-year keep wealth = `47000 + 450000 − 200000 − 9000` = **£288,000**.
3. Open-market sale: six months at 50% rent produces cash of **−£700**. Proceeds = `450000 − 200000 − 9000` = £241,000. Simple interest for 4.5 years at 5% = £54,225. Five-year market wealth = **£294,525**.
4. Best alternative = open-market sale at **£294,525**.
5. Tenant sale at two months produces cash of £1,566.67. Proceeds = tenant price − £202,000. Those proceeds earn simple interest for 58 months. Solving for five-year wealth of £294,525 gives a tenant price of **£437,939.60**.

### Results

| Route | Five-year wealth | Notes |
| --- | --- | --- |
| Keep letting | £288,000 | Lower than an open-market sale under these assumptions |
| Open-market sale at £450,000 | £294,525 | Best alternative |
| Tenant sale at £450,000 | £309,500 | Higher than both alternatives because completion is sooner, selling costs are lower, and no rent is lost |
| Tenant sale at £437,939.60 | £294,525 | Equal to the best alternative |

The gap between £450,000 and £437,939.60 is **£12,060.40**. Rounded to the nearest pound, the tenant price is **£437,940** and the gap is **£12,060**. At £437,940 the modelled tenant-sale wealth is £0.50 above the open-market result. At £437,939 it is £0.74 below.

The £12,060 figure is therefore reproduced as a rounded break-even concession. No arithmetic error was found in the illustration once the founder’s assumption set is used. The earlier review could not reproduce £12,060 because that review used the calculator defaults, which are a different scenario.

### What the figure means

Under these assumptions, a landlord could accept up to about £12,060 less than the open-market price and still finish five years with the same modelled wealth as selling on the open market. The concession is about 2.68% of £450,000.

If the relevant alternative were keeping the property rather than selling, the break-even tenant price would be about £432,685, a gap of about £17,315. The best-alternative test uses the open-market sale because that route has the higher five-year wealth here.

### Limitations

Treat the example as illustrative until professionally validated.

- Taxes are excluded. Capital gains tax, income tax on rent or interest, and stamp duty paid by the buyer are omitted.
- Investment return is simple interest. Cash is not compounded. Released sale proceeds are assumed to be investable immediately.
- Rent, costs and the mortgage rate stay constant. Growth is zero.
- The 50% open-market rent loss is a modelling shortcut for voids or reduced rent during marketing. It is not a measured London void rate.
- Selling costs are fixed cash amounts. They are not a percentage of price.
- The comparison ignores legal process, chain risk, failed sales, mortgage-lender consent and the tenant’s ability to buy.
- A lower tenant price also changes the buyer’s cash, duty and mortgage. This illustration looks only at landlord wealth.
- The figure is not a Stay & Own fee and not a recommended discount.
- A 10% concession on this home would be £45,000, well above the illustrated break-even gap.

### Reproduction

Run the current model with the inputs above and search for the tenant price whose five-year `sell(..., 'tenant', price, 60).wealth` equals the higher of `keep(..., 60).wealth` and `sell(..., 'market', 450000, 60).wealth`. Increment 8.1 did that against `packages/shared/src/landlord-comparison.ts` and obtained the results in this document.

## Remaining limits after Increment 8.2

The £12,060 illustration is not shown in the calculator interface. Professional review of tax, valuation and mortgage assumptions remains outstanding. Additional-property stamp duty, non-resident surcharge, and a property-specific valuation are still outside the model.
