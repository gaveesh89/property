import { demand, activity } from './metrics.ts';
import { hash, hex, type RenterEnv } from './renter.ts';
import {
  liveIntroductionsAvailable,
  resolveIntroductionMode,
  type Command,
  type Tab,
  type Row,
} from '@stay-own/shared/founder';
export interface FounderEnv extends RenterEnv {
  ADMIN_EMAILS?: string;
  INTRODUCTIONS_ENABLED?: string;
  INTRODUCTION_MODE?: string;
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
const transactionRows = `SELECT t.id,t.status,t.exact_home,t.purchase_window,t.moved_in,t.occupied_months,
CASE WHEN t.route='later_purchase' AND json_extract(t.terms,'$.prior')='yes' THEN max(0,json_extract(t.terms,'$.months')-t.occupied_months) END months_remaining,
n.delivered,n.programme_start,n.opened,n.response,n.answered,n.revoked,t.renter,t.landlord,t.renter_address,t.property,t.renter_wishes,t.landlord_wishes,
 coalesce((SELECT finding FROM finance_reviews WHERE match_id=t.id ORDER BY id DESC LIMIT 1),json_extract(t.checks,'$.finance'),'unknown') finance,t.route,t.terms,t.version,t.review_id,t.checks,t.disposition,t.blocker,t.reviewed_at,t.reviewer,t.compatible,t.renter_permission,t.landlord_permission,t.introduction_id,
 (SELECT group_concat(role||' '||figures,'; ') FROM completed_research WHERE introduction_id=t.introduction_id) optional_research,
 (SELECT outcome FROM outcomes WHERE introduction_id=t.introduction_id ORDER BY rowid DESC LIMIT 1) outcome,
 (SELECT stall_reason FROM outcomes WHERE introduction_id=t.introduction_id ORDER BY rowid DESC LIMIT 1) stall_reason,
 (SELECT kind FROM introductions WHERE id=t.introduction_id) introduction_kind FROM review_context t LEFT JOIN opportunity_notices n ON n.review_id=t.review_id`;
const queries: Record<Tab, string> = {
  clarify: `SELECT DISTINCT p.id,CASE WHEN m.contact_id IS NULL THEN 'Owner' ELSE 'Renter' END role,p.type,p.flat_unit,p.building,p.street,p.postcode,
  CASE WHEN coalesce(trim(p.flat_unit),'')='' AND coalesce(p.type,'house')='house' THEN 'Confirm whole home or request unit' ELSE 'Request a corrected unit' END next_step
  FROM properties p LEFT JOIN monitored m ON m.property_id=p.id LEFT JOIN dwelling_keys k ON k.id=p.id
  WHERE k.id IS NULL AND (m.contact_id IS NOT NULL OR EXISTS(SELECT 1 FROM landlord_offers o JOIN active_contacts c ON c.id=o.contact_id WHERE o.property_id=p.id))`,
  opportunities:
    transactionRows +
    ' WHERE t.introduction_id IS NULL AND t.compatible=1 AND t.exact_home=1',
  people: `SELECT c.id,c.first_name name,c.email_normalised email,coalesce((SELECT group_concat(route,', ') FROM renter_interests WHERE contact_id=c.id),CASE WHEN EXISTS(SELECT 1 FROM help_enquiries WHERE contact_id=c.id) THEN 'help_only' END) renter_routes,(SELECT count(DISTINCT property_id) FROM landlord_offers WHERE contact_id=c.id) properties,coalesce((SELECT route FROM renter_interests WHERE contact_id=c.id AND is_first_choice=1),CASE WHEN EXISTS(SELECT 1 FROM help_enquiries WHERE contact_id=c.id) THEN 'help_only' END) first_choice,(SELECT granted FROM consent_events WHERE contact_id=c.id AND purpose='service' ORDER BY id DESC LIMIT 1) service,(SELECT granted FROM consent_events WHERE contact_id=c.id AND purpose='marketing' ORDER BY id DESC LIMIT 1) marketing,(SELECT granted FROM consent_events WHERE contact_id=c.id AND purpose='approach_landlord' ORDER BY id DESC LIMIT 1) approach_permission FROM active_contacts c`,
  help_only: `SELECT c.id,c.first_name name,c.email_normalised email,h.created_at requested FROM help_enquiries h JOIN active_contacts c ON c.id=h.contact_id WHERE NOT EXISTS(SELECT 1 FROM renter_interests i WHERE i.contact_id=h.contact_id)`,
  properties: `SELECT o.id,p.id property_id,c.first_name owner,p.postcode_district district,trim(coalesce(p.flat_unit,'')||' '||p.building||' '||p.street||', '||p.postcode) address,p.occupancy,o.route,o.rank,o.terms_status,o.terms_json terms FROM landlord_offers o JOIN active_contacts c ON c.id=o.contact_id JOIN properties p ON p.id=o.property_id`,
  transactions: transactionRows,
  possible:
    transactionRows + " WHERE t.status IN ('possible_match','needs_check')",
  approaches: `SELECT f.id,c.first_name name,c.email_normalised email,f.created_at requested FROM follow_ups f JOIN active_contacts c ON c.id=f.contact_id WHERE f.completed_at IS NULL AND f.purpose='approach_landlord' AND (SELECT granted FROM consent_events WHERE purpose='approach_landlord' AND contact_id=c.id ORDER BY id DESC LIMIT 1)=1`,
  help: `SELECT f.id,'Pilot founder' task_owner,c.first_name name,c.email_normalised email,o.route,p.postcode_district district,f.created_at requested FROM follow_ups f JOIN active_contacts c ON c.id=f.contact_id JOIN landlord_offers o ON o.id=f.offer_id JOIN properties p ON p.id=o.property_id WHERE f.completed_at IS NULL AND f.purpose='help_with_terms'`,
  renter_tasks: `SELECT f.id,'Pilot founder' task_owner,c.first_name name,c.email_normalised email,f.purpose route,NULL district,f.created_at requested FROM follow_ups f JOIN active_contacts c ON c.id=f.contact_id WHERE f.completed_at IS NULL AND f.purpose IN ('renter_decision_help','renter_reminder')`,
  new_build: `SELECT i.id,c.first_name name,c.email_normalised email,i.areas,i.timing,i.budget_band FROM renter_interests i JOIN active_contacts c ON c.id=i.contact_id WHERE i.route='new_build'`,
};
const totals = `SELECT ${demand}
(SELECT count(DISTINCT i.contact_id) FROM renter_interests i JOIN active_contacts c ON c.id=i.contact_id) renters,
(SELECT count(*) FROM help_enquiries h JOIN active_contacts c ON c.id=h.contact_id WHERE NOT EXISTS(SELECT 1 FROM renter_interests i WHERE i.contact_id=h.contact_id)) help_only,
(SELECT count(DISTINCT o.property_id) FROM landlord_offers o JOIN active_contacts c ON c.id=o.contact_id) properties,
(SELECT count(DISTINCT o.property_id) FROM current_proposals o JOIN active_contacts c ON c.id=o.contact_id) usable,
(SELECT count(DISTINCT subject) FROM pilot_usage WHERE event='estimate') estimates,
(SELECT count(DISTINCT subject) FROM pilot_usage d WHERE event='estimate' AND EXISTS(SELECT 1 FROM pilot_usage a WHERE a.contact_id=d.contact_id AND a.subject=d.subject AND a.event IN ('finish_private','ask_help','revisit','share'))) renter_decisions,
(SELECT count(DISTINCT subject) FROM pilot_usage WHERE event='compare') comparisons,
(SELECT count(DISTINCT subject) FROM pilot_usage d WHERE event='compare' AND EXISTS(SELECT 1 FROM pilot_usage a WHERE a.subject=d.subject AND a.event IN ('keep_private','keep_letting','draft'))) landlord_decisions,
(SELECT count(DISTINCT subject) FROM pilot_usage WHERE event='direct') direct_entries,
(SELECT count(DISTINCT a.subject) FROM pilot_usage a JOIN pilot_usage b USING(subject) WHERE a.event='direct' AND b.event='compare') overlap,
(SELECT count(DISTINCT u.subject) FROM pilot_usage u JOIN first_usable_path f ON f.property_id=u.subject WHERE f.path='compare' AND u.event='compare') compare_saves,
(SELECT count(DISTINCT u.subject) FROM pilot_usage u JOIN first_usable_path f ON f.property_id=u.subject WHERE f.path='direct' AND u.event='direct') direct_saves,
(SELECT count(*) FROM case_state) cases,
(SELECT count(*) FROM case_state WHERE reviewed_at IS NOT NULL) reviewed,
(SELECT count(*) FROM review_context WHERE compatible=1 AND exact_home=1) compatible,
(SELECT count(*) FROM live_notices WHERE response='discuss' AND renter_permission=1 AND landlord_permission=1) permitted,
(SELECT count(*) FROM founder_transactions WHERE introduction_id IS NOT NULL) introductions,
(SELECT count(*) FROM founder_transactions t JOIN introductions n ON n.id=t.introduction_id WHERE n.kind='simulation') simulated_introductions,
(SELECT count(*) FROM founder_transactions t JOIN introductions n ON n.id=t.introduction_id WHERE n.kind='live') live_introductions,
(SELECT count(DISTINCT t.introduction_id) FROM founder_transactions t JOIN outcomes u ON u.introduction_id=t.introduction_id AND u.outcome='conversation_held') conversations`;
const breakdown = [
  ...activity,
  `SELECT 'Reviewed case disposition' category,disposition label,count(*) total FROM case_state WHERE disposition IS NOT NULL GROUP BY disposition`,
  `SELECT 'Decision tool' category, event label,count(DISTINCT subject) total FROM pilot_usage GROUP BY event`,
  `SELECT 'First usable save by path' category,path label,count(DISTINCT f.property_id) total FROM first_usable_path f JOIN landlord_offers o ON o.property_id=f.property_id JOIN active_contacts c ON c.id=o.contact_id GROUP BY path`,
  `SELECT role||' registration source' category,coalesce(s.source,'unknown') label,count(*) total FROM (
   SELECT DISTINCT 'renter' role,i.contact_id FROM renter_interests i JOIN active_contacts c ON c.id=i.contact_id UNION ALL
   SELECT DISTINCT 'renter',h.contact_id FROM help_enquiries h JOIN active_contacts c ON c.id=h.contact_id WHERE NOT EXISTS(SELECT 1 FROM renter_interests i WHERE i.contact_id=h.contact_id) UNION ALL
   SELECT DISTINCT 'landlord',o.contact_id FROM landlord_offers o JOIN active_contacts c ON c.id=o.contact_id
  ) registrations LEFT JOIN registration_sources s USING(role,contact_id) GROUP BY role,2`,
  `SELECT 'All selected renter routes' category,i.route label,count(DISTINCT c.id) total FROM renter_interests i JOIN active_contacts c ON c.id=i.contact_id GROUP BY i.route`,
  `SELECT 'Usable proposals by route' category,o.route label,count(DISTINCT property_id) total FROM current_proposals o JOIN active_contacts c ON c.id=o.contact_id GROUP BY o.route`,
  `SELECT 'Finance review' category,coalesce((SELECT finding FROM finance_reviews WHERE match_id=case_state.id ORDER BY id DESC LIMIT 1),json_extract(checks,'$.finance'),'unknown') label,count(*) total FROM case_state GROUP BY 2`,
  `SELECT 'Timing review' category,coalesce(json_extract(checks,'$.timing'),'unknown') label,count(*) total FROM case_state GROUP BY 2`,
  `SELECT 'Renter first choice' category,i.route label,count(*) total FROM renter_interests i JOIN active_contacts c ON c.id=i.contact_id WHERE is_first_choice=1 GROUP BY i.route`,
  `SELECT 'Renter area' category,coalesce(substr(h.postcode,1,instr(h.postcode,' ')-1),json_extract(i.areas,'$[0]'),'Unspecified') label,count(*) total FROM renter_interests i JOIN active_contacts c ON c.id=i.contact_id LEFT JOIN renter_homes h ON h.contact_id=c.id WHERE i.is_first_choice=1 GROUP BY 2`,
  `SELECT 'Landlord route' category,route label,count(DISTINCT property_id) total FROM landlord_offers o JOIN active_contacts c ON c.id=o.contact_id GROUP BY route`,
  `SELECT 'Occupancy' category,p.occupancy label,count(DISTINCT p.id) total FROM landlord_offers o JOIN active_contacts c ON c.id=o.contact_id JOIN properties p ON p.id=o.property_id GROUP BY p.occupancy`,
  `SELECT 'Sale window' category,coalesce(json_extract(o.terms_json,'$.window'),'Unspecified') label,count(DISTINCT property_id) total FROM landlord_offers o JOIN active_contacts c ON c.id=o.contact_id WHERE route='sell' GROUP BY 2`,
  `SELECT 'Earliest purchase (months)' category,coalesce(json_extract(o.terms_json,'$.months'),'Unspecified') label,count(DISTINCT property_id) total FROM landlord_offers o JOIN active_contacts c ON c.id=o.contact_id WHERE route='later_purchase' GROUP BY 2`,
  `SELECT 'Concession expiry' category,coalesce(json_extract(o.terms_json,'$.concession.until'),'Unspecified') label,count(DISTINCT property_id) total FROM landlord_offers o JOIN active_contacts c ON c.id=o.contact_id WHERE route='sell_to_tenant' GROUP BY 2`,
  `SELECT 'Outcome' category,u.outcome label,count(DISTINCT t.introduction_id) total FROM founder_transactions t JOIN outcomes u ON u.introduction_id=t.introduction_id GROUP BY u.outcome`,
  `SELECT 'Introduction kind' category,n.kind label,count(*) total FROM founder_transactions t JOIN introductions n ON n.id=t.introduction_id GROUP BY n.kind`,
];
const columns: Record<Tab, string[]> = {
  clarify: ['id', 'role', 'next_step'],
  opportunities: ['id', 'status', 'delivered', 'opened', 'response', 'revoked'],
  people: ['id', 'properties', 'service', 'marketing', 'approach_permission'],
  help_only: ['id', 'requested'],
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
    'introduction_kind',
    'outcome',
    'stall_reason',
  ],
  possible: ['id', 'status'],
  approaches: ['id', 'requested'],
  help: ['id', 'route', 'requested'],
  renter_tasks: ['id', 'route', 'requested'],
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
    const introductionMode = resolveIntroductionMode(
      env.INTRODUCTION_MODE,
      env.INTRODUCTIONS_ENABLED
    );
    return json({
      counts: batch[3].results[0],
      breakdown: batch.slice(5).flatMap((result) => result.results),
      rows: batch[2].results,
      total: batch[4].results[0].total,
      enabled: introductionMode === 'simulation',
      introductionMode,
      liveAvailable: liveIntroductionsAvailable,
    });
  }
  let mutation: D1PreparedStatement;
  if (cmd.kind === 'clarify') {
    mutation = sql(
      `INSERT OR IGNORE INTO clarified_homes SELECT id,?,unixepoch() FROM properties WHERE id=? AND coalesce(trim(flat_unit),'')='' AND coalesce(type,'house')='house'`,
      admin,
      cmd.id
    );
  } else if (cmd.kind === 'deliver') {
    if (!cmd.disclosure) return empty(400);
    mutation = sql(
      `INSERT OR IGNORE INTO opportunity_notices(review_id,property_id,dwelling,reviewer,delivered,programme_start)
    SELECT review_id,renter_home,dwelling,?,unixepoch(),? FROM review_context
    WHERE id=? AND review_id=? AND compatible=1 AND exact_home=1 AND introduction_id IS NULL
    AND (route<>'later_purchase' OR json_extract(terms,'$.months')<=CASE WHEN json_extract(terms,'$.prior')='yes' THEN occupied_months
    ELSE (strftime('%Y','now')-strftime('%Y',?))*12+strftime('%m','now')-strftime('%m',?)-(strftime('%d','now')<strftime('%d',?)) END)`,
      admin,
      cmd.programme ?? null,
      cmd.id,
      cmd.review,
      cmd.programme ?? null,
      cmd.programme ?? null,
      cmd.programme ?? null
    );
  } else if (cmd.kind === 'answered') {
    mutation = sql(
      "UPDATE opportunity_notices SET answered=unixepoch() WHERE review_id=? AND answered IS NULL AND review_id IN(SELECT review_id FROM live_notices WHERE id=? AND response='question')",
      cmd.review,
      cmd.id
    );
  } else if (cmd.kind === 'retract') {
    mutation = sql(
      'UPDATE opportunity_notices SET revoked=unixepoch() WHERE review_id=? AND revoked IS NULL AND EXISTS(SELECT 1 FROM case_state WHERE id=? AND review_id=? AND introduction_id IS NULL)',
      cmd.review,
      cmd.id,
      cmd.review
    );
  } else if (cmd.kind === 'finance')
    mutation = sql(
      'INSERT INTO finance_reviews(match_id,reviewer,finding,recorded_at) SELECT id,?,?,unixepoch() FROM case_state WHERE id=?',
      admin,
      cmd.finding,
      cmd.id
    );
  else if (cmd.kind === 'complete_task')
    mutation = sql(
      `UPDATE follow_ups SET completed_at=unixepoch() WHERE id=? AND completed_at IS NULL AND contact_id IN (SELECT id FROM active_contacts)
      AND (purpose<>'approach_landlord' OR (?=1 AND (SELECT granted FROM consent_events e WHERE e.contact_id=follow_ups.contact_id AND e.purpose='approach_landlord' ORDER BY id DESC LIMIT 1)=1))`,
      cmd.id,
      Number(!!cmd.recipient && !!cmd.scope)
    );
  else if (cmd.kind === 'review') {
    const review = crypto.randomUUID();
    const results = await db.batch([
      sql(
        `INSERT INTO case_reviews SELECT ?,id,version,?,?,unixepoch(),?,? FROM case_state
        WHERE id=? AND version=? AND review_id IS ? AND introduction_id IS NULL`,
        review,
        JSON.stringify(cmd.checks),
        admin,
        cmd.checks.timing === 'incompatible' && cmd.disposition !== 'declined'
          ? 'deferred'
          : (cmd.disposition ?? 'open'),
        cmd.blocker ?? null,
        cmd.id,
        cmd.version,
        cmd.previous
      ),
      sql(
        'UPDATE matches SET status=? WHERE id=? AND EXISTS(SELECT 1 FROM case_reviews WHERE id=?)',
        cmd.status,
        cmd.id,
        review
      ),
      audit('review_' + cmd.status, cmd.id),
    ]);
    return empty(results[0].meta.changes ? 204 : 409);
  } else if (cmd.kind === 'introduce') {
    if (
      resolveIntroductionMode(
        env.INTRODUCTION_MODE,
        env.INTRODUCTIONS_ENABLED
      ) !== 'simulation'
    )
      return empty(409);
    const results = await db.batch([
      sql('INSERT INTO introduction_gate VALUES(?)', cmd.id),
      sql(
        `INSERT OR IGNORE INTO introductions(id,match_id,renter_permission,landlord_permission,created_at,kind) SELECT ?,id,renter_event,landlord_event,unixepoch(),'simulation' FROM live_notices WHERE id=? AND review_id=? AND response='discuss' AND renter_permission=1 AND landlord_permission=1 AND introduction_id IS NULL`,
        crypto.randomUUID(),
        cmd.id,
        cmd.review
      ),
      sql('DELETE FROM introduction_gate WHERE match_id=?', cmd.id),
      audit('introduce_attempt', cmd.id),
    ]);
    return empty(results[1].meta.changes ? 204 : 409);
  } else
    mutation = sql(
      `INSERT INTO outcomes SELECT ?,introduction_id,?,?,unixepoch() FROM founder_transactions WHERE id=? AND introduction_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM outcomes u WHERE u.introduction_id=founder_transactions.introduction_id AND u.outcome=?)`,
      crypto.randomUUID(),
      cmd.outcome,
      cmd.reason ?? null,
      cmd.id,
      cmd.outcome
    );
  const [done] = await db.batch([mutation, audit(cmd.kind, cmd.id)]);
  return empty(done.meta.changes ? 204 : 409);
}
