import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { formCheckPath, sign, signingInput } from '@stay-own/shared';
import { checkPublicForm } from '../../web/lib/check-public-form.ts';

const secret = randomBytes(32).toString('hex');
const origin = 'https://worker.example.com';
const input = { email: 'Renter@example.com', action: 'renter', token: 'synthetic-challenge' };
let mf, db;
let provider;
let verifications = 0;

before(async () => {
  mf = new Miniflare(convertV4MiniflareOptions({
    modules: true, scriptPath: fileURLToPath(new URL('../.wrangler/build/index.js', import.meta.url)),
    compatibilityDate: '2026-12-01', d1Databases: ['DB'],
    bindings: { WORKER_HMAC_SECRET: secret, TURNSTILE_SECRET: 'synthetic', TURNSTILE_HOSTNAME: 'pilot.example.com' },
    outboundService: async request => {
      assert.equal(request.url, 'https://challenges.cloudflare.com/turnstile/v0/siteverify');
      assert.equal((await request.formData()).get('response'), input.token);
      verifications++;
      return Response.json(provider);
    }
  }));
  db = await mf.getD1Database('DB');
  const sql = readFileSync(new URL('../migrations/0001_foundation.sql', import.meta.url), 'utf8');
  const statements = sql.replace(/^--.*$/gm, '').trim().split(/;\s*(?=CREATE )/);
  await db.batch(statements.map(s => db.prepare(s)));
  process.env.WORKER_ORIGIN = origin;
  process.env.WORKER_HMAC_SECRET = secret;
});
after(async () => { await mf?.dispose(); });

async function envelope(ip, email, timestamp = Math.floor(Date.now() / 1000).toString()) {
  const body = JSON.stringify({
    action: 'renter', token: input.token, ipKey: await sign(secret, 'ip:' + ip),
    emailKey: await sign(secret, 'email:' + email), nonce: crypto.randomUUID()
  });
  return { method: 'POST', body, headers: {
    'X-Timestamp': timestamp, 'X-Signature': await sign(secret, signingInput(timestamp, body))
  } };
}
const send = request => mf.dispatchFetch(origin + formCheckPath, request);
const accepted = { success: true, hostname: 'pilot.example.com', action: 'renter' };

test('server-only web gate signs a validated request and the Worker checks it against D1 and Siteverify', async t => {
  provider = accepted;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(String(url), origin + formCheckPath);
    assert.ok(!options.body.includes('@') && !options.body.includes('192.0.2.1'));
    return mf.dispatchFetch(String(url), options);
  });
  assert.equal(await checkPublicForm(input, '192.0.2.1'), true);
  assert.equal(await checkPublicForm({ ...input, extra: true }, '192.0.2.1'), false);
  assert.equal(await checkPublicForm(input, 'unknown'), false);
  assert.equal(await db.prepare('SELECT COUNT(*) FROM contacts').first('COUNT(*)'), 0);
});
test('invalid, expired and repeated signed requests cannot reach the provider', async () => {
  provider = accepted;
  const count = verifications;
  assert.equal((await send({method: 'POST'})).status, 403);
  assert.equal((await send(await envelope('a','b','1000000000'))).status, 403);
  const request = await envelope('a','b');
  assert.equal((await send({...request, body: request.body + ' '})).status, 403);
  assert.equal((await send(request)).status, 204);
  assert.equal((await send(request)).status, 403);
  assert.equal(verifications, count + 1);
});
test('server requires a successful challenge for this hostname and action', async () => {
  for (const invalid of [{...accepted, success:false},{...accepted, action:'landlord'},{...accepted, hostname:'elsewhere.example.com'}]) {
    provider = invalid;
    assert.equal((await send(await envelope('challenge','challenge'))).status, 403);
  }
});
test('email and IP limits apply independently', async () => {
  provider = accepted;
  for (let n = 0; n < 6; n++) {
    assert.equal((await send(await envelope('email-test-' + n, 'shared-email'))).status, n < 5 ? 204 : 429);
  }
  for (let n = 0; n < 21; n++) {
    assert.equal((await send(await envelope('shared-ip', 'ip-test-' + n))).status, n < 20 ? 204 : 429);
  }
});
test('consent is append-only and introductions are disabled at database level', async () => {
  await db.prepare("INSERT INTO contacts VALUES ('sample','sample@example.com','Example',NULL,'unverified',1)").run();
  await db.prepare("INSERT INTO consent_events(contact_id,purpose,granted,wording_version,timestamp) VALUES ('sample','service',1,'draft',1)").run();
  await assert.rejects(db.prepare("UPDATE consent_events SET granted=0").run(), /append consent/);
  await assert.rejects(db.prepare('DELETE FROM consent_events').run(), /append consent/);
  await assert.rejects(db.prepare("INSERT INTO introductions VALUES ('sample','sample',1,2,1)").run(), /introductions disabled/);
  await db.prepare("DELETE FROM contacts WHERE id='sample'").run();
  assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM consent_events').first('n'), 0);
});
