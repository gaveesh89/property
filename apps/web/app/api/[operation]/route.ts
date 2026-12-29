import { isIP } from 'node:net';
import { sign } from '@stay-own/shared';
import { registerRequest, verifyRequest } from '@stay-own/shared/renter';
import { signedPost } from '../../../lib/check-public-form';

export async function POST(
  req: Request,
  context: { params: Promise<{ operation: string }> }
) {
  const { operation } = await context.params;
  if (
    !['renter', 'verify'].includes(operation) ||
    process.env.RENTER_PREVIEW !== 'true'
  )
    return new Response(null, { status: 404 });
  if (
    req.headers.get('origin') !== new URL(req.url).origin ||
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
    const parsed =
      operation === 'renter'
        ? registerRequest.safeParse(data)
        : verifyRequest.safeParse(data);
    if (!parsed.success) return new Response(null, { status: 400 });
    const entry = parsed.data;
    if ('renter' in entry && !entry.renter.email.endsWith('@example.com'))
      return new Response(null, { status: 400 });
    const secret = process.env.WORKER_HMAC_SECRET ?? '';
    const body = {
      action: operation,
      token: entry.challenge,
      nonce: crypto.randomUUID(),
      ipKey: await sign(secret, 'ip:' + ip),
      emailKey: await sign(
        secret,
        'renter' in entry
          ? 'email:' + entry.renter.email
          : 'proof:' + entry.proof
      ),
      ...('renter' in entry
        ? { renter: entry.renter }
        : { proof: entry.proof }),
    };
    const response = await signedPost('/v1/' + operation, JSON.stringify(body));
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
