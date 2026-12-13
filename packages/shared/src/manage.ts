import { z } from 'zod';
import {
  address,
  route,
  renter,
  purchaseTiming,
  purchaseConditions,
  purchaseSupport,
} from '@stay-own/shared/renter';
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
export const usage = z.discriminatedUnion('role', [
  z.strictObject({
    role: z.literal('renter'),
    event: z.enum([
      'estimate',
      'finish_private',
      'share',
      'revisit',
      'ask_help',
    ]),
  }),
  z.strictObject({
    role: z.literal('landlord'),
    property: z.uuid(),
    event: z.enum([
      'compare',
      'direct',
      'keep_private',
      'keep_letting',
      'draft',
    ]),
  }),
]);
export const source = z.enum([
  'independent',
  'renter_shared',
  'landlord_invitation',
  'founder_assisted',
  'unknown',
]);
const pair = z.strictObject({
  expected: z.number().finite().nonnegative().max(1e9),
  actual: z.number().finite().nonnegative().max(1e9),
});
export const researchFigures = z.union([
  z.strictObject({ upfront: pair, monthly: pair, months: pair }),
  z.strictObject({ proceeds: pair, months: pair }),
]);
function selections(choices: Record<string, string>) {
  return z
    .array(z.string().refine((v) => Object.hasOwn(choices, v)))
    .max(Object.keys(choices).length)
    .refine(
      (values) =>
        new Set(values).size === values.length &&
        (!values.includes('unsure') || values.length === 1)
    );
}
export const moveDate = z.union([
  z.enum(['unsure', 'declined']),
  z
    .string()
    .regex(/^(19|20)\d{2}-(0[1-9]|1[0-2])$/)
    .refine((v) => v <= new Date().toISOString().slice(0, 7)),
]);
export const change = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('withdraw_interest'),
    route,
    id: z.string().min(1).max(100),
  }),
  z.strictObject({
    kind: z.literal('save_search'),
    id: z.string().min(1).max(100).optional(),
    search: z.union([
      z.strictObject({ new_build: renter.shape.new_build.unwrap() }),
      z.strictObject({ rent_to_buy: renter.shape.rent_to_buy.unwrap() }),
    ]),
  }),
  z.strictObject({
    kind: z.literal('change_home'),
    id: z.string().min(1).max(100),
    postcode: address.shape.postcode,
  }),
  z.strictObject({
    kind: z.literal('move_date'),
    revision: z.number().int().positive(),
    movedIn: moveDate.optional(),
  }),
  z.strictObject({
    kind: z.literal('property'),
    offerId: z.uuid(),
    property: propertyUpdate,
  }),
  z.strictObject({ kind: z.literal('preferences'), renter }),
  z.strictObject({ kind: z.literal('marketing'), enabled: z.boolean() }),
  z.strictObject({ kind: z.literal('approach'), granted: z.boolean() }),
  z.strictObject({
    kind: z.literal('add_purchase'),
    handoff: z.uuid().optional(),
    postcode: address.shape.postcode,
    timing: purchaseTiming,
    entry: z.enum(['direct', 'comparison']),
  }),
  z.strictObject({
    kind: z.literal('purchase_answers'),
    conditions: selections(purchaseConditions),
    support: selections(purchaseSupport),
  }),
  z.strictObject({
    kind: z.literal('purchase_timing'),
    timing: purchaseTiming,
  }),
  z.strictObject({
    kind: z.literal('activate_checks'),
    address,
    occupied: z.literal(true),
    permission: z.literal(true),
    movedIn: moveDate.optional(),
    revision: z.number().int().nonnegative(),
  }),
  z.strictObject({
    kind: z.literal('renew_checks'),
    revision: z.number().int().positive(),
    occupied: z.literal(true),
    permission: z.literal(true),
  }),
  z.strictObject({ kind: z.literal('cancel_check') }),
  z.strictObject({
    kind: z.literal('open_notice'),
    review: z.uuid(),
    resident: z.literal(true),
    interested: z.literal(true),
  }),
  z.strictObject({
    kind: z.literal('notice_response'),
    review: z.uuid(),
    response: z.enum(['discuss', 'timing', 'decline', 'question']),
  }),
  z.strictObject({ kind: z.literal('preview_permission'), review: z.uuid() }),
  z.strictObject({
    kind: z.literal('decide_permission'),
    review: z.uuid(),
    granted: z.boolean(),
  }),
  z.strictObject({
    kind: z.literal('decision_task'),
    task: z.enum(['help', 'reminder']),
    requested: z.boolean(),
  }),
  z.strictObject({
    kind: z.literal('research'),
    introduction: z.uuid(),
    figures: researchFigures.nullable(),
  }),
  z.strictObject({ kind: z.literal('source'), source }),
  z.strictObject({ kind: z.literal('cancel_terms_help'), offerId: z.uuid() }),
  z.strictObject({ kind: z.literal('withdraw') }),
  z.strictObject({ kind: z.literal('delete') }),
  z.strictObject({ kind: z.literal('invite'), offerId: z.uuid() }),
  z.strictObject({ kind: z.literal('revoke'), offerId: z.uuid() }),
]);
export type Change = z.infer<typeof change>;
export const changeRequest = z.strictObject({ change, challenge });
