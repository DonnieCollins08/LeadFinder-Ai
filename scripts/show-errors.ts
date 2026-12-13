// Prints the most recent server errors (route, time, message, top of stack). No user data.
import pg from 'pg';
import { databaseUrlFromEnv } from '../server/db-url';
const url = databaseUrlFromEnv();
const c = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
await c.connect();
const r = await c.query(`select created_at, route, message, stack from system_errors order by created_at desc limit 5`).catch(async () =>
  c.query(`select route, message, stack from system_errors order by 1 desc limit 5`));
for (const e of r.rows) console.log(`\n== ${e.created_at || ''} ${e.route}\n${e.message}\n${String(e.stack || '').split('\n').slice(0, 6).join('\n')}`);
if (!r.rows.length) console.log('No server errors recorded.');
await c.end();
