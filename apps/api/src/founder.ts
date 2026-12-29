import { hash, hex, type RenterEnv } from './renter.ts';
import { type Command, type Tab, type Row } from '@stay-own/shared/founder';
export interface FounderEnv extends RenterEnv {
  ADMIN_EMAILS?: string;
  INTRODUCTIONS_ENABLED?: string;
}
const json = (data: unknown) =>
  Response.json(data, { headers: { 'Cache-Control': 'no-store' } });
const empty = (status: number) => new Response(null, { status });
const allowed = (env: FounderEnv) =>
  (env.ADMIN_EMAILS ?? '')
    .toLowerCase()
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.endsWith('@example.com'));
async function identityAllowed(env: FounderEnv, id: string) {
  return (await Promise.all(allowed(env).map(hash))).includes(id);
}
export async function login(env: FounderEnv, email: string) {
  if (!allowed(env).includes(email)) return empty(202);
  if (!env.EMAIL || !env.EMAIL_FROM || !env.WEB_ORIGIN) return empty(503);
  const token = hex(crypto.getRandomValues(new Uint8Array(32))),
    origin = new URL(env.WEB_ORIGIN).origin;
  await env.DB.prepare('INSERT INTO founder_links VALUES(?,?,unixepoch()+1800)')
    .bind(await hash(token), await hash(email))
    .run();
  await env.EMAIL.send({
    from: env.EMAIL_FROM,
    to: email,
    subject: 'Sign in to the Stay & Own founder dashboard',
    text: `Open the link and select Sign in within 30 minutes.\n${origin}/admin#${token}\n\nManage your details: ${origin}/manage`,
  });
  return empty(202);
}
export async function confirmFounder(env: FounderEnv, proof: string) {
  const key = await hash(proof),
    admin = await env.DB.prepare(
      'SELECT admin_id FROM founder_links WHERE proof_hash=? AND expires_at>unixepoch()'
    )
      .bind(key)
      .first<string>('admin_id');
  if (!admin || !(await identityAllowed(env, admin))) return empty(403);
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  const [created] = await env.DB.batch([
    env.DB.prepare(
      'INSERT INTO founder_sessions SELECT ?,admin_id,unixepoch()+28800 FROM founder_links WHERE proof_hash=? AND expires_at>unixepoch()'
    ).bind(await hash(token), key),
    env.DB.prepare('DELETE FROM founder_links WHERE proof_hash=?').bind(key),
  ]);
  return created.meta.changes ? json({ session: token }) : empty(403);
}
export async function refreshMatches(db: D1Database) {
  await db
    .prepare(
      `INSERT OR IGNORE INTO matches(id,renter_id,offer_id,status) SELECT lower(hex(randomblob(16))),renter_id,offer_id,flag FROM founder_candidates`
    )
    .run();
}
const transactionRows = `SELECT t.id,t.status,t.renter,t.landlord,t.renter_address,t.property,t.renter_email,t.landlord_email,t.renter_wishes,t.landlord_wishes,coalesce(a.granted,0) renter_permission,coalesce(b.granted,0) landlord_permission,t.introduction_id,(SELECT outcome FROM outcomes WHERE introduction_id=t.introduction_id ORDER BY recorded_at DESC,rowid DESC LIMIT 1) outcome,(SELECT stall_reason FROM outcomes WHERE introduction_id=t.introduction_id ORDER BY recorded_at DESC,rowid DESC LIMIT 1) stall_reason FROM founder_transactions t LEFT JOIN consent_events a ON a.id=t.renter_event LEFT JOIN consent_events b ON b.id=t.landlord_event`;
const queries: Record<Tab, string> = {
  people: `SELECT c.id,c.first_name name,c.email_normalised email,(SELECT group_concat(route,', ') FROM renter_interests WHERE contact_id=c.id) renter_routes,(SELECT count(DISTINCT property_id) FROM landlord_offers WHERE contact_id=c.id) properties,(SELECT route FROM renter_interests WHERE contact_id=c.id AND is_first_choice=1) first_choice,(SELECT granted FROM consent_events WHERE contact_id=c.id AND purpose='service' ORDER BY id DESC LIMIT 1) service,(SELECT granted FROM consent_events WHERE contact_id=c.id AND purpose='marketing' ORDER BY id DESC LIMIT 1) marketing,(SELECT granted FROM consent_events WHERE contact_id=c.id AND purpose='approach_landlord' ORDER BY id DESC LIMIT 1) approach_permission FROM active_contacts c`,
  properties: `SELECT o.id,p.id property_id,c.first_name owner,p.postcode_district district,trim(coalesce(p.flat_unit,'')||' '||p.building||' '||p.street||', '||p.postcode) address,p.occupancy,o.route,o.rank,o.terms_status,o.terms_json terms FROM landlord_offers o JOIN active_contacts c ON c.id=o.contact_id JOIN properties p ON p.id=o.property_id`,
  transactions: transactionRows,
  possible:
    transactionRows + " WHERE t.status IN ('possible_match','needs_check')",
  approaches: `SELECT f.id,c.first_name name,c.email_normalised email,f.created_at requested FROM follow_ups f JOIN active_contacts c ON c.id=f.contact_id WHERE f.completed_at IS NULL AND f.purpose='approach_landlord' AND (SELECT granted FROM consent_events WHERE purpose='approach_landlord' AND contact_id=c.id ORDER BY id DESC LIMIT 1)=1`,
  help: `SELECT f.id,c.first_name name,c.email_normalised email,o.route,p.postcode_district district,f.created_at requested FROM follow_ups f JOIN active_contacts c ON c.id=f.contact_id JOIN landlord_offers o ON o.id=f.offer_id JOIN properties p ON p.id=o.property_id WHERE f.completed_at IS NULL AND f.purpose='help_with_terms' UNION ALL SELECT f.id,c.first_name,c.email_normalised,f.purpose,NULL,f.created_at FROM follow_ups f JOIN active_contacts c ON c.id=f.contact_id WHERE f.completed_at IS NULL AND f.purpose IN ('renter_decision_help','renter_reminder')`,
  new_build: `SELECT i.id,c.first_name name,c.email_normalised email,i.areas,i.timing,i.budget_band FROM renter_interests i JOIN active_contacts c ON c.id=i.contact_id WHERE i.route='new_build'`,
};
const totals = `SELECT
(SELECT count(DISTINCT i.contact_id) FROM renter_interests i JOIN active_contacts c ON c.id=i.contact_id) renters,
(SELECT count(DISTINCT o.property_id) FROM landlord_offers o JOIN active_contacts c ON c.id=o.contact_id) properties,
(SELECT count(DISTINCT o.property_id) FROM landlord_offers o JOIN active_contacts c ON c.id=o.contact_id WHERE o.terms_status='usable') usable,
(SELECT count(*) FROM founder_transactions WHERE introduction_id IS NOT NULL) introductions,
(SELECT count(DISTINCT t.introduction_id) FROM founder_transactions t JOIN outcomes u ON u.introduction_id=t.introduction_id AND u.outcome='conversation_held') conversations`;
const breakdown = [
  `SELECT 'Renter first choice' category,i.route label,count(*) total FROM renter_interests i JOIN active_contacts c ON c.id=i.contact_id WHERE is_first_choice=1 GROUP BY i.route`,
  `SELECT 'Renter area' category,coalesce(substr(h.postcode,1,instr(h.postcode,' ')-1),json_extract(i.areas,'$[0]'),'Unspecified') label,count(*) total FROM renter_interests i JOIN active_contacts c ON c.id=i.contact_id LEFT JOIN renter_homes h ON h.contact_id=c.id WHERE i.is_first_choice=1 GROUP BY 2`,
  `SELECT 'Landlord route' category,route label,count(DISTINCT property_id) total FROM landlord_offers o JOIN active_contacts c ON c.id=o.contact_id GROUP BY route`,
  `SELECT 'Occupancy' category,p.occupancy label,count(DISTINCT p.id) total FROM landlord_offers o JOIN active_contacts c ON c.id=o.contact_id JOIN properties p ON p.id=o.property_id GROUP BY p.occupancy`,
  `SELECT 'Sale window' category,coalesce(json_extract(o.terms_json,'$.window'),'Unspecified') label,count(DISTINCT property_id) total FROM landlord_offers o JOIN active_contacts c ON c.id=o.contact_id WHERE route='sell' GROUP BY 2`,
  `SELECT 'Earliest purchase (months)' category,coalesce(json_extract(o.terms_json,'$.months'),'Unspecified') label,count(DISTINCT property_id) total FROM landlord_offers o JOIN active_contacts c ON c.id=o.contact_id WHERE route='later_purchase' GROUP BY 2`,
  `SELECT 'Concession expiry' category,coalesce(json_extract(o.terms_json,'$.concession.until'),'Unspecified') label,count(DISTINCT property_id) total FROM landlord_offers o JOIN active_contacts c ON c.id=o.contact_id WHERE route='sell_to_tenant' GROUP BY 2`,
  `SELECT 'Outcome' category,u.outcome label,count(DISTINCT t.introduction_id) total FROM founder_transactions t JOIN outcomes u ON u.introduction_id=t.introduction_id GROUP BY u.outcome`,
];
const columns: Record<Tab, string[]> = {
  people: ['id', 'properties', 'service', 'marketing', 'approach_permission'],
  properties: [
    'id',
    'property_id',
    'occupancy',
    'route',
    'rank',
    'terms_status',
  ],
  transactions: [
    'id',
    'status',
    'renter_permission',
    'landlord_permission',
    'outcome',
    'stall_reason',
  ],
  possible: ['id', 'status'],
  approaches: ['id', 'requested'],
  help: ['id', 'route', 'requested'],
  new_build: ['id', 'timing', 'budget_band'],
};
function csvCell(value: unknown) {
  let s = String(value ?? '');
  if (/^[\s]*[=+@-]/.test(s)) s = "'" + s;
  return '"' + s.replaceAll('"', '""') + '"';
}
export async function founder(env: FounderEnv, session: string, cmd: Command) {
  const db = env.DB,
    secret = await hash(session);
  const sql = (q: string, ...args: (string | number | null)[]) =>
    db.prepare(q).bind(...args);
  const admin = await sql(
    'SELECT admin_id FROM founder_sessions WHERE secret_hash=? AND expires_at>unixepoch()',
    secret
  ).first<string>('admin_id');
  if (!admin || !(await identityAllowed(env, admin))) return empty(401);
  if (cmd.kind === 'logout') {
    await sql('DELETE FROM founder_sessions WHERE secret_hash=?', secret).run();
    return empty(204);
  }
  await refreshMatches(db);
  const audit = (action: string, id: string | null) =>
    sql(
      'INSERT INTO admin_audit(admin_id,action,record_id,timestamp) VALUES(?,?,?,unixepoch())',
      admin,
      action,
      id
    );
  if (cmd.kind === 'view' || cmd.kind === 'export') {
    const base = queries[cmd.tab],
      exp = cmd.kind === 'export';
    const page = exp ? '' : ` LIMIT 30 OFFSET ${cmd.page * 30}`;
    const projection = exp ? columns[cmd.tab].join(',') : '*';
    const rows = `SELECT ${projection} FROM (${base}) ORDER BY id${page}`;
    const batch = await db.batch<Row>([
      sql(
        `INSERT INTO admin_audit(admin_id,action,record_id,timestamp) SELECT ?,?,id,unixepoch() FROM (${rows})`,
        admin,
        cmd.kind + '_' + cmd.tab
      ),
      audit(cmd.kind + '_' + cmd.tab, null),
      sql(rows),
      sql(totals),
      sql(`SELECT count(*) total FROM (${base})`),
      ...breakdown.map((q) => sql(q)),
    ]);
    if (exp) {
      const keys = columns[cmd.tab];
      return new Response(
        [
          keys.join(','),
          ...batch[2].results.map((r) =>
            keys.map((k) => csvCell(r[k])).join(',')
          ),
        ].join('\r\n'),
        {
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Cache-Control': 'no-store',
          },
        }
      );
    }
    return json({
      counts: batch[3].results[0],
      breakdown: batch[4].results,
      rows: batch[2].results,
      total: batch[5].results[0].total,
      enabled: env.INTRODUCTIONS_ENABLED === 'true',
    });
  }
  let mutation: D1PreparedStatement;
  if (cmd.kind === 'complete_task')
    mutation = sql(
      `UPDATE follow_ups SET completed_at=unixepoch() WHERE id=? AND completed_at IS NULL AND contact_id IN (SELECT id FROM active_contacts)`,
      cmd.id
    );
  else if (cmd.kind === 'review')
    mutation = sql(
      `UPDATE matches SET status=? WHERE id=? AND id IN (SELECT id FROM founder_transactions WHERE introduction_id IS NULL)`,
      cmd.status,
      cmd.id
    );
  else if (cmd.kind === 'permission') {
    const col = cmd.party === 'renter' ? 'renter_id' : 'landlord_id';
    mutation = sql(
      `INSERT INTO consent_events(contact_id,purpose,granted,wording_version,timestamp,scope_id)
    SELECT ${col},'introduction',?,'phase6-manual-confirmation-v1',unixepoch(),id FROM founder_transactions WHERE id=? AND status='confirmed'`,
      Number(cmd.granted),
      cmd.id
    );
  } else if (cmd.kind === 'introduce') {
    if (env.INTRODUCTIONS_ENABLED !== 'true') return empty(403);
    const results = await db.batch([
      sql('INSERT INTO introduction_gate VALUES(?)', cmd.id),
      sql(
        `INSERT OR IGNORE INTO introductions SELECT ?,id,renter_event,landlord_event,unixepoch() FROM founder_transactions WHERE id=? AND status='confirmed' AND renter_event IN (SELECT id FROM consent_events WHERE granted=1) AND landlord_event IN (SELECT id FROM consent_events WHERE granted=1)`,
        crypto.randomUUID(),
        cmd.id
      ),
      sql('DELETE FROM introduction_gate WHERE match_id=?', cmd.id),
      audit('introduce_attempt', cmd.id),
    ]);
    return empty(results[1].meta.changes ? 204 : 409);
  } else
    mutation = sql(
      `INSERT INTO outcomes SELECT ?,introduction_id,?,?,unixepoch() FROM founder_transactions WHERE id=? AND introduction_id IS NOT NULL`,
      crypto.randomUUID(),
      cmd.outcome,
      cmd.reason ?? null,
      cmd.id
    );
  const [done] = await db.batch([mutation, audit(cmd.kind, cmd.id)]);
  return empty(done.meta.changes ? 204 : 409);
}
