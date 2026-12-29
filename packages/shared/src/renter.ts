import { z } from 'zod';

export const choices = {
  buy_current: "I'd like to buy the home I rent now",
  rent_to_buy:
    "I'd consider renting a home with the option to explore buying it later",
  new_build: "I'd consider buying a new-build home",
} as const;
export const shortLabels = {
  buy_current: 'buying your current home',
  rent_to_buy: 'renting with a possible route to purchase',
  new_build: 'buying a new build',
};
export const route = z.enum(['buy_current', 'rent_to_buy', 'new_build']);
export type Route = z.infer<typeof route>;
export const timings = {
  '0-6m': 'Within 6 months',
  '6-12m': '6 to 12 months',
  '1-2y': '1 to 2 years',
  '2y+': 'More than 2 years',
  not_sure: 'Not sure yet',
};
const timing = z.enum(['0-6m', '6-12m', '1-2y', '2y+', 'not_sure']);
export const purchaseTimings = {
  asap: 'As soon as possible',
  ...timings,
  depends: 'It depends on the price and terms',
};
export const purchaseTiming = timing.or(z.enum(['asap', 'depends']));
export const purchaseConditions = {
  fair: 'Buying at a fair, independently assessed market value',
  reduction: 'Buying if the landlord offered a reduction in price',
  monthly: 'Buying depending on the monthly cost of ownership',
  value: 'I would need to understand the property value first',
  unsure: 'I’m not sure yet',
};
export const purchaseSupport = {
  lower: 'A lower purchase price',
  upfront: 'A smaller upfront cash requirement',
  monthly: 'Lower monthly ownership costs',
  time: 'More time to prepare',
  value: 'Greater certainty about the property’s value',
  long_term: 'Understanding the long-term costs of ownership',
  willingness: 'Knowing whether my landlord would consider selling',
  ready: 'I’m already in a position to explore buying',
  unsure: 'I’m not sure yet',
};
const area = z.string().trim().min(1).max(100);
export const postcode = z
  .string()
  .trim()
  .toUpperCase()
  .transform((s) => s.replace(/\s+/g, ''))
  .pipe(z.string().regex(/^(?:GIR0AA|[A-Z]{1,2}[0-9][A-Z0-9]?[0-9][A-Z]{2})$/))
  .transform((s) => s.slice(0, -3) + ' ' + s.slice(-3));
export const budgetBands = [
  'Under £250,000',
  '£250,000 to under £500,000',
  '£500,000 or more',
  "Don't know",
] as const;
export const address = z.strictObject({
  unit: z.string().trim().max(50),
  building: area,
  street: area,
  postcode,
});
const windows: Record<string, [number, number]> = {
  '0-6m': [0, 6],
  '6-12m': [6, 12],
  '1-2y': [12, 24],
};
export function implied(window: string, length: string) {
  const range = windows[window],
    months = Number(length);
  if (!months || !window || window === 'not_sure')
    return { label: 'Still open', timing: 'not_sure' };
  if (!range)
    return {
      label: 'More than ' + (24 + months) + ' months from now',
      timing: '2y+',
    };
  const low = range[0] + months,
    high = range[1] + months;
  return {
    label: low + '–' + high + ' months from now',
    timing:
      low >= 24
        ? '2y+'
        : high <= 12
          ? '6-12m'
          : high <= 24
            ? '1-2y'
            : 'not_sure',
  };
}
export const homeTypes = {
  flat: 'Flat',
  house: 'House',
  maisonette: 'Maisonette',
  flexible: 'Any home type',
};
export const bedrooms = {
  studio: 'Studio',
  one: '1 bedroom',
  two: '2 bedrooms',
  three: '3 bedrooms',
  four: '4 or more bedrooms',
  flexible: 'Flexible',
};
export const durations = {
  '6': '6 months',
  '12': '1 year',
  '24': '2 years',
  '36': '3 years',
  not_sure: 'Not sure yet',
};
export const arrangements = {
  direct: 'Buy directly',
  first: 'Rent first',
  either: 'Either works for me',
  unsure: 'Not sure yet',
};
const futureHome = z.strictObject({
  type: z.enum(
    Object.keys(homeTypes) as [
      keyof typeof homeTypes,
      ...(keyof typeof homeTypes)[],
    ]
  ),
  beds: z.enum(
    Object.keys(bedrooms) as [
      keyof typeof bedrooms,
      ...(keyof typeof bedrooms)[],
    ]
  ),
  window: timing,
});
const rentalHome = futureHome.extend({
  monthly: z.union([z.number().int().positive().safe(), z.literal('flexible')]),
  duration: z.enum(
    Object.keys(durations) as [
      keyof typeof durations,
      ...(keyof typeof durations)[],
    ]
  ),
  corrected: z.boolean(),
});
export const renter = z
  .strictObject({
    firstName: z.string().trim().min(1).max(80),
    email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
    adult: z.literal(true),
    privacy: z.literal(true),
    marketing: z.boolean(),
    firstChoice: route.optional(),
    helpOnly: z.literal(true).optional(),
    buy_current: z
      .strictObject({
        postcode,
        timing: purchaseTiming,
        entry: z.enum(['direct', 'comparison']).optional(),
        next: z.enum(['checks', 'help']).optional(),
        discussed: z.enum(['yes', 'no', 'prefer_not']).optional(),
        optionsFirst: z.boolean().optional(),
      })
      .optional(),
    rent_to_buy: z
      .strictObject({
        location: z.enum(['current', 'another', 'either']),
        areas: area.optional(),
        timing,
        move: z.enum(['yes', 'no', 'maybe']).optional(),
        details: z
          .strictObject({
            updates: z.boolean(),
            home: rentalHome.optional(),
            currentTiming: timing.optional(),
          })
          .optional(),
      })
      .refine(
        (v) =>
          !v.details
            ? v.location === 'current' || (!!v.areas && !!v.move)
            : (v.location === 'either' || !v.details.currentTiming) &&
              (v.location === 'current'
                ? !v.details.home && !v.areas && !v.move
                : !!v.details.home &&
                  !!v.areas &&
                  (v.details.home.corrected ||
                    v.timing ===
                      implied(v.details.home.window, v.details.home.duration)
                        .timing)),
        'Check your home preferences and purchase window'
      )
      .optional(),
    new_build: z
      .strictObject({
        areas: area,
        timing,
        budget: z.enum(budgetBands).optional(),
        details: z
          .strictObject({
            updates: z.boolean(),
            home: futureHome.omit({ window: true }),
            arrangement: z
              .enum(['direct', 'first', 'either', 'unsure'])
              .optional(),
          })
          .optional(),
      })
      .optional(),
    address: address.optional(),
    privateCheck: z.literal(true).optional(),
  })
  .refine(
    (r) =>
      !r.privateCheck ||
      (!!r.address &&
        (!!r.buy_current ||
          ['current', 'either'].includes(r.rent_to_buy?.location ?? ''))),
    'Choose an eligible home for the private check'
  )
  .refine(
    (r) =>
      r.helpOnly
        ? !r.firstChoice &&
          !r.buy_current &&
          !r.rent_to_buy &&
          !r.new_build &&
          !r.address &&
          !r.privateCheck
        : !!r.firstChoice && !!r[r.firstChoice],
    'Choose a first route'
  )
  .refine(
    (r) =>
      !r.address ||
      !r.buy_current ||
      r.address.postcode === r.buy_current.postcode,
    'Check the postcode for your current home'
  );
export type Renter = z.infer<typeof renter>;
export const proof = z.string().regex(/^[0-9a-f]{64}$/);
export const comparisonEvent = z.strictObject({
  session: z.uuid(),
  event: z.enum(['starts', 'completed', 'full', 'lower5', 'lower10']),
});
export const handoff = z.uuid().optional();
export const registerRequest = z.strictObject({
  handoff,
  renter,
  challenge: z.string().min(1).max(2048),
});
export const verifyRequest = z.strictObject({
  proof,
  challenge: z.string().min(1).max(2048),
});
export const summary = z.strictObject({
  firstName: z.string(),
  routes: z.array(route),
  firstChoice: route.optional(),
  outside: z.boolean(),
  next: z.enum(['checks', 'help']).optional(),
  existing: z.boolean().optional(),
  helpOnly: z.boolean().optional(),
});
export type Summary = z.infer<typeof summary>;
