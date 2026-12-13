// Starts a local PostgreSQL server for development (no Supabase account needed).
// In production, point DATABASE_URL at Supabase (or any Postgres 15+) instead.
import EmbeddedPostgres from 'embedded-postgres';
import fs from 'node:fs';
const dir = process.env.PGDATA_DIR || '/var/lib/lfpg/data';
const port = Number(process.env.PGPORT_LOCAL || 54329);
const pg = new EmbeddedPostgres({ databaseDir: dir, user: 'postgres', password: 'postgres', port, persistent: true, onLog: () => {} });
if (!fs.existsSync(dir + '/PG_VERSION')) await pg.initialise();
await pg.start();
try { await pg.createDatabase('leadfinder'); } catch {}
try { await pg.createDatabase('leadfinder_test'); } catch {}
console.log(`postgres ready on ${port}`);
const stop = async () => { await pg.stop(); process.exit(0); };
process.on('SIGINT', stop); process.on('SIGTERM', stop);
setInterval(() => {}, 1 << 30);
