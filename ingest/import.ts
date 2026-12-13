// Import processed OpenStreetMap extracts (ndjson.gz from extract_osm_pois.py).
// Usage: npx tsx ingest/import.ts data/processed/MI.ndjson.gz [data/processed/OH.ndjson.gz] [--cold-call] [--rescore-all]
// --cold-call keeps only businesses that list a valid US phone number and NO website (the product's target list).
import fs from 'node:fs';
import zlib from 'node:zlib';
import readline from 'node:readline';
import path from 'node:path';
import pg from 'pg';
import { normalizeOsm } from '../server/services/normalize';
import { runImport, type ImportItem } from '../server/services/importer';
import { rescoreBusinesses } from '../server/services/rescore';

const url = process.env.DATABASE_URL || 'postgres://postgres:postgres@127.0.0.1:54329/leadfinder';
const files = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const coldCall = process.argv.includes('--cold-call');
const client = new pg.Client({ connectionString: url, ssl: /supabase|sslmode=require/.test(url) ? { rejectUnauthorized: false } : undefined });

async function* readItems(file: string): AsyncGenerator<ImportItem> {
  const rl = readline.createInterface({ input: fs.createReadStream(file).pipe(zlib.createGunzip()), crlfDelay: Infinity });
  for await (const line of rl) {
    if (!line.trim()) continue;
    let rec: any;
    try { rec = JSON.parse(line); } catch { yield { type: 'skip' }; continue; }
    if (rec.kind === 'place') {
      const pop = Number.parseInt(String(rec.population || '').replace(/\D/g, ''), 10);
      yield { type: 'place', row: { source_ref: `osm:node:${rec.osm_id}`, name: rec.name, place_type: rec.place, state: rec.state, lat: rec.lat, lon: rec.lon, population: Number.isFinite(pop) ? pop : null } };
      continue;
    }
    if (typeof rec.lat !== 'number' || typeof rec.lon !== 'number' || Math.abs(rec.lat) > 90 || Math.abs(rec.lon) > 180) { yield { type: 'skip' }; continue; }
    const n = normalizeOsm(rec);
    // Cold-call mode: keep only businesses with a callable phone number and no website listed.
    if (n && coldCall && (!n.phone || n.website)) { yield { type: 'skip' }; continue; }
    yield n ? { type: 'business', row: n } : { type: 'skip' };
  }
}

async function main() {
  if (!files.length) { console.error('usage: import.ts <file.ndjson.gz>...'); process.exit(1); }
  await client.connect();
  // Big states take minutes to de-duplicate; hosted Postgres (Supabase) cancels long statements by default.
  await client.query('set statement_timeout = 0');
  for (const file of files) {
    const region = path.basename(file).split('.')[0].toUpperCase();
    const mf = path.join(path.dirname(file), 'MANIFEST.txt');
    const manifest = fs.existsSync(mf) ? { text: fs.readFileSync(mf, 'utf8') } : undefined;
    const { jobId, stats } = await runImport(client, { sourceKey: 'osm', region, fileName: path.basename(file), manifest, deactivateMissing: true }, readItems(file));
    console.log(`${region} (job ${jobId}):`, stats);
  }
  if (process.argv.includes('--rescore-all')) console.log('rescored', await rescoreBusinesses(client, null));
  await client.end();
}
main().catch((e) => { console.error(e); process.exit(1); });
