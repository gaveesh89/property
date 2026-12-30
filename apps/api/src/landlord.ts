import {
  landlord,
  accessRequest,
  type Edit,
  type Offer,
} from '@stay-own/shared/landlord';
import { hash, hex, type RenterEnv } from './renter.ts';

export async function verifyLandlord(
  env: RenterEnv,
  key: string,
  raw: string,
  purpose: string
) {
  const db = env.DB;
  const sql = (query: string, ...args: (string | number | null)[]) =>
    db.prepare(query).bind(...args);
  const data = purpose === 'landlord' ? landlord.parse(JSON.parse(raw)) : null;
  const email =
    data?.email ?? accessRequest.shape.email.parse(JSON.parse(raw).email);
  const scope =
    purpose === 'access' && JSON.parse(raw).scope === 'renter'
      ? 'renter'
      : 'landlord';
  const membership =
    scope === 'renter'
      ? "(SELECT contact_id FROM renter_interests UNION SELECT contact_id FROM help_enquiries UNION SELECT contact_id FROM registration_sources WHERE role='renter')"
      : 'landlord_offers';
  const credential = hex(crypto.getRandomValues(new Uint8Array(32)));
  const active =
    "SELECT id FROM contacts WHERE email_normalised=? AND status='active'";
  const batch = [sql('INSERT INTO renter_redemptions VALUES (?)', key)];
  let property = '';
  let outside = false;
  if (data) {
    const a = data.address;
    const fingerprint = [email, a.postcode, a.building, a.street, a.unit].map(
      (v) => v.trim().toLowerCase().replace(/\s+/g, ' ')
    );
    const addressKey = await hash(JSON.stringify(fingerprint));
    const propertyId = crypto.randomUUID();
    property = [a.unit, a.building, a.street, a.postcode]
      .filter(Boolean)
      .join(', ');
    const inArea = env.PILOT_POSTCODES
      ? Number(env.PILOT_POSTCODES.split(',').includes(a.postcode))
      : null;
    outside = inArea === 0;
    batch.push(
      sql(
        "INSERT INTO contacts VALUES (?,?,?,unixepoch(),'active',unixepoch()) ON CONFLICT(email_normalised) DO NOTHING",
        crypto.randomUUID(),
        email,
        data.name
      ),
      sql(
        `INSERT INTO properties(id,flat_unit,building,street,postcode,postcode_district,type,occupancy,in_launch_area,registration_id,owner_address_key)
      SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS (${active}) ON CONFLICT(owner_address_key) DO NOTHING`,
        propertyId,
        a.unit || null,
        a.building,
        a.street,
        a.postcode,
        a.postcode.split(' ')[0],
        data.type,
        data.occupancy,
        inArea,
        key,
        addressKey,
        email
      )
    );
    for (const [rank, route] of data.routes.entries())
      batch.push(
        sql(
          `INSERT INTO landlord_offers(id,contact_id,property_id,route,rank)
      SELECT ?,(${active}),?,?,? WHERE EXISTS(SELECT 1 FROM properties WHERE id=? AND registration_id=?)`,
          crypto.randomUUID(),
          email,
          propertyId,
          route,
          rank + 1,
          propertyId,
          key
        )
      );
    for (const [purpose, granted] of [
      ['service', 1],
      ['marketing', Number(data.marketing)],
    ] as const)
      batch.push(
        sql(
          `INSERT INTO consent_events(contact_id,purpose,granted,wording_version,timestamp,scope_id)
      SELECT (${active}),?,?,?,unixepoch(),? WHERE EXISTS(SELECT 1 FROM properties WHERE id=? AND registration_id=?)`,
          email,
          purpose,
          granted,
          'phase4-owner-authority-and-privacy-v1',
          propertyId,
          propertyId,
          key
        )
      );
  }
  batch.push(
    sql(
      `INSERT INTO landlord_sessions(secret_hash,contact_id,expires_at,scope) SELECT ?,c.id,unixepoch()+1800,? FROM contacts c WHERE c.email_normalised=? AND (c.status='active' OR (?='access' AND c.status='withdrawn')) AND EXISTS(SELECT 1 FROM ${membership} o WHERE o.contact_id=c.id)`,
      await hash(credential),
      scope,
      email,
      purpose
    )
  );
  try {
    const results = await db.batch(batch);
    if (!results.at(-1)?.meta.changes)
      return new Response(null, { status: 410 });
  } catch (error) {
    if (String(error).includes('link unavailable'))
      return new Response(null, { status: 410 });
    throw error;
  }
  return Response.json(
    {
      role: purpose === 'access' ? 'management' : 'landlord',
      name: data?.name,
      property,
      outside,
      session: credential,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

const owner = `SELECT s.contact_id FROM landlord_sessions s JOIN contacts c ON c.id=s.contact_id
 WHERE s.scope='landlord' AND s.secret_hash=? AND s.expires_at>unixepoch() AND c.status='active'`;
export async function ownOffers(db: D1Database, session: string) {
  const secret = await hash(session);
  if (!(await db.prepare(owner).bind(secret).first()))
    return new Response(null, { status: 401 });
  const rows = await db
    .prepare(
      `SELECT o.id,o.route,o.rank,o.property_id,p.occupancy,
   trim(coalesce(p.flat_unit,'') || ' ' || p.building || ' ' || p.street || ', ' || p.postcode) AS property,
   p.flat_unit AS unit,p.building,p.street,p.postcode,p.type,o.terms_json,o.terms_status AS status FROM landlord_offers o JOIN properties p ON p.id=o.property_id
   WHERE o.contact_id=(${owner}) ORDER BY o.property_id,o.rank`
    )
    .bind(secret)
    .all<Omit<Offer, 'terms'> & { terms_json: string | null }>();
  return Response.json(
    rows.results.map(({ terms_json, ...row }) => ({
      ...row,
      terms: terms_json ? JSON.parse(terms_json) : null,
    })),
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
export async function saveTerms(db: D1Database, session: string, edit: Edit) {
  const secret = await hash(session);
  const filter = `id=? AND contact_id=(${owner})`;
  const offer = await db
    .prepare(
      `SELECT o.route,p.occupancy FROM landlord_offers o JOIN properties p ON p.id=o.property_id WHERE o.id=? AND o.contact_id=(${owner})`
    )
    .bind(edit.offerId, secret)
    .first<{ route: string; occupancy: string }>();
  if (!offer) return new Response(null, { status: 404 });
  if (edit.intent === 'help') {
    await db.batch([
      db
        .prepare(
          `UPDATE landlord_offers SET terms_status='needs_help' WHERE ${filter}`
        )
        .bind(edit.offerId, secret),
      db
        .prepare(
          `INSERT OR IGNORE INTO follow_ups(id,contact_id,offer_id,purpose,created_at) SELECT ?,contact_id,id,'help_with_terms',unixepoch() FROM landlord_offers WHERE ${filter}`
        )
        .bind(crypto.randomUUID(), edit.offerId, secret),
    ]);
  } else {
    const t = edit.terms;
    if (
      t.route !== offer.route ||
      (t.route === 'sell' &&
        Boolean(t.sitting) !== (offer.occupancy === 'tenanted')) ||
      (t.route === 'later_purchase' &&
        offer.occupancy === 'vacant' &&
        t.tenant === 'current')
    )
      return new Response(null, { status: 400 });
    const status =
      (t.route === 'sell_to_tenant' && offer.occupancy==='tenanted' && t.concession.stance === 'offer' && t.concession.until >= new Date().toISOString().slice(0,10)) ||
      (t.route === 'sell_to_tenant' && t.concession.stance==='intended_price' && t.concession.indicativePrice!==undefined && !!t.concession.window && t.concession.window!=='not_sure' && offer.occupancy==='tenanted') ||
      (t.route === 'later_purchase' && t.price!=='to_discuss') ||
      (t.route === 'sell' && t.sitting==='yes' && t.window!=='not_sure' && t.indicativePrice!==undefined)
        ? 'usable'
        : 'partial';
    await db.batch([
      db
        .prepare(
          `UPDATE landlord_offers SET terms_json=?,terms_status=? WHERE ${filter}`
        )
        .bind(JSON.stringify(t), status, edit.offerId, secret),
      db
        .prepare(
          `UPDATE follow_ups SET completed_at=unixepoch() WHERE purpose='help_with_terms' AND completed_at IS NULL AND offer_id IN (SELECT id FROM landlord_offers WHERE ${filter})`
        )
        .bind(edit.offerId, secret),
    ]);
  }
  return new Response(null, { status: 204 });
}
