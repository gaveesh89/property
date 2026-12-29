import { z } from 'zod';
import { address, renter } from '@stay-own/shared/renter';
import { routes, challenge } from '@stay-own/shared/landlord';
export const scope = z.enum(['landlord', 'renter']);
export const propertyUpdate = z
  .strictObject({
    address,
    type: z.enum(['flat', 'house', 'maisonette', 'other']),
    occupancy: z.enum(['tenanted', 'vacant']),
    routes: z
      .array(routes)
      .min(1)
      .max(3)
      .refine((a) => new Set(a).size === a.length),
  })
  .refine(
    (x) => x.occupancy === 'tenanted' || !x.routes.includes('sell_to_tenant')
  );
export const change = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('property'),
    offerId: z.uuid(),
    property: propertyUpdate,
  }),
  z.strictObject({ kind: z.literal('preferences'), renter }),
  z.strictObject({ kind: z.literal('marketing'), enabled: z.boolean() }),
  z.strictObject({ kind: z.literal('approach'), granted: z.boolean() }),
  z.strictObject({ kind: z.literal('cancel_check') }),
  z.strictObject({
    kind: z.literal('decision_task'),
    task: z.enum(['help', 'reminder']),
    requested: z.boolean(),
  }),
  z.strictObject({ kind: z.literal('withdraw') }),
  z.strictObject({ kind: z.literal('delete') }),
  z.strictObject({ kind: z.literal('invite'), offerId: z.uuid() }),
  z.strictObject({ kind: z.literal('revoke'), offerId: z.uuid() }),
]);
export type Change = z.infer<typeof change>;
export const changeRequest = z.strictObject({ change, challenge });
