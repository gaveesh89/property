import 'server-only';
import { isIP } from 'node:net';
import { formCheckPath, publicForm, signedForm, sign, signingInput } from '@stay-own/shared';

// Called by server routes before any registration write. The caller supplies the
// platform-authenticated client IP, never an address from a submitted field.
export async function checkPublicForm(input: unknown, clientIp: string) {
  const form = publicForm.safeParse(input);
  if (!form.success || !isIP(clientIp)) return false;
  const secret = process.env.WORKER_HMAC_SECRET ?? '';
  const { email, action, token } = form.data;
  const body = JSON.stringify(signedForm.parse({
    token, action, nonce: crypto.randomUUID(),
    ipKey: await sign(secret, 'ip:' + clientIp),
    emailKey: await sign(secret, 'email:' + email)
  }));
  return (await signedPost(formCheckPath,body)).status === 204;
}
export async function signedPost(path: string, body: string) {
  const url = new URL(path, process.env.WORKER_ORIGIN);
  const local = url.hostname === '127.0.0.1' && (
    process.env.NODE_ENV !== 'production' ||
    (process.env.LOCAL_SYNTHETIC_PREVIEW === 'true' && process.env.RENTER_PREVIEW === 'true' &&
      !process.env.VERCEL && url.origin === 'http://127.0.0.1:8787')
  );
  if (url.protocol !== 'https:' && !local) throw new Error('Invalid Worker configuration');
  const secret = process.env.WORKER_HMAC_SECRET ?? '';
  const timestamp = Math.floor(Date.now() / 1000).toString();
  return fetch(url, {
    method: 'POST', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8000),
    headers: {
      'Content-Type': 'application/json', 'X-Timestamp': timestamp,
      'X-Signature': await sign(secret, signingInput(timestamp, body,path))
    }, body
  });

}
