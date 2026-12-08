import { z } from 'zod';

export const formCheckPath = '/v1/form-check';
export const formAction = z.enum(['renter', 'landlord', 'verify', 'access', 'terms', 'change','founder_login','founder_confirm']);
export const publicForm = z.strictObject({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  token: z.string().min(1).max(2048),
  action: formAction
});
const digest = z.string().regex(/^[a-f0-9]{64}$/);
export const signedForm = publicForm.omit({ email: true }).extend({
  ipKey: digest, emailKey: digest, nonce: z.uuid()
});
export type PublicForm = z.input<typeof publicForm>;

const utf8 = new TextEncoder();
async function hmacKey(secret: string) {
  if (!secret || utf8.encode(secret).length < 32) throw new Error('Missing service configuration');
  return crypto.subtle.importKey('raw', utf8.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}
export async function sign(secret: string, message: string) {
  const bytes = await crypto.subtle.sign('HMAC', await hmacKey(secret), utf8.encode(message));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
}
export function signingInput(timestamp: string, body: string, path = formCheckPath) {
  return ['POST', path, timestamp, body].join('\n');
}
export async function validSignature(secret: string, signature: string, message: string) {
  if (!digest.safeParse(signature).success) return false;
  const bytes = Uint8Array.from(signature.match(/../g)!, pair => parseInt(pair, 16));
  return crypto.subtle.verify('HMAC', await hmacKey(secret), bytes, utf8.encode(message));
}
