import { z } from 'zod';
import { address, proof } from '@stay-own/shared/renter';
export const routes = z.enum(['sell', 'sell_to_tenant', 'later_purchase']);
export type OfferRoute = z.infer<typeof routes>;
export const labels = {
  sell: "I'm looking to sell",
  sell_to_tenant: "I'd sell to my current tenant",
  later_purchase: "I'd consider letting a tenant buy after renting for a while",
};
export const landlordLine =
  'Registering does not commit you to selling. You can change or withdraw your answers at any time.';
export const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
export const landlord = z
  .strictObject({
    address,
    type: z.enum(['flat', 'house', 'maisonette', 'other']),
    occupancy: z.enum(['tenanted', 'vacant']),
    routes: z
      .array(routes)
      .min(1)
      .max(3)
      .refine((a) => new Set(a).size === a.length),
    name: z.string().trim().min(1).max(80),
    email,
    authorised: z.literal(true),
    privacy: z.literal(true),
    marketing: z.boolean(),
  })
  .refine(
    (a) => a.occupancy === 'tenanted' || !a.routes.includes('sell_to_tenant')
  );
export type Landlord = z.infer<typeof landlord>;
const money = z
  .number()
  .positive()
  .max(Number.MAX_SAFE_INTEGER / 100)
  .multipleOf(0.01);
const yesNo = z.enum(['yes', 'no']);
export const terms = z.discriminatedUnion('route', [
  z.strictObject({
    route: z.literal('sell'),
    window: z.enum(['0-6m', '6-12m', '1-2y', '2y+', 'not_sure']),
    indicativePrice: money.optional(),
    sitting: z.enum(['yes', 'no', 'maybe']).optional(),
  }),
  z.strictObject({
    route: z.literal('sell_to_tenant'),
    concession: z.discriminatedUnion('stance', [
      z.strictObject({ stance: z.literal('open_to_discuss') }),
      z.strictObject({ stance: z.literal('intended_price'), indicativePrice: money.optional(), window: z.enum(['0-6m', '6-12m', '1-2y', '2y+', 'not_sure']).optional() }),
      z
        .strictObject({
          stance: z.literal('offer'),
          unit: z.enum(['amount', 'percentage']),
          value: money,
          basis: z.enum(['independent_valuation', 'asking_price']),
          figure: money,
          until: z.iso.date(),
          action: z.enum([
            'express_interest',
            'agree_price',
            'complete_purchase',
          ]),
        })
        .refine((x) => x.unit !== 'percentage' || x.value <= 100),
    ]),
  }),
  z.strictObject({
    route: z.literal('later_purchase'),
    tenant: z.enum(['current', 'future']),
    months: z.number().int().nonnegative(),
    prior: yesNo,
    decisionMonths: z.number().int().positive(),
    price: z.enum(['valuation_at_time', 'agreed_now', 'to_discuss']),
    sale: z.enum(['intends_to_sell_if_terms_met', 'decides_later']),
    after: z.enum(['continue_renting', 'discuss']),
  }),
]);
export type Terms = z.infer<typeof terms>;
export const edit = z.discriminatedUnion('intent', [
  z.strictObject({ intent: z.literal('help'), offerId: z.uuid() }),
  z.strictObject({ intent: z.literal('save'), offerId: z.uuid(), terms }),
]);
export type Edit = z.infer<typeof edit>;
export const challenge = z.string().min(1).max(2048);
export const landlordRequest = z.strictObject({ landlord, challenge });
export const accessRequest = z.strictObject({
  email,
  challenge,
  scope: z.enum(['landlord', 'renter']).optional(),
});
export const termsRequest = z.strictObject({ edit, challenge });
export const sessionProof = proof;
export interface Offer {
  unit: string | null;
  building: string;
  street: string;
  postcode: string;
  type: Landlord['type'];
  id: string;
  route: OfferRoute;
  rank: number;
  occupancy: 'tenanted' | 'vacant';
  property_id: string;
  property: string;
  terms: Terms | null;
  status: string;
}
