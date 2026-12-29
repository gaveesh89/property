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
    bindings: { PILOT_POSTCODES:'SW1A 1AA', WORKER_HMAC_SECRET: secret, TURNSTILE_SECRET: 'synthetic', TURNSTILE_HOSTNAME: 'pilot.example.com' },
    outboundService: async request => {
      assert.equal(request.url, 'https://challenges.cloudflare.com/turnstile/v0/siteverify');
      assert.equal((await request.formData()).get('response'), input.token);
      verifications++;
      return Response.json(provider);
    }
  }));
  db = await mf.getD1Database('DB');
  const baseSql = readFileSync(new URL('../migrations/0001_foundation.sql', import.meta.url), 'utf8');
  const sql = baseSql + '\n' + readFileSync(new URL('../migrations/0002_renter_verification.sql', import.meta.url), 'utf8');
  const landlordSql = readFileSync(new URL('../migrations/0003_landlord.sql',import.meta.url),'utf8');
  const statements = (sql+"\n"+landlordSql).replace(/^--.*$/gm, '').trim().split(/;\s*(?=CREATE |ALTER )/);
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

test('verification saves one renter with all routes, checks consent and never sends to another address', async () => {
  const {register,verify} = await import('../src/renter.ts');
  const messages=[];
  const env={DB:db,EMAIL_FROM:'pilot@example.com',WEB_ORIGIN:'https://pilot.example.com',PILOT_POSTCODES:'SW1A 1AA'};
  const sample={email:'journey@example.com',firstName:'Example',firstChoice:'new_build',adult:true,privacy:true,marketing:false,
    new_build:{areas:'North London',timing:'1-2y'},buy_current:{postcode:'M1 1AA',timing:'not_sure',discussed:'no',optionsFirst:true},
    rent_to_buy:{areas:'South London',timing:'2y+',location:'either',move:'maybe'}};
  const sender={send:async message=>{messages.push(message);}};
  const enrol=async data=>{
    const response=await register(env,data,sender);
    assert.equal(response.status,202);
    assert.equal(await response.text(),'');
    const email=messages.at(-1);
    assert.equal(email.to,sample.email);
    return email.text.match(/verify#([a-f0-9]{64})/)[1];
  };
  const link=await enrol(sample);
  assert.equal(await db.prepare('SELECT count(*) AS n FROM contacts').first('n'),0);
  // Verify through the signed Worker operation, including its Turnstile check.
  provider={...accepted,action:'verify'};
  const workerConfirm=async ()=>{
    const payload={action:'verify',token:input.token,proof:link,ipKey:await sign(secret,'verify-ip'),emailKey:await sign(secret,'verify-key'),nonce:crypto.randomUUID()};
    const body=JSON.stringify(payload),timestamp=String(Math.floor(Date.now()/1000)),path='/v1/verify';
    return mf.dispatchFetch(origin+path,{method:'POST',body,headers:{'X-Timestamp':timestamp,'X-Signature':await sign(secret,signingInput(timestamp,body,path))}});
  };
  assert.equal((await mf.dispatchFetch(origin+'/v1/verify')).status,404);
  const confirmations=await Promise.all([workerConfirm(),workerConfirm()]);
  assert.deepEqual(confirmations.map(r=>r.status).sort(),[200,410]);
  const saved=await confirmations.find(r=>r.status===200).json();
  assert.equal(saved.firstChoice,'new_build');assert.equal(saved.routes.length,3);assert.equal(saved.outside,true);
  const duplicate=await enrol({...sample,firstName:'Changed'});
  assert.deepEqual(await (await verify(env,duplicate)).json(),saved);
  assert.equal(await db.prepare('SELECT count(*) AS n FROM consent_events').first('n'),2);
  assert.equal(await db.prepare("SELECT granted FROM consent_events WHERE purpose='marketing'").first('granted'),0);
  assert.equal(await db.prepare('SELECT count(*) AS n FROM properties').first('n'),0);
  const expired=await enrol(sample);
  await db.prepare('UPDATE pending_renters SET expires_at=0').run();
  assert.equal((await verify(env,expired)).status,410);
  assert.equal(messages.length,3);
});

test('a verified landlord can rank routes, return to owned terms and request help privately',async()=>{
 const {stageRegistration,hash,verify,register}=await import('../src/renter.ts');
 const {verifyLandlord,ownOffers,saveTerms}=await import('../src/landlord.ts');
 const {landlord,terms}=await import('@stay-own/shared/landlord');
 const emails=[];
 const env={DB:db,EMAIL_FROM:'pilot@example.com',WEB_ORIGIN:'https://pilot.example.com',EMAIL:{send:async m=>emails.push(m)}};
 const sample={address:{building:'17',street:'Example Street',unit:'2',postcode:'M1 1AA'},routes:['sell_to_tenant','later_purchase','sell'],type:'flat',occupancy:'tenanted',name:'Example Owner',email:'owner@example.com',authorised:true,privacy:true,marketing:false};
 async function confirm(data,purpose='landlord'){
  assert.equal((await stageRegistration(env,purpose,data)).status,202);
  const proof=emails.at(-1).text.match(/verify#([a-f0-9]{64})/)[1];
  const key=await hash(proof);
  return verifyLandlord(env,key,JSON.stringify(data),purpose);
 }
 assert.equal(landlord.safeParse({...sample,occupancy:'vacant'}).success,false);
 assert.equal(landlord.safeParse({...sample,routes:['sell','sell']}).success,false);
 const first=await (await confirm(sample)).json();
 assert.equal(first.role,'landlord');
 const read=async session=>(await ownOffers(db,session)).json();
 const offers=await read(first.session);
 assert.deepEqual(offers.map(o=>o.route),sample.routes);
 assert.ok(offers.every(o=>o.terms===null && o.status==='none'));
 const gift={route:'sell_to_tenant',concession:{stance:'offer',unit:'percentage',value:5,basis:'asking_price',figure:300000,until:'2028-12-01',action:'express_interest'}};
 const save=async (i,t)=>saveTerms(db,first.session,{intent:'save',offerId:offers[i].id,terms:terms.parse(t)});
 assert.equal((await save(0,gift)).status,204);
 assert.equal((await save(1,{route:'later_purchase',tenant:'future',months:12,prior:'yes',decisionMonths:3,price:'valuation_at_time',sale:'decides_later',after:'continue_renting'})).status,204);
 assert.equal((await save(2,{route:'sell',window:'6-12m',sitting:'no'})).status,204);
 for(let i=0;i<2;i++)assert.equal((await saveTerms(db,first.session,{intent:'help',offerId:offers[0].id})).status,204);
 assert.equal(await db.prepare("SELECT count(*) AS n FROM follow_ups WHERE purpose='help_with_terms' AND completed_at IS NULL").first('n'),1);
 assert.equal((await save(0,gift)).status,204);
 assert.equal(await db.prepare('SELECT count(*) AS n FROM follow_ups WHERE completed_at IS NULL').first('n'),0);
 const other=await (await confirm({...sample,email:'another@example.com'})).json();
 assert.equal((await saveTerms(db,other.session,{intent:'help',offerId:offers[0].id})).status,404);
 assert.deepEqual((await read(other.session)).map(o=>o.terms),[null,null,null]);
 await confirm(sample);
 assert.equal((await read(first.session)).length,3);
 await confirm({...sample,address:{...sample.address,unit:'3'},routes:['sell']});
 const resumed=await (await confirm({email:sample.email},'access')).json();
 assert.equal((await read(resumed.session)).length,4);
 const before=await read(first.session);
 const renter={firstName:'Example',email:sample.email,firstChoice:'buy_current',buy_current:{postcode:'M1 1AA',timing:'not_sure',discussed:'no',optionsFirst:true},address:sample.address,adult:true,privacy:true,marketing:false};
 await register(env,renter);
 assert.equal((await verify(env,emails.at(-1).text.split('/verify#')[1].slice(0,64))).status,200);
 assert.deepEqual(await read(first.session),before);
 assert.equal((await ownOffers(db,'0'.repeat(64))).status,401);
 await db.prepare('UPDATE landlord_sessions SET expires_at=0').run();
 assert.equal((await ownOffers(db,resumed.session)).status,401);
});
