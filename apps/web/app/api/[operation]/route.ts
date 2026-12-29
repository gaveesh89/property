import { localInbox } from '../../../lib/local-inbox';
import { cookies } from 'next/headers';
import {
  landlordRequest,
  accessRequest,
  termsRequest,
} from '@stay-own/shared/landlord';
import { proof,comparisonEvent } from '@stay-own/shared/renter';
import { isIP } from 'node:net';
import { sign } from '@stay-own/shared';
import { registerRequest, verifyRequest } from '@stay-own/shared/renter';
import { signedPost } from '../../../lib/check-public-form';

import { changeRequest,usage } from '@stay-own/shared/manage';
import {
  founderLogin,
  founderConfirm,
  command,
} from '@stay-own/shared/founder';
const requests = {
  founder_login: founderLogin,
  founder_confirm: founderConfirm,
  change: changeRequest,
  renter: registerRequest,
  landlord: landlordRequest,
  verify: verifyRequest,
  access: accessRequest,
  terms: termsRequest,
};
const sessionName = 'landlord_session';
export async function GET(
  _req: Request,
  context: { params: Promise<{ operation: string }> }
) {
  const { operation } = await context.params;
  if (
    !['profile', 'offers'].includes(operation) ||
    process.env.RENTER_PREVIEW !== 'true'
  )
    return new Response(null, { status: 404 });
  const session = (await cookies()).get(sessionName)?.value;
  if (!proof.safeParse(session).success)
    return new Response(null, { status: 401 });
  try {
    const response = await signedPost(
      '/v1/' + operation,
      JSON.stringify({ session, nonce: crypto.randomUUID() })
    );
    return new Response(response.body, {
      status: response.status,
      headers: {
        'Cache-Control': 'no-store',
        'Content-Type': 'application/json',
      },
    });
  } catch {
    return new Response(null, { status: 503 });
  }
}
export async function POST(
  req: Request,
  context: { params: Promise<{ operation: string }> }
) {
  const { operation } = await context.params;
  if (
    (!Object.hasOwn(requests, operation) && operation !== 'founder' && operation!=='usage' && operation!=='comparison') ||
    process.env.RENTER_PREVIEW !== 'true'
  )
    return new Response(null, { status: 404 });
  const origin = req.headers.get('origin');
  // Next start can canonicalise a loopback request URL to localhost.
  const numericLoopback = process.env.LOCAL_SYNTHETIC_PREVIEW === 'true' &&
    !process.env.VERCEL && origin === 'http://127.0.0.1:3000' &&
    req.headers.get('host') === '127.0.0.1:3000' && new URL(req.url).origin === 'http://localhost:3000';
  if (
    (origin !== new URL(req.url).origin && !numericLoopback) ||
    !req.headers.get('content-type')?.startsWith('application/json')
  )
    return new Response(null, { status: 403 });
  const ip =
    process.env.VERCEL === '1'
      ? req.headers.get('x-vercel-forwarded-for')
      : '127.0.0.1';
  if (!ip || !isIP(ip)) return new Response(null, { status: 503 });
  try {
    const reader = req.body?.getReader();
    if (!reader) return new Response(null, { status: 400 });
    const decoder = new TextDecoder();
    let raw = '',
      size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 8192) {
        await reader.cancel();
        return new Response(null, { status: 413 });
      }
      raw += decoder.decode(value, { stream: true });
    }
    const data = JSON.parse(raw + decoder.decode());
    if(operation==='comparison'){
     const event=comparisonEvent.safeParse(data);
     if(!event.success)return new Response(null,{status:400});
     const res=await signedPost('/v1/comparison',JSON.stringify({event:event.data,nonce:crypto.randomUUID()}));
     return new Response(null,{status:res.status});
    }
    if (operation==='usage') {
      const session=(await cookies()).get(sessionName)?.value;
      const event=usage.safeParse(data);
      if (!proof.safeParse(session).success || !event.success) return new Response(null,{status:400});
      const result=await signedPost('/v1/usage',JSON.stringify({session,event:event.data,nonce:crypto.randomUUID()}));
      return new Response(null,{status:result.status});
    }
    if (operation === 'founder') {
      const session = (await cookies()).get('founder_session')?.value;
      if (!proof.safeParse(session).success)
        return new Response(null, { status: 401 });
      const cmd = command.safeParse(data);
      if (!cmd.success) return new Response(null, { status: 400 });
      const result = await signedPost(
        '/v1/founder',
        JSON.stringify({
          session,
          nonce: crypto.randomUUID(),
          command: cmd.data,
        })
      );
      if (cmd.data.kind === 'logout' && result.ok)
        (await cookies()).set('founder_session', '', {
          httpOnly: true,
          secure: true,
          sameSite: 'strict',
          path: '/api/founder',
          maxAge: 0,
        });
      return new Response(result.body, {
        status: result.status,
        headers: {
          'Cache-Control': 'no-store',
          'Content-Type':
            result.headers.get('Content-Type') ?? 'application/json',
        },
      });
    }
    const parsed = requests[operation as keyof typeof requests].safeParse(data);
    if (!parsed.success) return new Response(null, { status: 400 });
    const { challenge, ...payload } = parsed.data;
    const email =
      'renter' in payload
        ? payload.renter.email
        : 'landlord' in payload
          ? payload.landlord.email
          : 'email' in payload
            ? payload.email
            : null;
    if (email && !email.endsWith('@example.com'))
      return new Response(null, { status: 400 });
    const session =
      'edit' in payload || 'change' in payload
        ? (await cookies()).get(sessionName)?.value
        : undefined;
    if (
      ('edit' in payload || 'change' in payload) &&
      !proof.safeParse(session).success
    )
      return new Response(null, { status: 401 });
    const secret = process.env.WORKER_HMAC_SECRET ?? '';
    const identity = email
      ? 'email:' + email
      : 'proof:' + ('proof' in payload ? payload.proof : session);
    const body = {
      action: operation,
      token: challenge,
      nonce: crypto.randomUUID(),
      ipKey: await sign(secret, 'ip:' + ip),
      emailKey: await sign(secret, identity),
      ...payload,
      session,
    };
    const response = await signedPost('/v1/' + operation, JSON.stringify(body));
    if (email && response.status === 202) {
      const letter = await localInbox(req, operation, email, body.nonce);
      if (letter) return letter;
    }
    if (operation === 'founder_confirm' && response.ok) {
      const data = await response.json();
      (await cookies()).set('founder_session', proof.parse(data.session), {
        httpOnly: true,
        secure: true,
        sameSite: 'strict',
        path: '/api/founder',
        maxAge: 28800,
      });
      return new Response(null, {
        status: 204,
        headers: { 'Cache-Control': 'no-store' },
      });
    }
    if (operation === 'verify' && response.ok) {
      const value = await response.json();
      if (
        value.role === 'landlord' ||
        value.role === 'management' ||
        value.role === 'renter'
      ) {
        const credential = proof.parse(value.session);
        (await cookies()).set(sessionName, credential, {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'strict',
          path: '/api',
          maxAge: 1800,
        });
        if (value.role === 'renter') {
          const { firstName, routes, firstChoice, outside, next, existing, helpOnly } = value;
          return Response.json(
            { firstName, routes, firstChoice, outside, next, existing, helpOnly, searchDraft:value.searchDraft, requestedSearch: value.requestedSearch, addPurchase: value.addPurchase || undefined },
            { headers: { 'Cache-Control': 'no-store' } }
          );
        }
        return Response.json(
          {
            role: value.role,
            property: value.property,
            name: value.name,
            outside: value.outside,
          },
          { headers: { 'Cache-Control': 'no-store' } }
        );
      }
      return Response.json(value, { headers: { 'Cache-Control': 'no-store' } });
    }
    return new Response(response.body, {
      status: response.status,
      headers: {
        'Cache-Control': 'no-store',
        'Content-Type': 'application/json',
      },
    });
  } catch {
    return new Response(null, { status: 503 });
  }
}
