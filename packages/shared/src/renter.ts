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
export const renter = z
  .strictObject({
    firstName: z.string().trim().min(1).max(80),
    email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
    adult: z.literal(true),
    privacy: z.literal(true),
    marketing: z.boolean(),
    firstChoice: route,
    buy_current: z
      .strictObject({
        postcode,
        timing,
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
      })
      .refine(
        (v) => v.location === 'current' || (!!v.areas && !!v.move),
        'Choose areas and willingness to move'
      )
      .optional(),
    new_build: z
      .strictObject({
        areas: area,
        timing,
        budget: z.enum(budgetBands).optional(),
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
  .refine((r) => !!r[r.firstChoice], 'Choose a first route')
  .refine(
    (r) =>
      !r.address ||
      !r.buy_current ||
      r.address.postcode === r.buy_current.postcode,
    'Check the postcode for your current home'
  );
export type Renter = z.infer<typeof renter>;
export const proof = z.string().regex(/^[0-9a-f]{64}$/);
export const registerRequest = z.strictObject({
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
  firstChoice: route,
  outside: z.boolean(),
});
export type Summary = z.infer<typeof summary>;
