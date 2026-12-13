// Applies migrations/*.sql in order (and migrations/supabase/*.sql when --supabase is passed).
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
const url = process.env.DATABASE_URL || 'postgres://postgres:postgres@127.0.0.1:54329/leadfinder';
const supabase = process.argv.includes('--supabase');
const reset = process.argv.includes('--reset');
const c = new pg.Client({ connectionString: url, ssl: /supabase|sslmode=require/.test(url) ? { rejectUnauthorized: false } : undefined });
await c.connect();
if (reset) { await c.query('drop schema public cascade; create schema public;'); console.log('schema reset'); }
await c.query('create table if not exists schema_migrations (version text primary key, applied_at timestamptz not null default now())');
const dirs = ['migrations', ...(supabase ? ['migrations/supabase'] : [])];
for (const d of dirs) {
  for (const f of fs.readdirSync(d).filter((f) => f.endsWith('.sql')).sort()) {
    const v = path.join(d, f);
    const done = await c.query('select 1 from schema_migrations where version=$1', [v]);
    if (done.rowCount) continue;
    let sql = fs.readFileSync(v, 'utf8');
    if (f === '001_init.sql') sql = sql.replace(/create table schema_migrations[^;]+;/, '');
    await c.query('begin');
    try { await c.query(sql); await c.query('insert into schema_migrations(version) values($1)', [v]); await c.query('commit'); console.log('applied', v); }
    catch (e) { await c.query('rollback'); console.error('failed', v, e); process.exit(1); }
  }
}
await c.end();
