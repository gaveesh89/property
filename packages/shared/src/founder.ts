import { z } from 'zod';
import { email, challenge } from '@stay-own/shared/landlord';
import { proof } from '@stay-own/shared/renter';
export const founderLogin = z.strictObject({ email, challenge });
export const founderConfirm = z.strictObject({ proof, challenge });
export const tabs = z.enum([
  'people',
  'properties',
  'transactions',
  'possible',
  'approaches',
  'help',
  'new_build',
]);
export type Tab = z.infer<typeof tabs>;
const id = z.string().min(1).max(80);
export const stall = z.enum([
  'price',
  'timing',
  'finance',
  'property_suitability',
  'changed_mind',
  'other',
]);
export const command = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('view'),
    tab: tabs,
    page: z.number().int().min(0).max(100000),
  }),
  z.strictObject({ kind: z.literal('export'), tab: tabs }),
  z.strictObject({
    kind: z.literal('review'),
    id,
    status: z.enum(['confirmed', 'dismissed']),
  }),
  z.strictObject({
    kind: z.literal('permission'),
    id,
    party: z.enum(['renter', 'landlord']),
    granted: z.boolean(),
  }),
  z.strictObject({ kind: z.literal('introduce'), id }),
  z
    .strictObject({
      kind: z.literal('outcome'),
      id,
      outcome: z.enum(['conversation_held', 'completed', 'stalled']),
      reason: stall.optional(),
    })
    .refine((x) => (x.outcome === 'stalled') === !!x.reason),
  z.strictObject({ kind: z.literal('complete_task'), id }),
  z.strictObject({ kind: z.literal('logout') }),
]);
export type Command = z.infer<typeof command>;
export type Row = Record<string, string | number | null>;
export interface Dashboard {
  counts: Record<string, number>;
  breakdown: Row[];
  rows: Row[];
  total: number;
  enabled: boolean;
}
