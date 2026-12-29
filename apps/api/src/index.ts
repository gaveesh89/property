import {
  formCheckPath,
  signedForm,
  signingInput,
  validSignature,
} from '@stay-own/shared';

import {comparison} from './comparison';
import { renter, proof,handoff } from '@stay-own/shared/renter';
import {
  register,
  verify,
  stageRegistration,
  hash,
  type RenterEnv,
} from './renter';

import { profile, manage, invitation,recordUsage } from './manage';
import { change, scope,usage } from '@stay-own/shared/manage';
import {
  login,
  confirmFounder,
  founder,
  refreshMatches,
  type FounderEnv,
} from './founder';
import { command } from '@stay-own/shared/founder';
import { landlord, email, edit } from '@stay-own/shared/landlord';
import { ownOffers, saveTerms, verifyLandlord } from './landlord';
const schemas = {
  '/v1/founder_login': signedForm.extend({ email }),
  '/v1/founder_confirm': signedForm.extend({ proof }),
  '/v1/renter': signedForm.extend({ renter,handoff }),
  '/v1/verify': signedForm.extend({ proof }),
  '/v1/landlord': signedForm.extend({ landlord }),
  '/v1/access': signedForm.extend({ email, scope: scope.optional() }),
  '/v1/change': signedForm.extend({ session: proof, change }),
  '/v1/terms': signedForm.extend({ session: proof, edit }),
  [formCheckPath]: signedForm,
} as const;

interface Env extends RenterEnv, FounderEnv {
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
    !(
      Object.hasOwn(schemas, url.pathname) ||
      ['/v1/comparison','/v1/offers', '/v1/profile','/v1/usage', '/v1/invite', '/v1/founder'].includes(
        url.pathname
      )
    ) ||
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
    const receipt = await env.DB.prepare(
      'INSERT OR IGNORE INTO request_receipts VALUES (?, ?)'
    )
      .bind(signature, Number(timestamp) + 301)
      .run();
    if (!receipt.meta.changes) return empty(403);
    if(url.pathname==='/v1/comparison')return comparison(env.DB,input.event);
    if (url.pathname === '/v1/founder') {
      const parsed = command.safeParse(input.command);
      return parsed.success && proof.safeParse(input.session).success
        ? await founder(env, input.session, parsed.data)
        : empty(400);
    }
    if (url.pathname === '/v1/invite')
      return proof.safeParse(input.proof).success
        ? await invitation(env.DB, input.proof)
        : empty(404);
    if (url.pathname === '/v1/usage') {
      const parsed=usage.safeParse(input.event);
      return parsed.success && proof.safeParse(input.session).success ? await recordUsage(env.DB,input.session,parsed.data) : empty(400);
    }
    if (url.pathname === '/v1/profile')
      return proof.safeParse(input.session).success
        ? await profile(env.DB, input.session,env.HELP_RESPONSE_TARGET)
        : empty(401);
    if (url.pathname === '/v1/offers') {
      const session = proof.safeParse(input.session);
      return session.success
        ? await ownOffers(env.DB, session.data)
        : empty(400);
    }
    const schema = schemas[url.pathname as keyof typeof schemas];
    const form = schema.safeParse(input);
    if (!form.success) return empty(400);
    if (!env.TURNSTILE_SECRET || !env.TURNSTILE_HOSTNAME) return empty(503);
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
      metadata?: { result_with_testing_key?: boolean };
    }>();
    // Official test keys return example.com and omit the widget action.
    // Accept that response only for the explicitly configured loopback preview.
    const localWidget = url.protocol === 'http:' && url.hostname === '127.0.0.1' &&
      env.WEB_ORIGIN === 'http://127.0.0.1:3000' && env.TURNSTILE_HOSTNAME === '127.0.0.1' &&
      env.TURNSTILE_SECRET === '1x0000000000000000000000000000000AA' &&
      result.metadata?.result_with_testing_key === true && result.hostname === 'example.com' &&
      result.action === undefined;
    if (result.success !== true ||
      (!localWidget && (result.action !== action || result.hostname !== env.TURNSTILE_HOSTNAME)))
      return empty(403);
    // Correlate only synthetic loopback mail with this signed request.
    if (localWidget && env.EMAIL && typeof input.nonce === 'string') {
      const sender = env.EMAIL;
      env = {
        ...env,
        EMAIL: {
          send: message => sender.send({
            ...message,
            text: message.text + '\n\nLocal request ' + input.nonce,
          }),
        },
      };
    }
    if (url.pathname === '/v1/founder_login' && action === 'founder_login')
      return await login(env, email.parse(input.email));
    if (url.pathname === '/v1/founder_confirm' && action === 'founder_confirm')
      return await confirmFounder(env, proof.parse(input.proof));
    if (url.pathname === '/v1/renter' && action === 'renter')
      return await register(env, renter.parse(input.renter),env.EMAIL,handoff.parse(input.handoff));
    if (url.pathname === '/v1/landlord' && action === 'landlord')
      return await stageRegistration(
        env,
        'landlord',
        landlord.parse(input.landlord)
      );
    if (url.pathname === '/v1/change' && action === 'change')
      return await manage(env, input.session, change.parse(input.change));
    if (url.pathname === '/v1/access' && action === 'access')
      return await stageRegistration(env, 'access', {
        email: email.parse(input.email),
        ...{ scope: input.scope ?? 'landlord' },
      });
    if (url.pathname === '/v1/terms' && action === 'terms')
      return await saveTerms(env.DB, input.session, edit.parse(input.edit));
    if (url.pathname === '/v1/verify' && action === 'verify') {
      const key = await hash(input.proof);
      const pending = await env.DB.prepare(
        'SELECT purpose,payload FROM pending_renters WHERE token_hash=? AND expires_at>unixepoch()'
      )
        .bind(key)
        .first<{ purpose: string; payload: string }>();
      if (!pending) return empty(410);
      return pending.purpose === 'renter'
        ? await verify(env, input.proof)
        : await verifyLandlord(env, key, pending.payload, pending.purpose);
    }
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
    await refreshMatches(env.DB);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM comparison_sessions WHERE expires<=unixepoch()'),
      env.DB.prepare('DELETE FROM comparison_pending WHERE expires<=unixepoch() OR NOT EXISTS(SELECT 1 FROM pending_renters WHERE token_hash=proof_hash)'),
      env.DB.prepare('DELETE FROM comparison_conversions WHERE expires<=unixepoch()'),
      env.DB.prepare('DELETE FROM founder_links WHERE expires_at<=?').bind(now),
      env.DB.prepare('DELETE FROM founder_sessions WHERE expires_at<=?').bind(
        now
      ),
      env.DB.prepare(
        'DELETE FROM landlord_sessions WHERE expires_at <= ?'
      ).bind(now),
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
