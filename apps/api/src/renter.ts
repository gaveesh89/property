import { renter, route, type Renter } from '@stay-own/shared/renter';

export interface EmailSender {
  send(message: {
    from: string;
    to: string;
    subject: string;
    text: string;
  }): Promise<unknown>;
}
export interface RenterEnv {
  DB: D1Database;
  HELP_RESPONSE_TARGET?: string;
  EMAIL?: EmailSender;
  EMAIL_FROM?: string;
  WEB_ORIGIN?: string;
  PILOT_POSTCODES?: string;
}
export function hex(bytes: Uint8Array) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}
export async function hash(value: string) {
  return hex(
    new Uint8Array(
      await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
    )
  );
}
export async function register(
  env: RenterEnv,
  data: Renter,
  sender = env.EMAIL,
  session?: string
) {
  return stageRegistration(
    env,
    'renter',
    data,
    sender,
    data.buy_current?.entry === 'comparison' ? session : undefined
  );
}
export async function stageRegistration(
  env: RenterEnv,
  purpose: 'renter' | 'landlord' | 'access',
  data: { email: string },
  sender = env.EMAIL,
  comparison?: string
) {
  if (
    !data.email.endsWith('@example.com') ||
    !sender ||
    !env.EMAIL_FROM ||
    !env.WEB_ORIGIN
  )
    return new Response(null, { status: 503 });
  const origin = new URL(env.WEB_ORIGIN).origin;
  const proof = hex(crypto.getRandomValues(new Uint8Array(32)));
  const tokenHash = await hash(proof);
  await env.DB.prepare(
    'INSERT INTO pending_renters(token_hash,payload,expires_at,purpose) VALUES (?,?,unixepoch()+?,?)'
  )
    .bind(
      tokenHash,
      JSON.stringify(data),
      purpose === 'access' ? 1800 : 86400,
      purpose
    )
    .run();
  if (comparison)
    await env.DB.prepare(
      'INSERT INTO comparison_pending SELECT ?,unixepoch()+86400,token FROM comparison_sessions WHERE token=? AND completed=1 AND expires>unixepoch()'
    )
      .bind(tokenHash, await hash(comparison))
      .run();
  await sender.send({
    from: env.EMAIL_FROM,
    to: data.email,
    subject:
      purpose === 'access'
        ? 'Manage your Stay & Own details'
        : 'Verify your Stay & Own email',
    text: `Open this link and select Verify my email within ${purpose === 'access' ? '30 minutes' : '24 hours'}.\n\n${origin}/verify#${proof}\n\nIf you did not register, you can ignore this email.\n\nManage your details: ${origin}/manage`,
  });
  return new Response(null, { status: 202 });
}

export async function verify(env: RenterEnv, proof: string) {
  const db = env.DB;
  const key = await hash(proof);
  const raw = await db
    .prepare(
      "SELECT payload,expires_at-86400+1800 AS access_until FROM pending_renters WHERE purpose='renter' AND token_hash=? AND expires_at>unixepoch()"
    )
    .bind(key)
    .first<{ payload: string; access_until: number }>();
  if (!raw) return new Response(null, { status: 410 });
  const r = renter.parse(JSON.parse(raw.payload));
  const id = crypto.randomUUID();
  const property = crypto.randomUUID();
  const sql = (query: string, ...values: (string | number | null)[]) =>
    db.prepare(query).bind(...values);
  // A concurrent verification can create the contact first. Every dependent
  // insertion below is conditional on this transaction owning the new ID.
  const session = hex(crypto.getRandomValues(new Uint8Array(32)));
  const batch = [
    sql('INSERT INTO renter_redemptions VALUES (?)', key),
    sql(
      "INSERT INTO contacts VALUES (?,?,?,unixepoch(),'active',unixepoch()) ON CONFLICT(email_normalised) DO NOTHING",
      id,
      r.email,
      r.firstName
    ),
  ];
  batch.push(
    sql(
      `INSERT OR IGNORE INTO renter_signup_claims SELECT c.id,? FROM contacts c
    WHERE c.email_normalised=? AND c.status='active' AND NOT EXISTS (SELECT 1 FROM renter_interests i WHERE i.contact_id=c.id)
    AND (?=0 OR NOT EXISTS (SELECT 1 FROM help_enquiries h WHERE h.contact_id=c.id))`,
      id,
      r.email,
      Number(!!r.helpOnly)
    )
  );
  if (r.helpOnly) {
    batch.push(
      sql(
        `INSERT OR IGNORE INTO help_enquiries(contact_id,created_at)
      SELECT c.id,unixepoch() FROM contacts c
      WHERE c.email_normalised=? AND c.status='active'`,
        r.email
      ),
      sql(
        `INSERT OR IGNORE INTO follow_ups(id,contact_id,purpose,created_at)
      SELECT ?,c.id,'renter_decision_help',unixepoch() FROM contacts c
      WHERE c.email_normalised=? AND c.status='active'
      AND NOT EXISTS(SELECT 1 FROM follow_ups WHERE contact_id=c.id AND purpose='renter_decision_help' AND completed_at IS NULL)`,
        crypto.randomUUID(),
        r.email
      ),
      sql(
        `INSERT OR IGNORE INTO registration_sources
      SELECT c.id,'renter','unknown' FROM contacts c
      WHERE c.email_normalised=? AND c.status='active'`,
        r.email
      )
    );
    for (const [purpose, granted] of [
      ['service', 1],
      ['marketing', Number(r.marketing)],
    ] as const) {
      batch.push(
        sql(
          `INSERT INTO consent_events(contact_id,purpose,granted,wording_version,timestamp)
        SELECT c.id,?,?,?,unixepoch() FROM contacts c
        WHERE c.email_normalised=? AND c.status='active'
        AND EXISTS(SELECT 1 FROM renter_signup_claims WHERE claim_id=? AND contact_id=c.id)`,
          purpose,
          granted,
          'phase3-review-v1',
          r.email,
          id
        )
      );
    }
  } else batch.push(...renterWrites(env, r, id, property));
  if (r.buy_current)
    batch.push(
      sql(
        `INSERT OR IGNORE INTO purchase_preferences(contact_id,entry) SELECT contact_id,? FROM renter_signup_claims WHERE claim_id=?`,
        r.buy_current.entry ?? 'unknown',
        id
      )
    );
  if (r.buy_current?.entry === 'comparison') {
    batch.push(
      sql(
        'INSERT OR IGNORE INTO comparison_conversions SELECT session_key,unixepoch()+88200 FROM comparison_pending WHERE proof_hash=? AND expires>unixepoch() AND EXISTS(SELECT 1 FROM renter_signup_claims WHERE claim_id=?)',
        key,
        id
      ),
      sql(
        "INSERT INTO comparison_counts(event,total) SELECT 'unattributed',1 WHERE EXISTS(SELECT 1 FROM renter_signup_claims WHERE claim_id=?) AND NOT EXISTS(SELECT 1 FROM comparison_pending WHERE proof_hash=? AND expires>unixepoch()) ON CONFLICT(event) DO UPDATE SET total=total+1",
        id,
        key
      ),
      sql('DELETE FROM comparison_pending WHERE proof_hash=?', key)
    );
  }
  batch.push(sql('DELETE FROM renter_signup_claims WHERE claim_id=?', id));
  batch.push(
    sql(
      `INSERT INTO landlord_sessions SELECT ?,c.id,unixepoch()+1800,'renter' FROM active_contacts c
   WHERE c.email_normalised=? AND (
     EXISTS(SELECT 1 FROM renter_interests WHERE contact_id=c.id)
     OR EXISTS(SELECT 1 FROM help_enquiries WHERE contact_id=c.id)
   )
   AND (c.id=? OR unixepoch()<?)`,
      await hash(session),
      r.email,
      id,
      raw.access_until
    )
  );
  let existing = false;
  try {
    const results = await db.batch(batch);
    // A registration link cannot become a longer-lived sign-in link for a returning renter.
    if (!results.at(-1)?.meta.changes)
      return new Response(null, { status: 410 });
    existing = results[2].meta.changes === 0;
  } catch (error) {
    if (String(error).includes('link unavailable'))
      return new Response(null, { status: 410 });
    throw error;
  }
  const rows = await sql(
    `SELECT c.first_name,i.route,i.is_first_choice,h.outside_launch_area
    FROM contacts c JOIN renter_interests i ON i.contact_id=c.id LEFT JOIN renter_homes h ON h.contact_id=c.id
    WHERE c.email_normalised=? AND c.status='active' ORDER BY i.is_first_choice DESC,i.route`,
    r.email
  ).all<{
    first_name: string;
    route: string;
    outside_launch_area: number | null;
  }>();
  if (!rows.results.length) {
    const help = await sql(
      `SELECT c.first_name FROM contacts c JOIN help_enquiries h ON h.contact_id=c.id
      WHERE c.email_normalised=? AND c.status='active'`,
      r.email
    ).first<{ first_name: string }>();
    if (!help) return new Response(null, { status: 410 });
    return Response.json(
      {
        role: 'renter',
        session,
        existing,
        helpOnly: true,
        next: 'help',
        firstName: help.first_name,
        routes: [],
        outside: false,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }
  return Response.json(
    {
      role: 'renter',
      session,
      existing,
      searchDraft:
        existing &&
        r.firstChoice &&
        r.firstChoice !== 'buy_current' &&
        !rows.results.some((i) => i.route === r.firstChoice)
          ? { [r.firstChoice]: r[r.firstChoice] }
          : undefined,
      requestedSearch:
        !r.firstChoice || r.firstChoice === 'buy_current'
          ? undefined
          : r.firstChoice,
      addPurchase:
        !!r.buy_current && !rows.results.some((x) => x.route === 'buy_current'),
      next: r.buy_current?.next,
      firstName: rows.results[0].first_name,
      routes: rows.results.map((x) => x.route),
      firstChoice: rows.results[0].route,
      outside: rows.results[0].outside_launch_area === 1,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export function renterWrites(
  env: RenterEnv,
  r: Renter,
  id: string,
  property: string,
  keepHome = false
) {
  const batch: D1PreparedStatement[] = [];
  const sql = (query: string, ...values: (string | number | null)[]) =>
    env.DB.prepare(query).bind(...values);
  const claimedContact =
    '(SELECT contact_id FROM renter_signup_claims WHERE claim_id=?)';
  const ifNew =
    ' WHERE EXISTS (SELECT 1 FROM renter_signup_claims WHERE claim_id=?)';
  for (const choice of route.options) {
    const data = r[choice];
    if (!data) continue;
    batch.push(
      sql(
        `INSERT INTO renter_interests SELECT ?,${claimedContact},?,?,?,?,?,?,?,?,?,?` +
          ifNew,
        crypto.randomUUID(),
        id,
        choice,
        Number(choice === r.firstChoice),
        'areas' in data ? JSON.stringify([data.areas]) : null,
        data.timing,
        'budget' in data ? (data.budget ?? null) : null,
        'location' in data ? data.location : null,
        'move' in data ? (data.move ?? null) : null,
        'discussed' in data ? (data.discussed ?? null) : null,
        'optionsFirst' in data ? Number(data.optionsFirst) : null,
        'details' in data && data.details ? JSON.stringify(data.details) : null,
        id
      )
    );
  }
  const postcode = r.address?.postcode ?? r.buy_current?.postcode;
  const outside =
    postcode && env.PILOT_POSTCODES
      ? Number(!env.PILOT_POSTCODES.split(',').includes(postcode))
      : null;
  if (r.address && !keepHome) {
    const a = r.address;
    batch.push(
      sql(
        'INSERT INTO properties(id,flat_unit,building,street,postcode,postcode_district,in_launch_area) SELECT ?,?,?,?,?,?,?' +
          ifNew,
        property,
        a.unit || null,
        a.building,
        a.street,
        a.postcode,
        a.postcode.split(' ')[0],
        outside === null ? null : 1 - outside,
        id
      )
    );
  }
  if (postcode && !keepHome)
    batch.push(
      sql(
        `INSERT INTO renter_homes(contact_id,property_id,postcode,outside_launch_area,check_requested) SELECT ${claimedContact},?,?,?,?` +
          ifNew,
        id,
        r.address ? property : null,
        postcode,
        outside,
        Number(!!r.privateCheck),
        id
      )
    );
  for (const [purpose, granted] of [
    ['service', 1],
    ['marketing', Number(r.marketing)],
  ] as const) {
    batch.push(
      sql(
        `INSERT INTO consent_events(contact_id,purpose,granted,wording_version,timestamp) SELECT ${claimedContact},?,?,?,unixepoch()` +
          ifNew,
        id,
        purpose,
        granted,
        'phase3-review-v1',
        id
      )
    );
  }
  return batch;
}
