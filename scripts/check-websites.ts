// Background website verification: checks businesses whose website was never checked or
// was checked more than 30 days ago. Polite: small concurrency, one request stream per host.
// Usage: npx tsx scripts/check-websites.ts [--limit 500] [--state OH]
import { pool } from '../server/db';
import { runCheckForBusiness } from '../server/services/website-check';
const arg = (k: string, d: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const limit = Number(arg('--limit', '500')); const state = arg('--state', ''); const workers = Number(arg('--concurrency', '4'));
const { rows } = await pool.query(`select b.id, b.website from businesses b
  where b.is_active and b.duplicate_of is null and b.removed_at is null and ($2 = '' or b.state = $2)
    and not exists (select 1 from website_checks w where w.business_id=b.id and w.checked_at > now() - interval '30 days')
  order by (b.website is not null) desc, b.id limit $1`, [limit, state]);
const hostsBusy = new Set<string>(); let done = 0, i = 0;
async function worker() {
  while (i < rows.length) {
    const r = rows[i++]; const host = r.website ? new URL(r.website).host : `none-${r.id}`;
    if (hostsBusy.has(host)) { rows.push(r); continue; }
    hostsBusy.add(host);
    try { const o = await runCheckForBusiness(r.id); done++; if (done % 25 === 0) console.log(done, 'checked', o.status_class); } catch (e) { console.error(r.id, (e as Error).message); }
    finally { hostsBusy.delete(host); if (r.website) await new Promise((s) => setTimeout(s, 500)); }
  }
}
await Promise.all(Array.from({ length: workers }, worker));
const summary = await pool.query(`select status_class, count(*)::int n from (select distinct on (business_id) status_class from website_checks order by business_id, checked_at desc) x group by 1 order by 2 desc`);
console.log(`checked ${done} businesses this run. All-time results:`, Object.fromEntries(summary.rows.map((x: any) => [x.status_class, x.n])));
await pool.end();
