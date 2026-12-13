import type pg from 'pg';
import { scoreBusiness } from './scoring';

type Queryable = Pick<pg.Client, 'query'>;

/** Recompute opportunity scores. ids=null → every active business. Returns rows scored. */
export async function rescoreBusinesses(db: Queryable, ids: number[] | null): Promise<number> {
  let lastId = 0, total = 0;
  for (;;) {
    const { rows } = await db.query(
      `select b.id, b.category_slug, b.phone, b.email, b.website, b.social, b.conflict_flags, b.start_date,
              b.source_timestamp, b.last_verified_at, b.possibly_outdated, row_to_json(w) as chk
       from businesses b
       left join lateral (select * from website_checks w where w.business_id=b.id order by checked_at desc limit 1) w on true
       where b.id > $1 and ($2::bigint[] is null or b.id = any($2::bigint[]))
       order by b.id limit 2000`, [lastId, ids]);
    if (!rows.length) break;
    const out = rows.map((r: any) => {
      const s = scoreBusiness(r, r.chk);
      return { business_id: r.id, score: s.score, confidence: s.confidence, website_status: s.website_status,
        opportunities: s.opportunities, services: s.services, opportunity_codes: s.opportunity_codes };
    });
    await db.query(`insert into opportunity_scores (business_id, score, confidence, website_status, opportunities, services, opportunity_codes, computed_at)
      select business_id, score, confidence, website_status, opportunities, services, opportunity_codes, now()
      from jsonb_to_recordset($1::jsonb) as x(business_id bigint, score int, confidence text, website_status text, opportunities jsonb, services text[], opportunity_codes text[])
      on conflict (business_id) do update set score=excluded.score, confidence=excluded.confidence, website_status=excluded.website_status,
        opportunities=excluded.opportunities, services=excluded.services, opportunity_codes=excluded.opportunity_codes, computed_at=now()`, [JSON.stringify(out)]);
    total += rows.length;
    lastId = rows[rows.length - 1].id;
    if (ids && rows.length < 2000) break;
  }
  return total;
}
