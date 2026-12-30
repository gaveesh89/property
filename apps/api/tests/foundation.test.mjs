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
  const manageSql=readFileSync(new URL('../migrations/0004_management.sql',import.meta.url),'utf8');
  const statements = (sql+"\n"+landlordSql+"\n"+manageSql).replace(/^--.*$/gm, '').trim().split(/;\s*(?=CREATE |ALTER |UPDATE properties SET owner_address_key)/);
  await db.batch(statements.map(s => db.prepare(s)));
  const founderSql=readFileSync(new URL('../migrations/0005_founder.sql',import.meta.url),'utf8');
  await db.batch(founderSql.split('-- statement').map(s=>db.prepare(s.trim())));
  const checkSql=readFileSync(new URL('../migrations/0006_private_address_check.sql',import.meta.url),'utf8');
  await db.batch(checkSql.split('-- statement').map(s=>db.prepare(s.trim())));
  const versionsSql=readFileSync(new URL('../migrations/0007_proposal_versions.sql',import.meta.url),'utf8');
  await db.batch(versionsSql.split('-- statement').map(s=>db.prepare(s.trim())));
  const reviewSql=readFileSync(new URL('../migrations/0008_case_review.sql',import.meta.url),'utf8');
  await db.batch(reviewSql.split('-- statement').map(s=>db.prepare(s.trim())));
  const checksSql=readFileSync(new URL('../migrations/0009_renter_checks.sql',import.meta.url),'utf8');
  await db.batch(checksSql.split('-- statement').map(s=>db.prepare(s.trim())));
  const searchSql=readFileSync(new URL('../migrations/0010_search_preferences.sql',import.meta.url),'utf8');
  await db.batch(searchSql.split('-- statement').map(s=>db.prepare(s.trim())));
  const founderStage=readFileSync(new URL('../migrations/0011_founder_opportunities.sql',import.meta.url),'utf8');
  await db.batch(founderStage.split('-- statement').map(s=>db.prepare(s.trim())));
  const helpSql=readFileSync(new URL('../migrations/0012_help_enquiries.sql',import.meta.url),'utf8');
  await db.batch(helpSql.split('-- statement').map(s=>db.prepare(s.trim())));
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
  await assert.rejects(db.prepare("INSERT INTO introductions VALUES ('sample','sample',1,2,1)").run(), /current proposal permissions required/);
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
  const repeated=await (await verify(env,duplicate)).json();
  assert.equal(repeated.existing,true);
  assert.notEqual(repeated.session,saved.session);
  assert.deepEqual({...repeated,session:saved.session,existing:false},saved);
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
 const invitationHash='landlord-comparison-version-test';
 await db.prepare('INSERT INTO invitations VALUES(?,?,unixepoch()+60,NULL)').bind(invitationHash,offers[0].id).run();
 assert.equal((await save(2,{route:'sell',window:'6-12m',sitting:'yes',indicativePrice:500000})).status,204);
 assert.equal((await read(first.session))[2].status,'usable');
 assert.equal(await db.prepare('SELECT count(*) n FROM proposal_versions WHERE offer_id=?').bind(offers[2].id).first('n'),2);
 assert.ok(await db.prepare('SELECT revoked_at FROM invitations WHERE token_hash=?').bind(invitationHash).first('revoked_at'));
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

test('management isolates role data and removes identifying records on deletion',async()=>{
 const {register,stageRegistration,verify,hash}=await import('../src/renter.ts');
 const {verifyLandlord,ownOffers}=await import('../src/landlord.ts');
 const {manage,invitation,profile}=await import('../src/manage.ts');
 const messages=[];
 const env={DB:db,EMAIL_FROM:'pilot@example.com',WEB_ORIGIN:'https://pilot.example.com',EMAIL:{send:async m=>messages.push(m)}};
 const email='manage@example.com';
 const owner={name:'Sample',email,authorised:true,privacy:true,marketing:false,type:'flat',occupancy:'tenanted',routes:['sell_to_tenant','sell'],address:{building:'52',unit:'9',street:'Example Lane',postcode:'M1 1AA'}};
 const link=()=>messages.at(-1).text.match(/verify#([a-f0-9]{64})/)[1];
 async function establish(purpose,data){await stageRegistration(env,purpose,data);const res=await verifyLandlord(env,await hash(link()),JSON.stringify(data),purpose);assert.equal(res.status,200);return (await res.json()).session;}
 const ownerSession=await establish('landlord',owner);
 const offers=await (await ownOffers(db,ownerSession)).json(), offerId=offers[0].id;
 const invite=async()=>{const r=await manage(env,ownerSession,{kind:'invite',offerId});assert.equal(r.status,200);return (await r.json()).path.split('/').pop();};
 const token=await invite(); assert.match(token,/^[0-9a-f]{64}$/);
 const publicData=async()=> (await invitation(db,token)).json();
 const original=await publicData();assert.deepEqual(Object.keys(original).sort(),['district','routes','street','type']);assert.equal(original.district,'M1');assert.equal(original.street,'Example Lane');
 const prefs={email,firstName:'Sample',firstChoice:'buy_current',buy_current:{postcode:'M1 1AA',timing:'not_sure',discussed:'no',optionsFirst:false},address:owner.address,adult:true,privacy:true,marketing:false};
 await register(env,prefs);assert.equal((await verify(env,link())).status,200);
 assert.deepEqual(await publicData(),original);
 assert.deepEqual(await (await ownOffers(db,ownerSession)).json(),offers);
 assert.equal((await (await profile(db,ownerSession)).json()).renter,undefined);
 const renterSession=await establish('access',{scope:'renter',email});
 assert.equal((await ownOffers(db,renterSession)).status,401);
 assert.deepEqual((await (await profile(db,renterSession)).json()).renter,prefs);
 assert.equal((await manage(env,ownerSession,{kind:'preferences',renter:prefs})).status,403);
 const next={...prefs,marketing:true,buy_current:{...prefs.buy_current,timing:'6-12m'},address:{...prefs.address,unit:'8'}};
 assert.equal((await manage(env,renterSession,{kind:'preferences',renter:next})).status,204);
 assert.deepEqual((await (await profile(db,renterSession)).json()).renter,next);
 assert.equal((await manage(env,renterSession,{kind:'preferences',renter:{...next,privateCheck:true}})).status,204);
 assert.equal((await (await profile(db,renterSession)).json()).renter.privateCheck,true);
 assert.equal((await manage(env,ownerSession,{kind:'cancel_check'})).status,403);
 assert.equal((await manage(env,renterSession,{kind:'cancel_check'})).status,204);
 assert.deepEqual((await (await profile(db,renterSession)).json()).renter,next);
 for(const task of ['help','reminder']){
   const request={kind:'decision_task',task,requested:true};
   assert.equal((await manage(env,ownerSession,request)).status,403);
   assert.equal((await manage(env,renterSession,request)).status,204);
   assert.equal((await manage(env,renterSession,request)).status,204);
   const purpose=task==='help'?'renter_decision_help':'renter_reminder';
   const count=()=>db.prepare('SELECT count(*) AS n FROM follow_ups WHERE purpose=? AND completed_at IS NULL').bind(purpose).first('n');
   assert.equal(await count(),1);
   assert.equal((await manage(env,renterSession,{...request,requested:false})).status,204);
   assert.equal(await count(),0);
 }
 await manage(env,ownerSession,{kind:'revoke',offerId});
 assert.equal((await invitation(db,token)).status,404);
 const expired=await invite();await db.prepare('UPDATE invitations SET expires_at=0 WHERE token_hash=?').bind(await hash(expired)).run();
 assert.equal((await invitation(db,expired)).status,404);
 const replaced=await invite();
 assert.equal((await manage(env,ownerSession,{kind:'property',offerId,property:{address:{...owner.address,street:'Revised Example Lane'},type:'house',occupancy:'tenanted',routes:['sell','sell_to_tenant']}})).status,204);
 assert.equal((await invitation(db,replaced)).status,404);
 const sorted=await (await ownOffers(db,ownerSession)).json();assert.deepEqual(sorted.map(x=>x.route),['sell','sell_to_tenant']);assert.equal(sorted[0].type,'house');
 const live=await invite(); await stageRegistration(env,'access',{email,scope:'landlord'});
 const pending=await hash(link());
 assert.equal((await manage(env,renterSession,{kind:'withdraw'})).status,204);
 assert.equal((await invitation(db,live)).status,404);assert.equal((await profile(db,ownerSession)).status,401);
 assert.equal(await db.prepare('SELECT token_hash FROM pending_renters WHERE token_hash=?').bind(pending).first(),null);
 const deleteSession=await establish('access',{email,scope:'renter'});
 assert.equal((await (await profile(db,deleteSession)).json()).status,'withdrawn');
 assert.equal((await manage(env,deleteSession,{kind:'marketing',enabled:true})).status,403);
 const removed=await db.prepare('SELECT total FROM deletion_counts').first('total');
 assert.equal((await manage(env,deleteSession,{kind:'delete'})).status,204);
 assert.equal(await db.prepare('SELECT id FROM contacts WHERE email_normalised=?').bind(email).first(),null);
 assert.equal(await db.prepare("SELECT id FROM properties WHERE street IN ('Example Lane','Revised Example Lane')").first(),null);
 assert.equal(await db.prepare('SELECT total FROM deletion_counts').first('total'),(removed??0)+1);
 assert.equal((await manage(env,deleteSession,{kind:'delete'})).status,401);
});

test('founder sessions, private unit matching, consent gates, exports and active counts', async () => {
  const {login,confirmFounder,founder}=await import('../src/founder.ts');
  const messages=[];
  const env={DB:db,ADMIN_EMAILS:'pilot@example.com',EMAIL_FROM:'test@example.com',WEB_ORIGIN:'https://preview.example.com', EMAIL:{send:async m=>messages.push(m)}};
  const sql=(q,...args)=>db.prepare(q).bind(...args);
  await login(env,'unknown@example.com');
  assert.equal(messages.length,0);
  await login(env,'pilot@example.com');
  const proof=messages[0].text.match(/admin#([0-9a-f]+)/)[1];
  assert.notEqual(await sql('SELECT proof_hash FROM founder_links').first('proof_hash'),proof);
  const {session}=await (await confirmFounder(env,proof)).json();
  assert.equal((await confirmFounder(env,proof)).status,403);
  const act=(cmd,e=env)=>founder(e,session,cmd);
  const view=async tab=>(await act({kind:'view',tab,page:0})).json();
  const baseline=(await view('people')).counts;
  assert.equal((await act({kind:'view',tab:'people',page:0},{...env,ADMIN_EMAILS:''})).status,401);
  for(const id of ['demo-r','demo-l'])await sql("INSERT INTO contacts VALUES(?,?,?,1,'active',1)",id,id+'@example.com',id).run();
  for(const [id,unit] of [['home','Flat 2'],['same','Unit 2'],['different','3'],['ambiguous',null],['postcode',null]]){
    await sql("INSERT INTO properties(id,postcode,postcode_district,building,street,flat_unit) VALUES(?,'ZZ1 1ZZ','ZZ1',?,'Example Road',?)",id,id==='postcode'?null:'18',unit).run();
    if(id!=='home')await sql("INSERT INTO landlord_offers(id,contact_id,property_id,rank,route,terms_status) VALUES(?,'demo-l',?,1,'sell','usable')",id,id).run();
  }
  await sql("INSERT INTO renter_homes(contact_id,property_id,postcode) VALUES('demo-r','home','ZZ1 1ZZ')").run();
  for(const [route,rank] of [['buy_current',1],['new_build',0]])await sql("INSERT INTO renter_interests(id,contact_id,route,is_first_choice,timing,areas) VALUES(?,'demo-r',?,?,'not_sure',?)",'demo-'+route,route,rank,rank?null:JSON.stringify(['London'])).run();
  const {manage}=await import('../src/manage.ts');
  const {hash}=await import('../src/renter.ts');
  const renterToken=randomBytes(32).toString('hex');
  await sql("INSERT INTO landlord_sessions VALUES(?,'demo-r',unixepoch()+1800,'renter')",await hash(renterToken)).run();
  for(const granted of [true,true,false,true]){
    assert.equal((await manage(env,renterToken,{kind:'approach',granted})).status,204);
    const queue=(await view('approaches')).rows.filter(r=>r.name==='demo-r');
    assert.equal(queue.length,granted?1:0);
  }
  const task=(await view('approaches')).rows.find(r=>r.name==='demo-r');
  assert.equal((await act({kind:'complete_task',id:task.id,recipient:true,scope:true})).status,204);
  assert.equal((await view('possible')).rows.filter(r=>r.renter==='demo-r').length,0);
  await sql("UPDATE renter_homes SET check_requested=1 WHERE contact_id='demo-r'").run();
  assert.equal((await view('possible')).rows.filter(r=>r.renter==='demo-r').length,0);
  await sql("INSERT INTO opportunity_events(contact_id,property_id,decision) VALUES('demo-r','home','activate')").run();
  const matched=(await view('possible')).rows.filter(r=>r.renter==='demo-r');
  assert.deepEqual(matched.map(r=>r.status).sort(),['needs_check','possible_match']);
  const {id}=matched.find(r=>r.status==='possible_match');
  const before=(await view('people')).counts;
  assert.equal(before.renters,baseline.renters+1);
  assert.equal(before.properties,baseline.properties+4);
  assert.equal(before.usable,baseline.usable);
  await sql("UPDATE properties SET occupancy='tenanted' WHERE id='same'").run();
  const save=price=>sql("UPDATE landlord_offers SET terms_json=? WHERE id='same'",JSON.stringify({route:'sell',sitting:'yes',window:'0-6m',indicativePrice:price})).run();
  await save(500000);
  const checks={authority:'confirmed',buyer:'confirmed',route:'confirmed',price:'confirmed',action:'confirmed',timing:'incompatible',finance:'unknown'};
  const review=async()=> {
    const row=(await view('transactions')).rows.find(r=>r.id===id);
    assert.equal((await act({kind:'review',id,status:'confirmed',previous:row.review_id,version:row.version,checks})).status,204);
    return (await view('transactions')).rows.find(r=>r.id===id).review_id;
  };
  let code=await review();
  const landlordToken=randomBytes(32).toString('hex');
  await sql("INSERT INTO landlord_sessions VALUES(?,'demo-l',unixepoch()+1800,'landlord')",await hash(landlordToken)).run();
  const {profile:dashboardProfile}=await import('../src/manage.ts');
  const approved=async()=> (await (await dashboardProfile(db,renterToken)).json()).approved;
  const decide=(token,granted=true)=>manage(env,token,{kind:'decide_permission',review:code,granted});
  assert.equal((await decide(renterToken)).status,409);
  checks.timing='confirmed';
  code=await review();
  assert.equal((await decide(landlordToken)).status,409);
  assert.equal((await manage(env,landlordToken,{kind:'preview_permission',review:code})).status,404);
  const release=async()=>{
   const deliver=()=>act({kind:'deliver',id,review:code,disclosure:true});
   assert.equal((await decide(renterToken)).status,409);
   assert.equal((await deliver()).status,204);
   assert.equal((await deliver()).status,409);
   const account=async()=> (await (await dashboardProfile(db,renterToken)).json()).notices;
   assert.equal((await account())[0].terms,null);
   assert.equal((await manage(env,renterToken,{kind:'notice_response',review:code,response:'discuss'})).status,409);
   assert.equal((await manage(env,renterToken,{kind:'open_notice',review:code,resident:true,interested:true})).status,204);
   assert.ok((await account())[0].terms);
   assert.equal((await manage(env,renterToken,{kind:'notice_response',review:code,response:'discuss'})).status,204);
  };
  const deliverLater=programme=>act({kind:'deliver',id,review:code,disclosure:true,programme});
  const later=async(months,prior)=>{
    const terms={route:'later_purchase',months,prior,tenant:'current',decisionMonths:3,price:'valuation_at_time',sale:'decides_later',after:'discuss'};
    await sql("UPDATE landlord_offers SET route='later_purchase',terms_json=? WHERE id='same'",JSON.stringify(terms)).run();
    code=await review();
    return (await view('opportunities')).rows.find(r=>r.id===id);
  };
  await sql("INSERT INTO occupancy VALUES('home',strftime('%Y-%m','now','start of month','-30 months'))").run();
  assert.equal((await later(36,'yes')).months_remaining,6);
  assert.equal((await deliverLater()).status,409);
  assert.equal((await later(24,'yes')).months_remaining,0);
  assert.equal((await deliverLater()).status,204);
  assert.equal((await act({kind:'retract',review:code,id})).status,204);
  assert.equal((await manage(env,renterToken,{kind:'open_notice',review:code,resident:true,interested:true})).status,409);
  await later(24,'no');
  assert.equal((await deliverLater()).status,409);
  assert.equal((await deliverLater('2020-01-01')).status,204);
  await sql("UPDATE landlord_offers SET route='sell' WHERE id='same'").run();
  await save(501000);
  assert.equal((await manage(env,renterToken,{kind:'open_notice',review:code,resident:true,interested:true})).status,409);
  code=await review();
  await release();
  assert.equal((await decide(renterToken)).status,204);
  assert.equal((await decide(renterToken,false)).status,204);
  assert.equal((await decide(landlordToken)).status,409);
  assert.equal((await decide(renterToken)).status,409);
  code=await review();
  await release();
  assert.equal((await manage(env,renterToken,{kind:'preview_permission',review:code})).status,200);
  const {recordUsage}=await import('../src/manage.ts');
  for(const event of ['estimate','finish_private','finish_private'])await recordUsage(db,renterToken,{role:'renter',event});
  for(const event of ['compare','keep_letting','direct'])await recordUsage(db,landlordToken,{role:'landlord',property:'same',event});
  const measures=(await view('transactions')).counts;
  assert.equal(measures.renter_decisions,baseline.renter_decisions+1);
  assert.equal(measures.landlord_decisions,baseline.landlord_decisions+1);
  assert.equal(measures.overlap,baseline.overlap+1);
  assert.equal(measures.compare_saves,baseline.compare_saves);
  assert.deepEqual(await approved(),[]);
  assert.equal((await decide(renterToken)).status,204);
  assert.equal((await approved())[0].review_id,code);
  const simulate=()=>act({kind:'introduce',id,review:code});
  assert.equal((await simulate()).status,409);
  assert.equal((await decide(landlordToken)).status,204);
  await save(495000);
  assert.deepEqual(await approved(),[]);
  assert.equal((await simulate()).status,409);
  assert.equal((await decide(renterToken)).status,409);
  code=await review();
  await release();
  assert.equal((await decide(renterToken)).status,204);
  assert.equal((await decide(landlordToken)).status,204);
  assert.equal((await simulate()).status,204);
  assert.equal((await simulate()).status,409);
  assert.equal((await view('transactions')).counts.conversations,baseline.conversations);
  assert.equal((await act({kind:'outcome',id,outcome:'conversation_held'})).status,204);
  assert.equal((await act({kind:'outcome',id,outcome:'stalled',reason:'timing'})).status,204);
  assert.equal((await view('transactions')).counts.introductions,baseline.introductions+1);
  await sql("DELETE FROM renter_homes WHERE contact_id='demo-r'").run();
  const history=(await view('transactions')).rows.find(r=>r.id===id);
  assert.equal(history.outcome,'stalled');
  assert.equal(history.stall_reason,'timing');
  assert.equal((await view('transactions')).counts.introductions,baseline.introductions+1);
  const completedId=history.introduction_id;
  const research={kind:'research',introduction:completedId,figures:{proceeds:{expected:100,actual:95},months:{expected:5,actual:6}}};
  assert.equal((await manage(env,landlordToken,research)).status,409);
  assert.equal((await act({kind:'outcome',id,outcome:'completed'})).status,204);
  assert.equal((await manage(env,landlordToken,research)).status,204);
  assert.equal((await manage(env,landlordToken,{...research,figures:null})).status,204);
  const csv=await (await act({kind:'export',tab:'transactions'})).text();
  assert.doesNotMatch(csv,/@|Example Road|ZZ1/);
  assert.ok(await sql("SELECT id FROM admin_audit WHERE action='export_transactions' AND record_id=?",id).first());
  await sql("UPDATE contacts SET status='withdrawn' WHERE id IN ('demo-l','demo-r')").run();
  assert.deepEqual((await view('transactions')).counts,{...baseline,withdrawals:baseline.withdrawals+1});
  await sql('UPDATE founder_sessions SET expires_at=0').run();
  assert.equal((await act({kind:'view',tab:'people',page:0})).status,401);
  assert.equal(messages.length,1);
});

test('private interest, permission, expiry and explicit renewal have independent lifetimes', async()=>{
 const {register,verify}=await import('../src/renter.ts');
 const {manage,profile}=await import('../src/manage.ts');
 const messages=[];
 const env={DB:db,EMAIL_FROM:'pilot@example.com',WEB_ORIGIN:'https://pilot.example.com',EMAIL:{send:async m=>messages.push(m)}};
 const email='r2pilot@example.com';
 await register(env,{email,firstName:'Pilot',firstChoice:'buy_current',buy_current:{postcode:'SW1A 1AA',timing:'depends',entry:'comparison',next:'checks'},adult:true,privacy:true,marketing:false});
 const proof=messages[0].text.match(/verify#([a-f0-9]{64})/)[1];
 const {session,next}=await (await verify(env,proof)).json();
 assert.equal(next,'checks');
 assert.equal((await verify(env,proof)).status,410);
 const read=async()=> (await profile(db,session)).json();
 const save=async(change,status=204)=>assert.equal((await manage(env,session,change)).status,status);
 assert.equal((await read()).checks,null);
 const activate={kind:'activate_checks',revision:0,occupied:true,permission:true,movedIn:'2023-01',address:{building:'10',unit:'4',street:'Example Street',postcode:'SW1A 1AA'}};
 await save(activate);
 await save(activate,409);
 const {checks}=await read();
 assert.equal(checks.state,'active');
 assert.equal(checks.moved_in,'2023-01');
 await save({kind:'purchase_answers',conditions:['monthly','fair'],support:[]});
 assert.deepEqual((await read()).conditions,['monthly','fair']);
 const age=months=>db.prepare("UPDATE opportunity_events SET recorded_at=unixepoch('now',?) WHERE contact_id=(SELECT id FROM contacts WHERE email_normalised=?)").bind('-'+months+' months',email).run();
 await age(7);
 assert.equal((await read()).checks.due,1);
 await save({kind:'purchase_timing',timing:'asap'});
 await age(13);
 assert.equal((await read()).checks.state,'paused');
 const renew={kind:'renew_checks',revision:checks.revision,occupied:true,permission:true};
 await save(renew);
 await save(renew,409);
 assert.equal((await read()).checks.state,'active');
 await save({kind:'cancel_check'});
 const stopped=await read();
 assert.equal(stopped.checks.state,'stopped');
 assert.equal(stopped.renter.buy_current.timing,'asap');
 await save({...renew,revision:stopped.checks.revision},409);
 assert.equal(messages.length,1);
 await save({kind:'delete'});
});

test('verified renters can add purchase interest without replacing another route or renewing checks',async()=>{
 const {register,verify,hash}=await import('../src/renter.ts');
 const {manage,profile}=await import('../src/manage.ts');
 const messages=[];
 const env={DB:db,EMAIL_FROM:'pilot@example.com',WEB_ORIGIN:'https://pilot.example.com',EMAIL:{send:async m=>messages.push(m)}};
 const renter={email:'r2second@example.com',firstName:'Pilot',firstChoice:'rent_to_buy',rent_to_buy:{location:'current',timing:'not_sure'},adult:true,privacy:true,marketing:false};
 const link=()=>messages.at(-1).text.match(/verify#([a-f0-9]{64})/)[1];
 await register(env,renter);
 const {session}=await (await verify(env,link())).json();
 const read=async()=> (await profile(db,session)).json();
 const save=async(change,status=204)=>assert.equal((await manage(env,session,change)).status,status);
 await save({kind:'activate_checks',revision:0,occupied:true,permission:true,address:{building:'10',unit:'4',street:'Example Street',postcode:'SW1A 1AA'}});
 const initial=await read();
 const add={kind:'add_purchase',postcode:'SW1A 1AA',timing:'depends',entry:'direct'};
 await save(add);
 await save({...add,timing:'asap'},409);
 const updated=await read();
 assert.equal(updated.renter.buy_current.timing,'depends');
 assert.deepEqual(updated.renter.rent_to_buy,renter.rent_to_buy);
 assert.equal(updated.checks.revision,initial.checks.revision);
 await register(env,renter);
 await db.prepare('UPDATE pending_renters SET expires_at=expires_at-3600 WHERE token_hash=?').bind(await hash(link())).run();
 assert.equal((await verify(env,link())).status,410);
 await save({kind:'withdraw'});
 assert.equal((await db.prepare("SELECT count(*) n FROM check_status s JOIN contacts c ON c.id=s.contact_id WHERE c.email_normalised=?").bind(renter.email).first()).n,0);
});

test('dashboard isolates searches, closes shared checks and permits access after the last withdrawal',async()=>{
 const {register,verify,stageRegistration,hash}=await import('../src/renter.ts');
 const {verifyLandlord}=await import('../src/landlord.ts');
 const {manage,profile}=await import('../src/manage.ts');
 const messages=[];
 const env={DB:db,EMAIL_FROM:'pilot@example.com',WEB_ORIGIN:'https://pilot.example.com',EMAIL:{send:async m=>messages.push(m)}};
 const email='dashboard@example.com',postcode='SW1A 1AA';
 const link=()=>messages.at(-1).text.match(/verify#([a-f0-9]{64})/)[1];
 await register(env,{firstName:'Pilot',email,firstChoice:'buy_current',buy_current:{postcode,timing:'depends'},adult:true,privacy:true,marketing:false});
 let {session}=await (await verify(env,link())).json();
 const read=async()=> (await profile(db,session)).json();
 const save=async(change,status=204)=>assert.equal((await manage(env,session,change)).status,status);
 await save({kind:'save_search',search:{rent_to_buy:{location:'current',timing:'1-2y'}}});
 await save({kind:'save_search',search:{new_build:{areas:'London',timing:'not_sure'}}});
 await save({kind:'activate_checks',revision:0,occupied:true,permission:true,address:{building:'10',unit:'4',street:'Example Street',postcode}});
 await save({kind:'approach',granted:true});
 await save({kind:'decision_task',task:'help',requested:true});
 const a=await read();
 assert.ok(a.approach&&a.tasks.includes('renter_decision_help'));
 await save({kind:'move_date',revision:a.checks.revision,movedIn:'2020-01'});
 await save({kind:'save_search',id:a.interestIds.new_build,search:{new_build:{areas:'North London',timing:'2y+'}}});
 const b=await read();
 assert.equal(b.checks.moved_in,'2020-01');
 assert.equal(b.checks.revision,a.checks.revision);
 assert.equal(b.renter.new_build.areas,'North London');
 const withdraw=(route,id,status)=>save({kind:'withdraw_interest',route,id},status);
 await withdraw('new_build',a.interestIds.new_build,409);
 await withdraw('new_build',b.interestIds.new_build);
 const c=await read();
 assert.deepEqual(c.renter.rent_to_buy,a.renter.rent_to_buy);
 assert.ok(c.approach&&c.checks.state==='active');
 await withdraw('buy_current',c.interestIds.buy_current);
 const d=await read();
 assert.equal(d.checks.state,'stopped');
 assert.equal(d.approach,false);
 assert.deepEqual(d.tasks,[]);
 assert.equal(d.renter.firstChoice,'rent_to_buy');
 await save({kind:'decision_task',task:'help',requested:true});
 await save({kind:'decision_task',task:'reminder',requested:true},409);
 await withdraw('rent_to_buy',d.interestIds.rent_to_buy);
 assert.equal((await read()).renter,undefined);
 const request={scope:'renter',email};
 await stageRegistration(env,'access',request);
 session=(await (await verifyLandlord(env,await hash(link()),JSON.stringify(request),'access')).json()).session;
 await save({kind:'add_purchase',postcode,timing:'asap',entry:'direct'});
 const e=await read();
 assert.equal(e.checks,null);
 assert.equal(e.renter.firstChoice,'buy_current');
 await save({kind:'change_home',id:e.interestIds.buy_current,postcode:'M1 1AA'});
 assert.equal((await read()).renter.buy_current.postcode,'M1 1AA');
 await save({kind:'delete'});
});

test('verified searches keep independent details and consent through edits, withdrawal and deletion',async()=>{
 const {register,verify}=await import('../src/renter.ts');
 const {manage,profile}=await import('../src/manage.ts');
 const {renter,implied}=await import('@stay-own/shared/renter');
 const {change}=await import('@stay-own/shared/manage');
 const email='search-pilot@example.com';
 const messages=[];
 const env={DB:db,EMAIL_FROM:'pilot@example.com',WEB_ORIGIN:'https://pilot.example.com',EMAIL:{send:async m=>messages.push(m)}};
 const link=()=>messages.at(-1).text.match(/verify#([a-f0-9]{64})/)[1];
 const home={type:'flat',beds:'two'};
 const rental={location:'either',areas:'York',timing:'1-2y',details:{home:{...home,window:'0-6m',monthly:1350,duration:'12',corrected:false},updates:true,currentTiming:'0-6m'}};
 const build={areas:'Leeds',timing:'not_sure',budget:'Under £250,000',details:{home,updates:false,arrangement:'first'}};
 const person={email,firstName:'Example',adult:true,privacy:true,marketing:false};
 const input={...person,firstChoice:'rent_to_buy',rent_to_buy:rental};
 assert.equal(implied('0-6m','12').label,'12–18 months from now');
 assert.equal(implied('not_sure','12').timing,'not_sure');
 assert.equal(implied('2y+','6').timing,'2y+');
 for(const invalid of [{...rental,location:'current'},{...rental,timing:'2y+'},{...rental,details:{...rental.details,home:{...rental.details.home,monthly:-1}}}])assert.equal(renter.safeParse({...input,rent_to_buy:invalid}).success,false);
 await register(env,renter.parse(input));
 const {session,requestedSearch}=await (await verify(env,link())).json();
 assert.equal(requestedSearch,'rent_to_buy');
 const read=async()=> (await profile(db,session)).json();
 const save=async value=>assert.equal((await manage(env,session,change.parse(value))).status,204);
 const id=await db.prepare('SELECT id FROM contacts WHERE email_normalised=?').bind(email).first('id');
 const events=async()=> (await db.prepare('SELECT route,granted FROM search_update_events WHERE contact_id=? ORDER BY id').bind(id).all()).results;
 assert.deepEqual((await read()).renter.rent_to_buy,rental);
 await register(env,renter.parse({...person,firstChoice:'new_build',new_build:build}));
 const duplicate=await (await verify(env,link())).json();
 assert.deepEqual(duplicate.searchDraft,{new_build:build});
 assert.equal((await read()).renter.new_build,undefined);
 await save({kind:'save_search',search:duplicate.searchDraft});
 const both=await read();
 assert.deepEqual(both.renter.new_build,build);
 assert.equal(both.checks,null);
 assert.equal(both.marketing,false);
 assert.deepEqual(both.tasks,[]);
 await save({kind:'save_search',id:both.interestIds.new_build,search:{new_build:{...build,details:{...build.details,updates:true}}}});
 const updated=await read();
 await save({kind:'withdraw_interest',route:'new_build',id:updated.interestIds.new_build});
 assert.deepEqual((await read()).renter.rent_to_buy,rental);
 assert.deepEqual(await events(),[{route:'rent_to_buy',granted:1},{route:'new_build',granted:0},{route:'new_build',granted:1},{route:'new_build',granted:0}]);
 await save({kind:'delete'});
 assert.deepEqual(await events(),[]);
 assert.equal(messages.length,2);
});

test('anonymous comparison events deduplicate, expire and convert only after verification',async()=>{
 const {comparison}=await import('../src/comparison.ts');
 const {register,verify,hash}=await import('../src/renter.ts');
 const session=crypto.randomUUID();
 const measure=event=>comparison(db,{session,event});
 const total=event=>db.prepare('SELECT total FROM comparison_counts WHERE event=?').bind(event).first('total');
 assert.equal((await comparison(db,{session,event:'starts',rent:1000})).status,400);
 for(const event of ['starts','starts','completed','lower5','completed','lower5'])assert.equal((await measure(event)).status,204);
 for(const event of ['starts','completed','lower5'])assert.equal(await total(event),1);
 const messages=[];
 const env={DB:db,EMAIL_FROM:'pilot@example.com',WEB_ORIGIN:'https://pilot.example.com',EMAIL:{send:async m=>messages.push(m)}};
 const registerExample=async email=>{
 await register(env,{email,firstName:'Pilot',adult:true,privacy:true,marketing:false,firstChoice:'buy_current',buy_current:{postcode:'M1 1AA',timing:'depends',entry:'comparison'}},env.EMAIL,session);
 return messages.at(-1).text.match(/verify#([a-f0-9]{64})/)[1];
 };
 const first=await registerExample('visit1@example.com');
 assert.equal(await total('verified'),null);
 assert.equal((await verify(env,first)).status,200);
 assert.equal((await verify(env,first)).status,410);
 await verify(env,await registerExample('visit2@example.com'));
 assert.equal(await total('verified'),1);
 await db.prepare('UPDATE comparison_sessions SET expires=0 WHERE token=?').bind(await hash(session)).run();
 const before=await total('unattributed')??0;
 await verify(env,await registerExample('expired@example.com'));
 assert.equal(await total('unattributed'),before+1);
 assert.equal(await total('verified'),1);
 await measure('lower10');
 assert.equal(await total('lower10'),0);
});

test('distinct monitored homes, unresolved units and six and twelve month cohorts',async()=>{
 const {register,verify}=await import('../src/renter.ts');
 const {manage}=await import('../src/manage.ts');
 const {activity}=await import('../src/metrics.ts');
 const messages=[];
 const env={DB:db,EMAIL_FROM:'pilot@example.com',WEB_ORIGIN:'https://pilot.example.com',EMAIL:{send:async m=>messages.push(m)}};
 const sessions=[];
 for(const [i,unit] of ['Flat 1','Unit 1','2',''].entries()){
 await register(env,{email:'cohort'+i+'@example.com',firstName:'Pilot',adult:true,privacy:true,marketing:false,firstChoice:'buy_current',buy_current:{postcode:'M1 1AA',timing:'depends'}});
 const {session}=await (await verify(env,messages.at(-1).text.match(/verify#([a-f0-9]{64})/)[1])).json();
 sessions.push(session);
 const address={building:'14',street:'Cohort Road',unit,postcode:'M1 1AA'};
 assert.equal((await manage(env,session,{kind:'activate_checks',address,revision:0,permission:true,occupied:true})).status,204);
 }
 const counts=()=>db.prepare("SELECT count(DISTINCT dwelling) homes,count(*) people FROM monitored m JOIN properties p ON p.id=m.property_id WHERE p.street='Cohort Road'").first();
 assert.deepEqual(await counts(),{homes:2,people:4});
 await manage(env,sessions[0],{kind:'cancel_check'});
 assert.deepEqual(await counts(),{homes:2,people:3});
 await db.prepare("UPDATE opportunity_events SET recorded_at=unixepoch('now','-13 months') WHERE property_id IN (SELECT id FROM properties WHERE street='Cohort Road') AND decision='activate'").run();
 assert.deepEqual(await counts(),{homes:0,people:0});
 const [six,twelve]=await Promise.all(activity.slice(-2).map(q=>db.prepare(q).first()));
 assert.equal(six.denominator,2);assert.equal(six.total,2);assert.equal(twelve.denominator,2);assert.equal(twelve.total,0);
 for(const session of sessions)await manage(env,session,{kind:'delete'});
});

test('help-only enquiries stay separate from purchase demand and landlord contact',async()=>{
 const {register,verify,stageRegistration,hash}=await import('../src/renter.ts');
 const {verifyLandlord,ownOffers}=await import('../src/landlord.ts');
 const {manage,profile}=await import('../src/manage.ts');
 const {demand}=await import('../src/metrics.ts');
 const messages=[];
 const env={DB:db,EMAIL_FROM:'pilot@example.com',WEB_ORIGIN:'https://pilot.example.com',EMAIL:{send:async m=>messages.push(m)}};
 const email='help-only@example.com';
 const link=()=>messages.at(-1).text.match(/verify#([a-f0-9]{64})/)[1];
 const before=await db.prepare('SELECT '+demand+' 1').first();
 await register(env,{email,firstName:'Pilot',adult:true,privacy:true,marketing:false,helpOnly:true});
 const saved=await (await verify(env,link())).json();
 assert.equal(saved.helpOnly,true);
 assert.deepEqual(saved.routes,[]);
 const contact=await db.prepare('SELECT id FROM contacts WHERE email_normalised=?').bind(email).first('id');
 assert.equal(await db.prepare('SELECT count(*) n FROM renter_interests WHERE contact_id=?').bind(contact).first('n'),0);
 assert.equal(await db.prepare('SELECT count(*) n FROM renter_homes WHERE contact_id=?').bind(contact).first('n'),0);
 assert.equal(await db.prepare('SELECT count(*) n FROM check_status WHERE contact_id=?').bind(contact).first('n'),0);
 assert.equal(await db.prepare('SELECT count(*) n FROM help_enquiries WHERE contact_id=?').bind(contact).first('n'),1);
 const after=await db.prepare('SELECT '+demand+' 1').first();
 assert.equal(after.current_renters,before.current_renters);
 assert.equal(after.help_only,before.help_only+1);
 const read=async()=> (await profile(db,saved.session)).json();
 const account=await read();
 assert.equal(account.helpOnly,true);
 assert.equal(account.renter,undefined);
 assert.ok(account.tasks.includes('renter_decision_help'));
 assert.equal((await manage(env,saved.session,{kind:'approach',granted:true})).status,409);
 assert.equal((await manage(env,saved.session,{kind:'activate_checks',revision:0,occupied:true,permission:true,address:{building:'10',unit:'4',street:'Example Street',postcode:'SW1A 1AA'}})).status,409);
 await register(env,{email:'depends@example.com',firstName:'Pilot',firstChoice:'buy_current',buy_current:{postcode:'SW1A 1AA',timing:'depends'},adult:true,privacy:true,marketing:false});
 const depends=await (await verify(env,link())).json();
 const timing=await (await profile(db,depends.session)).json();
 assert.equal(timing.renter.buy_current.timing,'depends');
 assert.equal(timing.approach,false);
 assert.equal((await db.prepare("SELECT granted FROM consent_events WHERE contact_id=(SELECT id FROM contacts WHERE email_normalised='depends@example.com') AND purpose='approach_landlord' ORDER BY id DESC LIMIT 1").first()),null);
 const owner={name:'Sample',email:'help-owner@example.com',authorised:true,privacy:true,marketing:false,type:'flat',occupancy:'tenanted',routes:['sell_to_tenant'],address:{building:'10',unit:'4',street:'Example Street',postcode:'SW1A 1AA'}};
 await stageRegistration(env,'landlord',owner);
 const ownerSession=(await (await verifyLandlord(env,await hash(link()),JSON.stringify(owner),'landlord')).json()).session;
 const offers=await (await ownOffers(db,ownerSession)).json();
 assert.equal(JSON.stringify(offers).includes(email),false);
 assert.equal(JSON.stringify(await (await profile(db,ownerSession)).json()).includes(email),false);
 await manage(env,saved.session,{kind:'add_purchase',postcode:'SW1A 1AA',timing:'depends',entry:'direct'});
 const added=await read();
 assert.equal(added.renter.buy_current.timing,'depends');
 const demandAfter=await db.prepare('SELECT '+demand+' 1').first();
 assert.equal(demandAfter.help_only,before.help_only);
 assert.equal(demandAfter.current_renters,before.current_renters+2);
 await manage(env,saved.session,{kind:'delete'});
 await manage(env,depends.session,{kind:'delete'});
 await manage(env,ownerSession,{kind:'delete'});
});
