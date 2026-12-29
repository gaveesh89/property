import test from 'node:test';
import assert from 'node:assert/strict';
import { localInbox } from '../apps/web/lib/local-inbox.ts';

const origin = 'http://127.0.0.1:3000';
const worker = 'http://127.0.0.1:8787';
const email = 'pilot@example.com';
const token = 'a'.repeat(64);
const nonce = crypto.randomUUID();
const request = (from = origin, host = '127.0.0.1:3000') =>
  new Request(origin, { headers: { origin: from, host } });

test('the inbox is confined to explicit local synthetic requests', async (t) => {
  t.mock.method(globalThis, 'fetch', () => {
    throw Error('Unexpected mailbox request');
  });
  const read = (req = request(), to = email) =>
    localInbox(req, 'access', to, nonce);
  process.env.WORKER_ORIGIN = worker;
  process.env.RENTER_PREVIEW = 'true';
  process.env.LOCAL_SYNTHETIC_PREVIEW = 'false';
  assert.equal(await read(), null);
  process.env.LOCAL_SYNTHETIC_PREVIEW = 'true';
  process.env.VERCEL = '1';
  assert.equal(await read(), null);
  delete process.env.VERCEL;
  assert.equal(await read(request('https://preview.example.com')), null);
  assert.equal(await read(request(origin, 'preview.example.com')), null);
  assert.equal(await read(request(), 'user@example.org'), null);
  process.env.WORKER_ORIGIN = 'https://worker.example.com';
  assert.equal(await read(), null);
  assert.equal(fetch.mock.callCount(), 0);
});

test('only a matching new letter is returned and mailbox failures preserve normal delivery', async (t) => {
  Object.assign(process.env, {
    WORKER_ORIGIN: worker,
    RENTER_PREVIEW: 'true',
    LOCAL_SYNTHETIC_PREVIEW: 'true',
  });
  delete process.env.VERCEL;
  let message = {
    worker: 'stay-own-api-local',
    to: [email],
    messageId: 'id',
    subject: 'Verify your Stay & Own email',
    text: origin + '/verify#' + token + '\n\nLocal request ' + nonce,
  };
  t.mock.method(globalThis, 'fetch', async (url) =>
    Response.json({ result: url.includes('?') ? message : [message] })
  );
  const read = (action = 'renter', id = nonce) =>
    localInbox(request(), action, email, id);
  for (const action of ['renter', 'landlord']) {
    const res = await read(action);
    assert.equal(res.status, 202);
    assert.match(res.headers.get('cache-control'), /no-store/);
    assert.deepEqual(await res.json(), { email, token });
  }
  assert.equal(await read('founder_login'), null);
  assert.equal(await read('renter', crypto.randomUUID()), null);
  message.to = ['other@example.com'];
  assert.equal(await read(), null);
  message.to = [email];
  message.text = message.text.replace(origin, 'https://example.com');
  assert.equal(await read(), null);
  fetch.mock.mockImplementation(async () => {
    throw Error('offline');
  });
  assert.equal(await read(), null);
});
