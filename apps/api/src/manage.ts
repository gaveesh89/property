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
      route: string;
      timing: string;
      areas: string;
      current_or_other: string;
      would_move: string;
      budget_band: string | null;
      discussed_with_landlord: string;
      wants_options_first: number | null;
    }>();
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
        location: i.current_or_other,
        ...(i.would_move ? { move: i.would_move } : {}),
        timing: i.timing,
      };
    if (i.route === 'new_build')
      prefs.new_build = {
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
  return json({ ...data, renter: renter.parse(prefs) });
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
  if (
    change.kind === 'preview_permission' ||
    change.kind === 'decide_permission'
  ) {
    const renterSide = row.scope === 'renter';
    const member = renterSide ? 'renter_id' : 'landlord_id';
    const filter = `FROM case_state t WHERE review_id=? AND compatible=1 AND introduction_id IS NULL
      AND ${member}=? AND EXISTS(SELECT 1 FROM landlord_sessions WHERE secret_hash=? AND expires_at>unixepoch() AND scope=? AND contact_id=t.${member})
      ${renterSide ? '' : 'AND renter_permission=1'}`;
    const args = [change.review, row.id, secret, row.scope];
    if (change.kind === 'preview_permission') {
      const preview = await sql(
        `SELECT review_id,property,route,terms,version,
        ${renterSide ? "'the registered owner of this dwelling'" : 'renter'} recipient,
        ${renterSide ? 'renter_permission' : 'landlord_permission'} granted ${filter}`,
        ...args
      ).first();
      return preview ? json(preview) : new Response(null, { status: 404 });
    }
    const saved = await sql(
      `INSERT INTO consent_events(contact_id,purpose,granted,wording_version,timestamp,scope_id)
      SELECT ${member},'introduction',?,'pilot-review/'||review_id,unixepoch(),id ${filter}`,
      Number(change.granted),
      ...args
    ).run();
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
  if (change.kind === 'delete' || change.kind === 'withdraw') {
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
        sql("UPDATE contacts SET status='withdrawn' WHERE id=?", row.id),
        sql(
          'UPDATE invitations SET revoked_at=unixepoch() WHERE offer_id IN(SELECT id FROM landlord_offers WHERE contact_id=?) AND revoked_at IS NULL',
          row.id
        ),
        sql(
          'DELETE FROM follow_ups WHERE contact_id=? AND completed_at IS NULL',
          row.id
        )
      );
    }
  } else if (change.kind === 'decision_task') {
    if (row.scope !== 'renter') return new Response(null, { status: 403 });
    const purpose =
      change.task === 'help' ? 'renter_decision_help' : 'renter_reminder';
    batch.push(
      change.requested
        ? sql(
            'INSERT OR IGNORE INTO follow_ups(id,contact_id,purpose,created_at) VALUES(?,?,?,unixepoch())',
            crypto.randomUUID(),
            row.id,
            purpose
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
    batch.push(
      sql(
        `INSERT INTO consent_events(contact_id,purpose,granted,wording_version,timestamp)
        SELECT ?,'approach_landlord',0,'phase6-approach-preview-v1',unixepoch()
        WHERE (SELECT granted FROM consent_events WHERE purpose='approach_landlord' AND contact_id=? ORDER BY id DESC LIMIT 1)=1
        AND NOT EXISTS(SELECT 1 FROM renter_homes h LEFT JOIN properties p ON p.id=h.property_id
        WHERE h.contact_id=? AND h.postcode=? AND coalesce(p.building,'')=? AND coalesce(p.street,'')=? AND coalesce(p.flat_unit,'')=?)`,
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
      sql('DELETE FROM renter_homes WHERE contact_id=?', row.id),
      sql('DELETE FROM renter_interests WHERE contact_id=?', row.id),
      sql(
        'UPDATE contacts SET first_name=? WHERE id=?',
        change.renter.firstName,
        row.id
      ),
      ...renterWrites(env, change.renter, id, crypto.randomUUID()),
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
