// Imports state extracts one at a time, largest-population first, and skips any state that
// would push the database past a size budget (default 420 MB, under Supabase free's 500 MB).
// Usage: tsx scripts/import-budget.ts [--budget-mb=420] <files...>
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import pg from 'pg';
import { databaseUrlFromEnv } from '../server/db-url';

const ORDER = 'CA TX FL NY PA IL OH GA NC MI NJ VA WA AZ TN MA IN MD MO WI CO MN SC AL LA KY OR OK CT UT IA NV AR KS MS NM NE ID WV HI NH ME MT RI DE SD ND AK DC VT WY PR'.split(' ');
const budgetMb = Number(process.argv.find((a) => a.startsWith('--budget-mb='))?.split('=')[1] || 420);
const RATIO = 4.5; // database bytes per compressed extract byte (measured ≈3.8 on MI/OH; padded)
const files = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const code = (f: string) => path.basename(f).split('.')[0].toUpperCase();
files.sort((a, b) => (ORDER.indexOf(code(a)) + 1 || 999) - (ORDER.indexOf(code(b)) + 1 || 999));

const url = databaseUrlFromEnv();
const db = new pg.Client({ connectionString: url, ssl: /supabase|sslmode=require/.test(url) ? { rejectUnauthorized: false } : undefined });
await db.connect();
const sizeMb = async () => Number((await db.query('select pg_database_size(current_database()) as b')).rows[0].b) / 1048576;

const loaded: string[] = [], skipped: string[] = [];
for (const f of files) {
  const now = await sizeMb();
  const est = (fs.statSync(f).size * RATIO) / 1048576;
  if (now + est > budgetMb) { skipped.push(`${code(f)} (~${est.toFixed(0)} MB)`); console.log(`skip ${code(f)}: ${now.toFixed(0)} MB + ~${est.toFixed(0)} MB > ${budgetMb} MB`); continue; }
  console.log(`import ${code(f)} (db ${now.toFixed(0)} MB, est +${est.toFixed(0)} MB)`);
  const r = spawnSync('npx', ['tsx', 'ingest/import.ts', '--cold-call', f], { stdio: 'inherit', env: process.env });
  if (r.status !== 0) { console.error(`import failed for ${code(f)}`); process.exit(1); }
  loaded.push(code(f));
}
const leads = (await db.query("select count(*)::int as n from businesses")).rows[0].n;
console.log(`\nDONE. Database ${(await sizeMb()).toFixed(0)} MB of ${budgetMb} MB budget. Leads: ${leads}.`);
console.log(`Loaded (${loaded.length}): ${loaded.join(' ')}`);
console.log(`Skipped (${skipped.length}): ${skipped.join(', ') || 'none'}`);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,
  `### Nationwide load\n- Database: ${(await sizeMb()).toFixed(0)} MB (budget ${budgetMb} MB)\n- Leads: ${leads}\n- Loaded: ${loaded.join(' ')}\n- Skipped: ${skipped.join(', ') || 'none'}\n`);
await db.end();
