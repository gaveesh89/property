import {
  formCheckPath,
  signedForm,
  signingInput,
  validSignature,
} from '@stay-own/shared';

import { renter, proof } from '@stay-own/shared/renter';
import { register, verify, type RenterEnv } from './renter';

interface Env extends RenterEnv {
  DB: D1Database;
  WORKER_HMAC_SECRET: string;
  TURNSTILE_SECRET: string;
  TURNSTILE_HOSTNAME: string;
}
const empty = (status: number) =>
  new Response(null, { status, headers: { 'Cache-Control': 'no-store' } });

async function readBody(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 8192) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
    bytes
  );
}

export async function handle(request: Request, env: Env, siteverify = fetch) {
  const url = new URL(request.url);
  if (
    ![formCheckPath, '/v1/renter', '/v1/verify'].includes(url.pathname) ||
    url.search ||
    request.method !== 'POST'
  )
    return empty(404);
  const timestamp = request.headers.get('X-Timestamp') ?? '';
  const signature = request.headers.get('X-Signature') ?? '';
  const now = Math.floor(Date.now() / 1000);
  if (!/^\d{10}$/.test(timestamp) || Math.abs(now - Number(timestamp)) > 300)
    return empty(403);
  try {
    const body = await readBody(request);
    if (
      !body ||
      !(await validSignature(
        env.WORKER_HMAC_SECRET,
        signature,
        signingInput(timestamp, body, url.pathname)
      ))
    )
      return empty(403);
    const input = JSON.parse(body);
    const schema =
      url.pathname === '/v1/renter'
        ? signedForm.extend({ renter })
        : url.pathname === '/v1/verify'
          ? signedForm.extend({ proof })
          : signedForm;
    const form = schema.safeParse(input);
    if (!form.success) return empty(400);
    if (!env.TURNSTILE_SECRET || !env.TURNSTILE_HOSTNAME) return empty(503);
    const receipt = await env.DB.prepare(
      'INSERT OR IGNORE INTO request_receipts VALUES (?, ?)'
    )
      .bind(signature, Number(timestamp) + 301)
      .run();
    if (!receipt.meta.changes) return empty(403);
    const { ipKey, emailKey, action, token } = form.data;
    const count = env.DB
      .prepare(`INSERT INTO rate_limits(bucket,key_hash,attempts) VALUES (?,?,1)
      ON CONFLICT(bucket,key_hash) DO UPDATE SET attempts=attempts+1 RETURNING attempts`);
    const bucket = Math.floor(now / 300);
    const limits = await env.DB.batch<{ attempts: number }>([
      count.bind(bucket, ipKey),
      count.bind(bucket, emailKey),
    ]);
    if (limits[0].results[0].attempts > 20 || limits[1].results[0].attempts > 5)
      return empty(429);
    const response = await siteverify(
      'https://challenges.cloudflare.com/turnstile/v0/siteverify',
      {
        method: 'POST',
        body: new URLSearchParams({
          secret: env.TURNSTILE_SECRET,
          response: token,
        }),
        signal: AbortSignal.timeout(5000),
        redirect: 'manual',
      }
    );
    if (!response.ok) return empty(503);
    const result = await response.json<{
      success?: boolean;
      action?: string;
      hostname?: string;
    }>();
    if (
      result.success !== true ||
      result.action !== action ||
      result.hostname !== env.TURNSTILE_HOSTNAME
    )
      return empty(403);
    if (url.pathname === '/v1/renter' && action === 'renter')
      return await register(env, renter.parse(input.renter));
    if (url.pathname === '/v1/verify' && action === 'verify')
      return await verify(env, proof.parse(input.proof));
    return empty(url.pathname === formCheckPath ? 204 : 400);
  } catch {
    return empty(503);
  }
}

export default {
  fetch(request, env) {
    return handle(request, env);
  },
  async scheduled(_event, env) {
    const now = Math.floor(Date.now() / 1000);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM pending_renters WHERE expires_at <= ?').bind(
        now
      ),
      env.DB.prepare('DELETE FROM request_receipts WHERE expires_at <= ?').bind(
        now
      ),
      env.DB.prepare('DELETE FROM rate_limits WHERE bucket < ?').bind(
        Math.floor(now / 300)
      ),
    ]);
  },
} satisfies ExportedHandler<Env>;
