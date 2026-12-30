import { renter } from '@stay-own/shared/renter';
import { terms } from '@stay-own/shared/landlord';
import { type usage, type Change } from '@stay-own/shared/manage';
import { hash, hex, renterWrites, type RenterEnv } from './renter.ts';
const json = (data: unknown) =>
  Response.json(data, { headers: { 'Cache-Control': 'no-store' } });
const profileQuery = `SELECT c.id,c.email_normalised AS email,c.first_name AS firstName,c.status,s.scope,
 coalesce((SELECT granted FROM consent_events WHERE contact_id=c.id AND purpose='marketing' ORDER BY id DESC LIMIT 1),0) AS marketing
 FROM contacts c JOIN landlord_sessions s ON s.contact_id=c.id WHERE s.secret_hash=? AND s.expires_at>unixepoch() AND c.status IN ('active','withdrawn')`;
type Profile = {
  id: string;
  email: string;
  firstName: string;
  status: string;
  scope: 'landlord' | 'renter';
  marketing: number;
};
export async function profile(
  db: D1Database,
  session: string,
  responseTarget?: string
) {
  const row = await db
    .prepare(profileQuery)
    .bind(await hash(session))
    .first<Profile>();
  if (!row) return new Response(null, { status: 401 });
  const data = {
    scope: row.scope,
    status: row.status,
    marketing: !!row.marketing,
    source:
      (await db
        .prepare(
          'SELECT source FROM registration_sources WHERE contact_id=? AND role=?'
        )
        .bind(row.id, row.scope)
        .first<string>('source')) ?? 'unknown',
    completed:
      row.status === 'active'
        ? (
            await db
              .prepare(
                `SELECT t.introduction_id id,coalesce(t.property,'Previously reviewed dwelling') property,
    EXISTS(SELECT 1 FROM completed_research cr WHERE cr.introduction_id=t.introduction_id AND cr.contact_id=?) participated
    FROM case_state t WHERE ${row.scope === 'renter' ? 'renter_id' : 'landlord_id'}=? AND EXISTS(SELECT 1 FROM outcomes WHERE introduction_id=t.introduction_id AND outcome='completed')`
              )
              .bind(row.id, row.id)
              .all()
          ).results
        : [],
    responseTarget: responseTarget?.trim() || undefined,
    pendingHelp:
      row.status === 'active' && row.scope === 'landlord'
        ? (
            await db
              .prepare(
                "SELECT offer_id FROM follow_ups WHERE contact_id=? AND purpose='help_with_terms' AND completed_at IS NULL"
              )
              .bind(row.id)
              .all<{ offer_id: string }>()
          ).results.map((r) => r.offer_id)
        : [],
  };
  if (row.scope !== 'renter' || row.status !== 'active') return json(data);
  const home = await db
    .prepare(
      `SELECT h.postcode,h.check_requested,p.flat_unit AS unit,p.building,p.street FROM renter_homes h LEFT JOIN properties p ON p.id=h.property_id WHERE h.contact_id=?`
    )
    .bind(row.id)
    .first<{
      postcode: string;
      check_requested: number;
      unit: string | null;
      building: string | null;
      street: string | null;
    }>();
  const interests = await db
    .prepare(
      'SELECT * FROM renter_interests WHERE contact_id=? ORDER BY is_first_choice DESC'
    )
    .bind(row.id)
    .all<{
      id: string;
      route: string;
      timing: string;
      areas: string;
      search_details: string | null;
      current_or_other: string;
      would_move: string;
      budget_band: string | null;
      discussed_with_landlord: string;
      wants_options_first: number | null;
    }>();
  const services = await db
    .prepare(
      `SELECT purpose FROM follow_ups WHERE contact_id=? AND completed_at IS NULL AND purpose IN ('renter_decision_help','renter_reminder','approach_landlord')`
    )
    .bind(row.id)
    .all<{ purpose: string }>();
  const helpOnly = !!(await db
    .prepare('SELECT 1 FROM help_enquiries WHERE contact_id=?')
    .bind(row.id)
    .first());
  if (!interests.results.length)
    return json({
      ...data,
      firstName: row.firstName,
      interestIds: {},
      helpOnly,
      tasks: services.results.map((t) => t.purpose),
    });
  const approach = await db
    .prepare(
      "SELECT granted FROM consent_events WHERE contact_id=? AND purpose='approach_landlord' ORDER BY id DESC LIMIT 1"
    )
    .bind(row.id)
    .first<number>('granted');
  // Only return reviews already authorised by this renter. A possible match stays private.
  const notices = await db
    .prepare(
      `SELECT review_id,delivered,opened,response,answered,
   CASE WHEN opened IS NOT NULL THEN terms END terms, CASE WHEN opened IS NOT NULL THEN version END version,
   CASE WHEN opened IS NOT NULL THEN programme_start END programme_start
   FROM live_notices WHERE renter_id=? AND coalesce(response,'') NOT IN ('decline','timing')`
    )
    .bind(row.id)
    .all();
  const approved = await db
    .prepare(
      "SELECT review_id,version FROM live_notices WHERE renter_id=? AND response='discuss' AND renter_permission=1"
    )
    .bind(row.id)
    .all();
  const prefs: Record<string, unknown> = {
    firstName: row.firstName,
    email: row.email,
    adult: true,
    privacy: true,
    marketing: data.marketing,
    firstChoice: interests.results[0]?.route,
  };
  for (const i of interests.results) {
    if (i.route === 'buy_current')
      prefs.buy_current = {
        postcode: home?.postcode,
        timing: i.timing,
        ...(i.discussed_with_landlord
          ? { discussed: i.discussed_with_landlord }
          : {}),
        ...(i.wants_options_first !== null
          ? { optionsFirst: !!i.wants_options_first }
          : {}),
      };
    if (i.route === 'rent_to_buy')
      prefs.rent_to_buy = {
        ...(i.areas ? { areas: JSON.parse(i.areas).join(', ') } : {}),
        ...(i.search_details ? { details: JSON.parse(i.search_details) } : {}),
        location: i.current_or_other,
        ...(i.would_move ? { move: i.would_move } : {}),
        timing: i.timing,
      };
    if (i.route === 'new_build')
      prefs.new_build = {
        ...(i.search_details ? { details: JSON.parse(i.search_details) } : {}),
        areas: JSON.parse(i.areas).join(', '),
        timing: i.timing,
        ...(i.budget_band ? { budget: i.budget_band } : {}),
      };
  }
  if (home?.check_requested) prefs.privateCheck = true;
  if (home?.building)
    prefs.address = {
      unit: home.unit ?? '',
      building: home.building,
      street: home.street,
      postcode: home.postcode,
    };
  const checks = await db
    .prepare(
      `SELECT s.revision,s.state,s.confirmed,s.expires,s.check_in,o.moved_in,
    (s.state='active' AND s.check_in<=unixepoch()) due FROM check_status s LEFT JOIN occupancy o ON o.property_id=s.property_id WHERE s.contact_id=?`
    )
    .bind(row.id)
    .first();
  const answers = await db
    .prepare(
      'SELECT conditions,support FROM purchase_preferences WHERE contact_id=?'
    )
    .bind(row.id)
    .first<{ conditions: string; support: string }>();
  return json({
    ...data,
    interestIds: Object.fromEntries(
      interests.results.map((i) => [i.route, i.id])
    ),
    tasks: services.results.map((t) => t.purpose),
    approach: !!approach,
    notices: notices.results,
    approved: approved.results,
    helpOnly,
    renter: renter.parse(prefs),
    checks,
    conditions: JSON.parse(answers?.conditions ?? '[]'),
    support: JSON.parse(answers?.support ?? '[]'),
  });
}
export async function recordUsage(
  db: D1Database,
  session: string,
  event: typeof usage._output
) {
  const owner = event.role === 'landlord';
  const subject = owner ? 'o.property_id' : 'c.id';
  const result = await db
    .prepare(
      `INSERT OR IGNORE INTO decision_usage SELECT DISTINCT c.id,${subject},${owner ? 'o.property_id' : 'NULL'},?
    FROM active_contacts c JOIN landlord_sessions s ON s.contact_id=c.id
    ${owner ? 'JOIN landlord_offers o ON o.contact_id=c.id' : 'JOIN renter_interests i ON i.contact_id=c.id'}
    WHERE s.secret_hash=? AND s.expires_at>unixepoch() AND s.scope=? AND ${owner ? 'o.property_id=?' : "i.route='buy_current'"}`
    )
    .bind(
      event.event,
      await hash(session),
      event.role,
      ...(owner ? [event.property] : [])
    )
    .run();
  return new Response(null, { status: result.success ? 204 : 409 });
}
const eligible = `p.occupancy='tenanted' AND (o.route='sell_to_tenant' OR (o.route='sell' AND json_extract(o.terms_json,'$.sitting')='yes') OR (o.route='later_purchase' AND json_extract(o.terms_json,'$.tenant')='current'))`;
export async function invitation(db: D1Database, token: string) {
  const rows = await db
    .prepare(
      `SELECT p.type,p.street,p.postcode_district,all_offers.route,all_offers.terms_json FROM invitations i JOIN landlord_offers o ON i.offer_id=o.id JOIN contacts c ON c.id=o.contact_id JOIN properties p ON p.id=o.property_id JOIN landlord_offers all_offers ON all_offers.property_id=p.id AND all_offers.contact_id=c.id
 WHERE i.token_hash=? AND i.expires_at>unixepoch() AND i.revoked_at IS NULL AND c.status='active' AND ${eligible} ORDER BY all_offers.rank`
    )
    .bind(await hash(token))
    .all<{
      type: string;
      street: string;
      postcode_district: string;
      route: string;
      terms_json: string | null;
    }>();
  const first = rows.results[0];
  if (!first) return new Response(null, { status: 404 });
  return json({
    type: first.type,
    street: first.street,
    district: first.postcode_district,
    routes: rows.results.map((o) => ({
      route: o.route,
      terms: o.terms_json ? terms.parse(JSON.parse(o.terms_json)) : null,
    })),
  });
}
export async function manage(env: RenterEnv, session: string, change: Change) {
  const db = env.DB,
    secret = await hash(session);
  const sql = (q: string, ...args: (string | number | null)[]) =>
    db.prepare(q).bind(...args);
  const row = await sql(profileQuery, secret).first<Profile>();
  if (!row) return new Response(null, { status: 401 });
  if (row.status === 'withdrawn' && change.kind !== 'delete')
    return new Response(null, { status: 403 });
  if (change.kind === 'open_notice' || change.kind === 'notice_response') {
    if (row.scope !== 'renter') return new Response(null, { status: 403 });
    const clause = `WHERE review_id IN (SELECT review_id FROM live_notices WHERE review_id=? AND renter_id=? AND coalesce(response,'') NOT IN ('decline','timing') AND EXISTS(SELECT 1 FROM landlord_sessions WHERE secret_hash=? AND contact_id=? AND scope='renter' AND expires_at>unixepoch()))`;
    const args = [change.review, row.id, secret, row.id];
    const updated =
      change.kind === 'open_notice'
        ? sql(
            'UPDATE opportunity_notices SET opened=unixepoch() ' +
              clause +
              ' AND opened IS NULL',
            ...args
          )
        : sql(
            'UPDATE opportunity_notices SET response=?,responded=unixepoch() ' +
              clause +
              " AND opened IS NOT NULL AND (response IS NULL OR response='question' OR (response='discuss' AND ?='decline'))",
            change.response,
            ...args,
            change.response
          );
    return new Response(null, {
      status: (await updated.run()).meta.changes ? 204 : 409,
    });
  }
  if (
    change.kind === 'preview_permission' ||
    change.kind === 'decide_permission'
  ) {
    const renterSide = row.scope === 'renter';
    const member = renterSide ? 'renter_id' : 'landlord_id';
    const filter = `FROM live_notices t WHERE review_id=? AND opened IS NOT NULL AND response='discuss'
      AND ${member}=? AND EXISTS(SELECT 1 FROM landlord_sessions WHERE secret_hash=? AND expires_at>unixepoch() AND scope=? AND contact_id=t.${member})
      ${renterSide ? '' : 'AND renter_permission=1'}`;
    const args = [change.review, row.id, secret, row.scope];
    if (change.kind === 'preview_permission') {
      const preview = await sql(
        `SELECT review_id,property,route,terms,version,
        ${renterSide ? "'the registered owner of this dwelling'" : "'the other participant in this review'"} recipient,
        ${renterSide ? 'renter_permission' : 'landlord_permission'} granted ${filter}`,
        ...args
      ).first();
      return preview ? json(preview) : new Response(null, { status: 404 });
    }
    const decision = sql(
      `INSERT INTO consent_events(contact_id,purpose,granted,wording_version,timestamp,scope_id)
      SELECT ${member},'introduction',?,'pilot-review/'||review_id,unixepoch(),id ${filter}`,
      Number(change.granted),
      ...args
    );
    const [saved] = await db.batch([
      decision,
      ...(change.granted
        ? []
        : [
            sql(
              'UPDATE opportunity_notices SET revoked=unixepoch() WHERE review_id=? AND changes()=1',
              change.review
            ),
          ]),
    ]);
    return new Response(null, { status: saved.meta.changes ? 204 : 409 });
  }
  if (change.kind === 'research') {
    if (
      change.figures &&
      (row.scope === 'landlord') !== 'proceeds' in change.figures
    )
      return new Response(null, { status: 400 });
    const member = row.scope === 'renter' ? 'renter_id' : 'landlord_id';
    const eligible = `SELECT t.introduction_id FROM case_state t WHERE t.introduction_id=? AND t.${member}=? AND EXISTS(SELECT 1 FROM outcomes WHERE introduction_id=t.introduction_id AND outcome='completed')
    AND EXISTS(SELECT 1 FROM landlord_sessions WHERE secret_hash=? AND contact_id=t.${member} AND expires_at>unixepoch())`;
    const args = [change.introduction, row.id, secret];
    const saved = change.figures
      ? await sql(
          `INSERT INTO completed_research SELECT id,?,?,?,unixepoch() FROM (SELECT introduction_id id FROM (${eligible})) WHERE true ON CONFLICT(introduction_id,contact_id) DO UPDATE SET figures=excluded.figures,agreed_at=excluded.agreed_at`,
          row.id,
          row.scope,
          JSON.stringify(change.figures),
          ...args
        ).run()
      : await sql(
          `DELETE FROM completed_research WHERE contact_id=? AND introduction_id IN (${eligible})`,
          row.id,
          ...args
        ).run();
    return new Response(null, { status: saved.meta.changes ? 204 : 409 });
  }
  if (change.kind === 'source') {
    await sql(
      `INSERT INTO registration_sources SELECT c.id,s.scope,? FROM active_contacts c JOIN landlord_sessions s ON s.contact_id=c.id
      WHERE s.secret_hash=? AND s.expires_at>unixepoch() ON CONFLICT(contact_id,role) DO UPDATE SET source=excluded.source`,
      change.source,
      secret
    ).run();
    return new Response(null, { status: 204 });
  }
  if (change.kind === 'cancel_terms_help') {
    const res = await sql(
      "DELETE FROM follow_ups WHERE contact_id=? AND offer_id=? AND purpose='help_with_terms' AND completed_at IS NULL AND EXISTS(SELECT 1 FROM landlord_sessions WHERE secret_hash=? AND scope='landlord' AND expires_at>unixepoch())",
      row.id,
      change.offerId,
      secret
    ).run();
    return new Response(null, { status: res.meta.changes ? 204 : 409 });
  }
  const guard = crypto.randomUUID();
  const batch = [
    sql(
      `INSERT INTO manage_guards VALUES((SELECT ? FROM landlord_sessions s JOIN contacts c ON c.id=s.contact_id WHERE s.secret_hash=? AND s.expires_at>unixepoch() AND c.id=? AND c.status=?))`,
      guard,
      secret,
      row.id,
      row.status
    ),
    sql('DELETE FROM manage_guards WHERE key=?', guard),
  ];
  let link: string | undefined;
  if (change.kind === 'move_date') {
    if (row.scope !== 'renter') return new Response(null, { status: 403 });
    batch.push(
      sql(
        "UPDATE occupancy SET moved_in=? WHERE property_id IN (SELECT property_id FROM check_status WHERE contact_id=? AND revision=? AND state<>'stopped')",
        change.movedIn ?? null,
        row.id,
        change.revision
      )
    );
    const saved = await db.batch(batch);
    return new Response(null, {
      status: saved.at(-1)?.meta.changes ? 204 : 409,
    });
  }
  if (
    change.kind === 'withdraw_interest' ||
    change.kind === 'save_search' ||
    change.kind === 'change_home'
  ) {
    if (row.scope !== 'renter') return new Response(null, { status: 403 });
    const search = change.kind === 'save_search' ? change.search : null;
    const rent = search && 'rent_to_buy' in search ? search.rent_to_buy : null;
    const build = search && 'new_build' in search ? search.new_build : null;
    const route =
      change.kind === 'withdraw_interest'
        ? change.route
        : change.kind === 'change_home'
          ? 'buy_current'
          : rent
            ? 'rent_to_buy'
            : 'new_build';
    const previous = await sql(
      'SELECT id,current_or_other FROM renter_interests WHERE contact_id=? AND route=?',
      row.id,
      route
    ).first<{ id: string; current_or_other: string | null }>();
    if (previous?.id !== change.id) return new Response(null, { status: 409 });
    const lock = crypto.randomUUID();
    batch.push(
      sql(
        'INSERT INTO manage_guards VALUES((SELECT ? WHERE (SELECT id FROM renter_interests WHERE contact_id=? AND route=?) IS ?))',
        lock,
        row.id,
        route,
        change.id ?? null
      ),
      sql('DELETE FROM manage_guards WHERE key=?', lock)
    );
    if (change.kind === 'withdraw_interest') {
      batch.push(
        sql(
          "INSERT OR IGNORE INTO registration_sources VALUES(?,'renter','unknown')",
          row.id
        ),
        sql(
          'DELETE FROM renter_interests WHERE contact_id=? AND id=?',
          row.id,
          change.id
        ),
        sql(
          'UPDATE renter_interests SET is_first_choice=1 WHERE id=(SELECT id FROM renter_interests WHERE contact_id=? ORDER BY rowid LIMIT 1) AND NOT EXISTS(SELECT 1 FROM renter_interests WHERE contact_id=? AND is_first_choice=1)',
          row.id,
          row.id
        )
      );
    } else if (change.kind === 'change_home') {
      batch.push(
        sql(
          'UPDATE renter_interests SET id=? WHERE contact_id=? AND id=?',
          crypto.randomUUID(),
          row.id,
          change.id
        )
      );
    } else {
      const values = [
        crypto.randomUUID(),
        rent?.location ?? null,
        rent?.move ?? null,
        rent?.areas || build?.areas
          ? JSON.stringify([rent?.areas ?? build?.areas])
          : null,
        build?.budget ?? null,
        (rent ?? build)!.timing,
        JSON.stringify((rent ?? build)!.details) ?? null,
      ];
      batch.push(
        change.id
          ? sql(
              'UPDATE renter_interests SET id=?,current_or_other=?,would_move=?,areas=?,budget_band=?,timing=?,search_details=? WHERE contact_id=? AND id=?',
              ...values,
              row.id,
              change.id
            )
          : sql(
              'INSERT INTO renter_interests(id,current_or_other,would_move,areas,budget_band,timing,search_details,contact_id,route,is_first_choice) VALUES(?,?,?,?,?,?,?,?,?,NOT EXISTS(SELECT 1 FROM renter_interests WHERE contact_id=?))',
              ...values,
              row.id,
              route,
              row.id
            )
      );
    }
    const losingHome =
      route === 'buy_current' ||
      (route === 'rent_to_buy' &&
        ['current', 'either'].includes(previous?.current_or_other ?? '') &&
        (!rent || rent.location === 'another'));
    if (route === 'buy_current') {
      batch.push(
        sql(
          `DELETE FROM follow_ups WHERE contact_id=? AND completed_at IS NULL AND purpose IN ('renter_decision_help','renter_reminder','approach_landlord')
        AND NOT (purpose='renter_decision_help' AND EXISTS(SELECT 1 FROM help_enquiries WHERE contact_id=?))`,
          row.id,
          row.id
        ),
        sql(
          `INSERT INTO consent_events(contact_id,purpose,granted,wording_version,timestamp)
       SELECT ?,'approach_landlord',0,'renter-home-stop-v1',unixepoch() WHERE (SELECT granted FROM consent_events WHERE contact_id=? AND purpose='approach_landlord' ORDER BY id DESC LIMIT 1)=1`,
          row.id,
          row.id
        )
      );
    }
    if (losingHome) {
      batch.push(
        sql(
          "INSERT INTO opportunity_events(contact_id,property_id,decision) SELECT contact_id,property_id,'stop' FROM check_status WHERE contact_id=? AND state<>'stopped'",
          row.id
        ),
        sql(
          'UPDATE renter_homes SET check_requested=0 WHERE contact_id=?',
          row.id
        ),
        sql(
          'DELETE FROM matches WHERE renter_id=? AND id NOT IN (SELECT match_id FROM introductions)',
          row.id
        ),
        sql(
          "DELETE FROM renter_homes WHERE contact_id=? AND NOT EXISTS(SELECT 1 FROM renter_interests WHERE contact_id=? AND (route='buy_current' OR current_or_other IN ('current','either')))",
          row.id,
          row.id
        )
      );
    }
    if (change.kind === 'change_home')
      batch.push(
        sql('DELETE FROM renter_homes WHERE contact_id=?', row.id),
        sql(
          'INSERT INTO renter_homes(contact_id,postcode) VALUES(?,?)',
          row.id,
          change.postcode
        )
      );
    try {
      await db.batch(batch);
    } catch (error) {
      if (String(error).includes('manage_guards'))
        return new Response(null, { status: 409 });
      throw error;
    }
    return new Response(null, { status: 204 });
  }
  if (change.kind === 'add_purchase') {
    if (row.scope !== 'renter') return new Response(null, { status: 403 });
    const interestId = crypto.randomUUID();
    batch.push(
      sql(
        `INSERT OR IGNORE INTO renter_interests(id,contact_id,route,is_first_choice,timing)
      SELECT ?,?,'buy_current',NOT EXISTS(SELECT 1 FROM renter_interests WHERE contact_id=?),? WHERE NOT EXISTS(SELECT 1 FROM renter_homes WHERE contact_id=? AND postcode<>?)`,
        interestId,
        row.id,
        row.id,
        change.timing,
        row.id,
        change.postcode
      ),
      sql(
        'INSERT OR IGNORE INTO renter_homes(contact_id,postcode) SELECT contact_id,? FROM renter_interests WHERE id=?',
        change.postcode,
        interestId
      ),
      sql(
        'INSERT OR IGNORE INTO purchase_preferences(contact_id,entry) SELECT contact_id,? FROM renter_interests WHERE id=?',
        change.entry,
        interestId
      )
    );
    if (change.entry === 'comparison' && change.handoff)
      batch.push(
        sql(
          'INSERT OR IGNORE INTO comparison_conversions SELECT token,unixepoch()+88200 FROM comparison_sessions WHERE token=? AND completed=1 AND expires>unixepoch() AND EXISTS(SELECT 1 FROM renter_interests WHERE id=?)',
          await hash(change.handoff),
          interestId
        )
      );
    if (change.entry === 'comparison')
      batch.push(
        sql(
          "INSERT INTO comparison_counts(event,total) SELECT 'unattributed',1 WHERE EXISTS(SELECT 1 FROM renter_interests WHERE id=?) AND NOT EXISTS(SELECT 1 FROM comparison_sessions WHERE token=? AND completed=1 AND expires>unixepoch()) ON CONFLICT(event) DO UPDATE SET total=total+1",
          interestId,
          change.handoff ? await hash(change.handoff) : null
        )
      );
    const results = await db.batch(batch);
    return new Response(null, { status: results[2].meta.changes ? 204 : 409 });
  }
  if (
    change.kind === 'purchase_answers' ||
    change.kind === 'purchase_timing' ||
    change.kind === 'activate_checks' ||
    change.kind === 'renew_checks'
  ) {
    if (row.scope !== 'renter') return new Response(null, { status: 403 });
    if (change.kind === 'purchase_answers') {
      batch.push(
        sql(
          `INSERT INTO purchase_preferences(contact_id,conditions,support)
        SELECT contact_id,?,? FROM renter_interests WHERE contact_id=? AND route='buy_current'
        ON CONFLICT(contact_id) DO UPDATE SET conditions=excluded.conditions,support=excluded.support`,
          JSON.stringify(change.conditions),
          JSON.stringify(change.support),
          row.id
        )
      );
    } else if (change.kind === 'purchase_timing') {
      batch.push(
        sql(
          "UPDATE renter_interests SET timing=? WHERE contact_id=? AND route='buy_current'",
          change.timing,
          row.id
        )
      );
    } else {
      const home = await sql(
        `SELECT h.postcode,h.property_id,p.building,p.street,p.flat_unit,s.state,coalesce(s.revision,0) revision FROM active_contacts c LEFT JOIN renter_homes h ON h.contact_id=c.id LEFT JOIN properties p ON p.id=h.property_id LEFT JOIN check_status s ON s.contact_id=c.id
        WHERE c.id=? AND EXISTS(SELECT 1 FROM renter_interests i WHERE i.contact_id=c.id AND (i.route='buy_current' OR i.current_or_other IN ('current','either')))`,
        row.id
      ).first<{
        postcode: string | null;
        building: string | null;
        street: string | null;
        flat_unit: string | null;
        property_id: string | null;
        revision: number;
        state: string | null;
      }>();
      if (!home || home.revision !== change.revision)
        return new Response(null, { status: 409 });
      const lock = crypto.randomUUID();
      batch.push(
        sql(
          `INSERT INTO manage_guards SELECT (SELECT ? FROM active_contacts c LEFT JOIN renter_homes h ON h.contact_id=c.id LEFT JOIN check_status s ON s.contact_id=c.id
        WHERE c.id=? AND h.property_id IS ? AND h.postcode IS ? AND coalesce(s.revision,0)=?)`,
          lock,
          row.id,
          home.property_id,
          home.postcode,
          change.revision
        ),
        sql('DELETE FROM manage_guards WHERE key=?', lock)
      );
      if (change.kind === 'activate_checks') {
        const a = change.address;
        if (
          (home.postcode && a.postcode !== home.postcode) ||
          home.state === 'active'
        )
          return new Response(null, { status: 409 });
        const changed =
          home.property_id &&
          (home.street !== a.street ||
            home.building !== a.building ||
            (home.flat_unit ?? '') !== (a.unit ?? ''));
        const property = crypto.randomUUID();
        if (changed)
          batch.push(
            sql(
              "DELETE FROM follow_ups WHERE contact_id=? AND purpose='approach_landlord' AND completed_at IS NULL",
              row.id
            ),
            sql(
              `INSERT INTO consent_events(contact_id,purpose,granted,wording_version,timestamp)
             SELECT ?,'approach_landlord',0,'address-reset-v1',unixepoch() WHERE (SELECT granted FROM consent_events WHERE contact_id=? AND purpose='approach_landlord' ORDER BY id DESC LIMIT 1)=1`,
              row.id,
              row.id
            )
          );
        batch.push(
          sql('DELETE FROM renter_homes WHERE contact_id=?', row.id),
          sql(
            'INSERT INTO properties(id,flat_unit,building,street,postcode,postcode_district) VALUES(?,?,?,?,?,?)',
            property,
            a.unit || null,
            a.building,
            a.street,
            a.postcode,
            a.postcode.split(' ')[0]
          ),
          sql(
            'INSERT INTO renter_homes(contact_id,property_id,postcode,check_requested,outside_launch_area) VALUES(?,?,?,1,?)',
            row.id,
            property,
            a.postcode,
            env.PILOT_POSTCODES
              ? Number(!env.PILOT_POSTCODES.split(',').includes(a.postcode))
              : null
          ),
          sql(
            'INSERT INTO occupancy VALUES(?,?)',
            property,
            change.movedIn ?? null
          ),
          sql(
            "INSERT INTO opportunity_events(contact_id,property_id,decision) VALUES(?,?,'activate')",
            row.id,
            property
          )
        );
      } else {
        if (!home.property_id || !home.state || home.state === 'stopped')
          return new Response(null, { status: 409 });
        batch.push(
          sql(
            `DELETE FROM matches WHERE renter_id=? AND id NOT IN (SELECT match_id FROM introductions)
          AND EXISTS(SELECT 1 FROM check_status WHERE contact_id=? AND state='paused')`,
            row.id,
            row.id
          ),
          sql(
            "INSERT INTO opportunity_events(contact_id,property_id,decision) VALUES(?,?,'renew')",
            row.id,
            home.property_id
          )
        );
      }
    }
    try {
      const saved = await db.batch(batch);
      return new Response(null, {
        status: saved.at(-1)?.meta.changes ? 204 : 409,
      });
    } catch (error) {
      if (String(error).includes('manage_guards'))
        return new Response(null, { status: 409 });
      throw error;
    }
  } else if (change.kind === 'delete' || change.kind === 'withdraw') {
    batch.push(
      sql(
        "DELETE FROM pending_renters WHERE json_extract(payload,'$.email')=?",
        row.email
      ),
      sql('DELETE FROM tokens WHERE contact_id=?', row.id),
      sql('DELETE FROM landlord_sessions WHERE contact_id=?', row.id)
    );
    if (change.kind === 'delete')
      batch.push(sql('DELETE FROM contacts WHERE id=?', row.id));
    else {
      for (const purpose of [
        'service',
        'marketing',
        'approach_landlord',
        'introduction',
      ])
        batch.push(
          sql(
            "INSERT INTO consent_events(contact_id,purpose,granted,wording_version,timestamp) VALUES(?,?,0,'phase5-withdraw-v1',unixepoch())",
            row.id,
            purpose
          )
        );
      batch.push(
        sql(
          "INSERT INTO opportunity_events(contact_id,property_id,decision) SELECT contact_id,property_id,'stop' FROM check_status WHERE contact_id=? AND state<>'stopped'",
          row.id
        ),
        sql("UPDATE contacts SET status='withdrawn' WHERE id=?", row.id),
        sql(
          'UPDATE invitations SET revoked_at=unixepoch() WHERE offer_id IN(SELECT id FROM landlord_offers WHERE contact_id=?) AND revoked_at IS NULL',
          row.id
        ),
        sql(
          'DELETE FROM follow_ups WHERE contact_id=? AND completed_at IS NULL',
          row.id
        ),
        sql('DELETE FROM help_enquiries WHERE contact_id=?', row.id)
      );
    }
  } else if (change.kind === 'decision_task') {
    if (row.scope !== 'renter') return new Response(null, { status: 403 });
    if (
      change.requested &&
      change.task === 'help' &&
      !(await sql(
        'SELECT 1 FROM renter_interests WHERE contact_id=?',
        row.id
      ).first())
    )
      await sql(
        'INSERT OR IGNORE INTO help_enquiries(contact_id,created_at) VALUES(?,unixepoch())',
        row.id
      ).run();
    if (
      change.requested &&
      change.task === 'reminder' &&
      !(await sql(
        "SELECT 1 FROM renter_interests WHERE contact_id=? AND route='buy_current'",
        row.id
      ).first())
    )
      return new Response(null, { status: 409 });
    const purpose =
      change.task === 'help' ? 'renter_decision_help' : 'renter_reminder';
    batch.push(
      change.requested
        ? sql(
            `INSERT OR IGNORE INTO follow_ups(id,contact_id,purpose,created_at)
          SELECT ?,?,?,unixepoch() WHERE EXISTS(
            SELECT 1 FROM contacts WHERE id=? AND (
              (?='renter_reminder' AND EXISTS(SELECT 1 FROM renter_interests WHERE contact_id=? AND route='buy_current'))
              OR (?='renter_decision_help' AND EXISTS(SELECT 1 FROM contacts WHERE id=?))
            )
          )`,
            crypto.randomUUID(),
            row.id,
            purpose,
            row.id,
            purpose,
            row.id,
            purpose,
            row.id
          )
        : sql(
            'DELETE FROM follow_ups WHERE contact_id=? AND purpose=? AND completed_at IS NULL',
            row.id,
            purpose
          )
    );
  } else if (change.kind === 'cancel_check') {
    if (row.scope !== 'renter') return new Response(null, { status: 403 });
    batch.push(
      sql(
        "INSERT INTO opportunity_events(contact_id,property_id,decision) SELECT contact_id,property_id,'stop' FROM check_status WHERE contact_id=? AND state<>'stopped'",
        row.id
      ),
      sql(
        'UPDATE renter_homes SET check_requested=0 WHERE contact_id=?',
        row.id
      ),
      sql(
        'DELETE FROM matches WHERE renter_id=? AND id NOT IN (SELECT match_id FROM introductions)',
        row.id
      )
    );
  } else if (change.kind === 'approach') {
    if (row.scope !== 'renter') return new Response(null, { status: 403 });
    const current = await sql(
      "SELECT 1 AS present FROM renter_interests WHERE contact_id=? AND route='buy_current'",
      row.id
    ).first();
    if (change.granted && !current) return new Response(null, { status: 409 });
    batch.push(
      sql(
        "INSERT INTO consent_events(contact_id,purpose,granted,wording_version,timestamp) VALUES(?,'approach_landlord',?,'phase6-approach-preview-v1',unixepoch())",
        row.id,
        Number(change.granted)
      )
    );
    if (change.granted)
      batch.push(
        sql(
          "INSERT OR IGNORE INTO follow_ups(id,contact_id,purpose,created_at) VALUES(?,?,'approach_landlord',unixepoch())",
          crypto.randomUUID(),
          row.id
        )
      );
    else
      batch.push(
        sql(
          "DELETE FROM follow_ups WHERE contact_id=? AND purpose='approach_landlord' AND completed_at IS NULL",
          row.id
        )
      );
  } else if (change.kind === 'marketing') {
    batch.push(
      sql(
        "INSERT INTO consent_events(contact_id,purpose,granted,wording_version,timestamp) VALUES(?,'marketing',?,'phase5-preferences-v1',unixepoch())",
        row.id,
        Number(change.enabled)
      )
    );
  } else if (change.kind === 'preferences') {
    if (row.scope !== 'renter' || change.renter.email !== row.email)
      return new Response(null, { status: 403 });
    const id = crypto.randomUUID();
    const routes = await sql(
      'SELECT route FROM renter_interests WHERE contact_id=?',
      row.id
    ).all<{ route: 'buy_current' | 'new_build' | 'rent_to_buy' }>();
    if (
      routes.results.some((i) => !change.renter[i.route]) ||
      routes.results.length !==
        [
          change.renter.buy_current,
          change.renter.new_build,
          change.renter.rent_to_buy,
        ].filter(Boolean).length
    )
      return new Response(null, { status: 409 });
    const a = change.renter.address;
    const keepHome = !!(
      a &&
      change.renter.privateCheck &&
      (await sql(
        `SELECT 1 FROM renter_homes h JOIN properties p ON p.id=h.property_id JOIN check_status s ON s.contact_id=h.contact_id
      WHERE h.contact_id=? AND p.postcode=? AND p.building=? AND p.street=? AND coalesce(p.flat_unit,'')=? AND s.state IN ('active','paused')`,
        row.id,
        a.postcode,
        a.building,
        a.street,
        a.unit
      ).first())
    );
    batch.push(
      sql(
        `INSERT INTO consent_events(contact_id,purpose,granted,wording_version,timestamp)
        SELECT ?,'approach_landlord',0,'phase6-approach-preview-v1',unixepoch()
        WHERE (SELECT granted FROM consent_events WHERE purpose='approach_landlord' AND contact_id=? ORDER BY id DESC LIMIT 1)=1
        AND NOT EXISTS(SELECT 1 FROM renter_homes h LEFT JOIN properties p ON p.id=h.property_id
        WHERE h.contact_id=? AND h.postcode IS ? AND coalesce(p.building,'')=? AND coalesce(p.street,'')=? AND coalesce(p.flat_unit,'')=?)`,
        row.id,
        row.id,
        row.id,
        change.renter.buy_current?.postcode ?? '',
        change.renter.address?.building ?? '',
        change.renter.address?.street ?? '',
        change.renter.address?.unit ?? ''
      ),
      sql(
        `DELETE FROM follow_ups WHERE contact_id=? AND purpose='approach_landlord' AND completed_at IS NULL AND
        (SELECT granted FROM consent_events WHERE purpose='approach_landlord' AND contact_id=? ORDER BY id DESC LIMIT 1)=0`,
        row.id,
        row.id
      ),
      sql('INSERT INTO renter_signup_claims VALUES(?,?)', row.id, id),
      ...(keepHome
        ? []
        : [sql('DELETE FROM renter_homes WHERE contact_id=?', row.id)]),
      sql('DELETE FROM renter_interests WHERE contact_id=?', row.id),
      sql(
        'UPDATE contacts SET first_name=? WHERE id=?',
        change.renter.firstName,
        row.id
      ),
      ...renterWrites(env, change.renter, id, crypto.randomUUID(), keepHome),
      ...(!change.renter.buy_current
        ? [sql('DELETE FROM purchase_preferences WHERE contact_id=?', row.id)]
        : []),
      sql('DELETE FROM renter_signup_claims WHERE claim_id=?', id)
    );
  } else {
    if (row.scope !== 'landlord') return new Response(null, { status: 403 });
    const offer = await sql(
      'SELECT property_id FROM landlord_offers WHERE id=? AND contact_id=?',
      change.offerId,
      row.id
    ).first<{ property_id: string }>();
    if (!offer) return new Response(null, { status: 404 });
    batch.push(
      sql(
        'UPDATE invitations SET revoked_at=unixepoch() WHERE revoked_at IS NULL AND offer_id IN (SELECT id FROM landlord_offers WHERE property_id=? AND contact_id=?)',
        offer.property_id,
        row.id
      )
    );
    if (change.kind === 'revoke')
      batch.push(
        sql(
          `INSERT INTO consent_events(contact_id,purpose,granted,wording_version,timestamp,scope_id)
      SELECT DISTINCT e.contact_id,'introduction',0,'pilot-revocation',unixepoch(),t.id FROM case_state t JOIN consent_events e ON e.id IN (t.renter_event,t.landlord_event)
      WHERE t.property_id=? AND t.landlord_id=? AND e.granted=1 AND t.introduction_id IS NULL`,
          offer.property_id,
          row.id
        )
      );
    if (change.kind === 'revoke')
      batch.push(
        sql(
          `UPDATE matches SET status='possible_match' WHERE id IN (SELECT id FROM case_state WHERE property_id=? AND landlord_id=? AND introduction_id IS NULL AND status='confirmed')`,
          offer.property_id,
          row.id
        )
      );
    if (change.kind === 'property') {
      const p = change.property,
        a = p.address,
        id = offer.property_id;
      const fingerprint = [
        row.email,
        a.postcode,
        a.building,
        a.street,
        a.unit,
      ].map((v) => v.trim().toLowerCase().replace(/\s+/g, ' '));
      batch.push(
        sql(
          'UPDATE properties SET flat_unit=?,building=?,street=?,postcode=?,postcode_district=?,type=?,occupancy=?,in_launch_area=?,address_key=NULL,owner_address_key=? WHERE id=?',
          a.unit || null,
          a.building,
          a.street,
          a.postcode,
          a.postcode.split(' ')[0],
          p.type,
          p.occupancy,
          env.PILOT_POSTCODES
            ? Number(env.PILOT_POSTCODES.split(',').includes(a.postcode))
            : null,
          await hash(JSON.stringify(fingerprint)),
          id
        ),
        sql(
          'DELETE FROM matches WHERE offer_id IN (SELECT id FROM landlord_offers WHERE property_id=?)',
          id
        ),
        sql('UPDATE landlord_offers SET rank=rank+10 WHERE property_id=?', id)
      );
      for (const [index, route] of p.routes.entries())
        batch.push(
          sql(
            `INSERT INTO landlord_offers(id,contact_id,property_id,route,rank) VALUES(?,?,?,?,?) ON CONFLICT(contact_id,property_id,route) DO UPDATE SET rank=excluded.rank`,
            crypto.randomUUID(),
            row.id,
            id,
            route,
            index + 1
          )
        );
      batch.push(
        sql('DELETE FROM landlord_offers WHERE property_id=? AND rank>10', id)
      );
      if (p.occupancy === 'vacant')
        batch.push(
          sql(
            "UPDATE landlord_offers SET terms_json=NULL,terms_status='none' WHERE property_id=? AND (json_extract(terms_json,'$.sitting') IS NOT NULL OR json_extract(terms_json,'$.tenant')='current')",
            id
          )
        );
      else
        batch.push(
          sql(
            "UPDATE landlord_offers SET terms_status='partial' WHERE property_id=? AND route='sell' AND terms_json IS NOT NULL AND json_extract(terms_json,'$.sitting') IS NULL",
            id
          )
        );
    }
    if (change.kind === 'invite') {
      link = hex(crypto.getRandomValues(new Uint8Array(32)));
      batch.push(
        sql(
          `INSERT INTO invitations SELECT ?,o.id,unixepoch()+5184000,NULL FROM landlord_offers o JOIN properties p ON p.id=o.property_id WHERE o.property_id=? AND o.contact_id=? AND ${eligible} ORDER BY o.rank LIMIT 1`,
          await hash(link),
          offer.property_id,
          row.id
        )
      );
    }
  }
  const saved = await db.batch(batch);
  if (link && !saved.at(-1)?.meta.changes)
    return new Response(null, { status: 409 });
  return link
    ? json({ path: '/invite/' + link })
    : new Response(null, { status: 204 });
}
