import { z } from 'zod';
import { email, challenge } from '@stay-own/shared/landlord';
import { proof } from '@stay-own/shared/renter';
export const founderLogin = z.strictObject({ email, challenge });
export const founderConfirm = z.strictObject({ proof, challenge });
export const tabs = z.enum([
  'clarify',
  'opportunities',
  'people',
  'help_only',
  'properties',
  'transactions',
  'possible',
  'approaches',
  'help',
  'renter_tasks',
  'new_build',
]);
export type Tab = z.infer<typeof tabs>;
export const introductionModes = ['disabled', 'simulation', 'live'] as const;
export type IntroductionMode = (typeof introductionModes)[number];
export const introductionMode = z.enum(introductionModes);
/** Live introductions stay unavailable until a later approved release. */
export const liveIntroductionsAvailable = false;
export function resolveIntroductionMode(
  requested?: string | null,
  _legacyIntroductionsEnabled?: string | null
): IntroductionMode {
  // INTRODUCTIONS_ENABLED is not a live-introduction switch and is ignored.
  void _legacyIntroductionsEnabled;
  const value = (requested ?? '').trim().toLowerCase();
  if (value === 'disabled') return 'disabled';
  if (value === 'live' && liveIntroductionsAvailable) return 'live';
  return 'simulation';
}
const id = z.string().min(1).max(80);
export const stall = z.enum([
  'price',
  'timing',
  'finance',
  'property_suitability',
  'changed_mind',
  'other',
]);
export const checkNames = [
  'authority',
  'buyer',
  'route',
  'price',
  'action',
  'timing',
  'finance',
] as const;
export const finding = z.enum(['unknown', 'confirmed', 'incompatible']);
export const checks = z.record(z.enum(checkNames), finding);
export const command = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('clarify'), id, whole: z.literal(true) }),
  z.strictObject({
    kind: z.literal('deliver'),
    id,
    review: id,
    disclosure: z.literal(true),
    programme: z.iso.date().optional(),
  }),
  z.strictObject({ kind: z.literal('answered'), id, review: id }),
  z.strictObject({ kind: z.literal('retract'), id, review: id }),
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
    version: z.number().int().nonnegative(),
    previous: id.nullable(),
    checks,
    disposition: z.enum(['open', 'deferred', 'declined']).default('open'),
    blocker: stall.optional(),
  }),
  z.strictObject({ kind: z.literal('finance'), id, finding }),
  z.strictObject({ kind: z.literal('introduce'), id, review: id }),
  z
    .strictObject({
      kind: z.literal('outcome'),
      id,
      outcome: z.enum([
        'conversation_held',
        'completed',
        'stalled',
        'terms_agreed',
        'deferred',
        'declined',
      ]),
      reason: stall.optional(),
    })
    .refine((x) => (x.outcome === 'stalled') === !!x.reason),
  z.strictObject({
    kind: z.literal('complete_task'),
    id,
    recipient: z.literal(true).optional(),
    scope: z.literal(true).optional(),
  }),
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
  introductionMode: IntroductionMode;
  liveAvailable: boolean;
}
