import { comparisonEvent } from '@stay-own/shared/renter';
import { hash } from './renter.ts';

// Only a page-lifetime random nonce and an enumerated event reach this handler.
export async function comparison(db: D1Database, input: unknown) {
  const parsed = comparisonEvent.safeParse(input);
  if (!parsed.success) return new Response(null, { status: 400 });
  const { event, session } = parsed.data;
  const token = await hash(session);
  const insert = db
    .prepare(
      'INSERT OR IGNORE INTO comparison_sessions(token,expires) VALUES(?,unixepoch()+1800)'
    )
    .bind(token);
  if (event === 'starts') await insert.run();
  else
    await db.batch([
      insert,
      db
        .prepare(
          `UPDATE comparison_sessions SET ${event}=1 WHERE token=? AND expires>unixepoch() AND ${event}=0`
        )
        .bind(token),
    ]);
  return new Response(null, { status: 204 });
}
