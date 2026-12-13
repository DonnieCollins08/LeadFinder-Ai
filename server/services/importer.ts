// Shared import engine used by the CLI (ingest/import.ts) and admin dataset uploads.
import type pg from 'pg';
import type { NormalizedBusiness } from './normalize';
import { rescoreBusinesses } from './rescore';

type Db = Pick<pg.Client, 'query'>;
const COLS = ['source_ref', 'source_url', 'name', 'category_slug', 'raw_category', 'brand', 'address_line', 'city', 'state', 'postcode', 'lat', 'lon', 'phone', 'email', 'website', 'social', 'opening_hours', 'start_date', 'source_version', 'source_timestamp', 'last_verified_at', 'possibly_outdated', 'conflict_flags', 'dedupe_key', 'raw_tags', 'content_hash', 'contacts'] as const;
const TYPES: Record<string, string> = { lat: 'float8', lon: 'float8', social: 'jsonb', source_version: 'int', source_timestamp: 'timestamptz', last_verified_at: 'timestamptz', possibly_outdated: 'bool', conflict_flags: 'text[]', raw_tags: 'jsonb', contacts: 'jsonb' };
const LOCKABLE = ['name', 'category_slug', 'address_line', 'city', 'postcode', 'phone', 'email', 'website', 'social', 'opening_hours', 'lat', 'lon'];
const colDefs = COLS.map((c) => `${c} ${TYPES[c] || 'text'}`).join(', ');

export type PlaceRow = { source_ref: string; name: string; place_type: string; state: string; lat: number; lon: number; population: number | null };
export type ImportItem = { type: 'business'; row: NormalizedBusiness } | { type: 'place'; row: PlaceRow } | { type: 'skip' };
export type ImportStats = { rows_read: number; skipped: number; inserted: number; updated: number; unchanged: number; duplicates: number; conflicts: number; deactivated: number; places: number; scored: number };

export async function runImport(db: Db, opts: { sourceKey: string; region: string; fileName: string; manifest?: unknown; deactivateMissing: boolean },
  items: AsyncIterable<ImportItem> | Iterable<ImportItem>): Promise<{ jobId: number; stats: ImportStats }> {
  const src = (await db.query(`select id from data_sources where key=$1`, [opts.sourceKey])).rows[0];
  if (!src) throw new Error(`unknown data source ${opts.sourceKey}`);
  const jobId = (await db.query(`insert into import_jobs (source_id, region, file_name, manifest) values ($1,$2,$3,$4) returning id`,
    [src.id, opts.region, opts.fileName, opts.manifest ? JSON.stringify(opts.manifest) : null])).rows[0].id as number;
  const stats: ImportStats = { rows_read: 0, skipped: 0, inserted: 0, updated: 0, unchanged: 0, duplicates: 0, conflicts: 0, deactivated: 0, places: 0, scored: 0 };
  try {
    await db.query('begin');
    await db.query(`create temp table stage (${colDefs}) on commit drop`);
    await db.query(`create temp table stage_places (source_ref text, name text, place_type text, state text, lat float8, lon float8, population int) on commit drop`);
    let batch: NormalizedBusiness[] = [], places: PlaceRow[] = [];
    const seen = new Set<string>();
    for await (const it of items as AsyncIterable<ImportItem>) {
      stats.rows_read++;
      if (it.type === 'skip') { stats.skipped++; continue; }
      if (it.type === 'place') { places.push(it.row); if (places.length >= 2000) { await flushPlaces(db, places); stats.places += places.length; places = []; } continue; }
      if (seen.has(it.row.source_ref)) { stats.skipped++; continue; }
      seen.add(it.row.source_ref);
      if (it.row.conflict_flags.length) stats.conflicts++;
      batch.push(it.row);
      if (batch.length >= 1000) { await flushStage(db, batch); batch = []; }
    }
    if (batch.length) await flushStage(db, batch);
    if (places.length) { await flushPlaces(db, places); stats.places += places.length; }

    await db.query(`insert into places (source_ref,name,place_type,state,lat,lon,population)
      select distinct on (source_ref) source_ref,name,place_type,state,lat,lon,population from stage_places
      on conflict (source_ref) do update set name=excluded.name, place_type=excluded.place_type, lat=excluded.lat, lon=excluded.lon, population=excluded.population`);

    const lockedSet = (c: string) => `${c} = case when '${c}' = any(b.admin_locked_fields) then b.${c} else s.${c} end`;
    const upd = await db.query(`update businesses b set ${LOCKABLE.map(lockedSet).join(', ')},
        source_url=s.source_url, raw_category=s.raw_category, brand=s.brand, state=s.state, start_date=s.start_date,
        source_version=s.source_version, source_timestamp=s.source_timestamp,
        last_verified_at=greatest(b.last_verified_at, s.last_verified_at), possibly_outdated=s.possibly_outdated,
        conflict_flags=s.conflict_flags, dedupe_key=s.dedupe_key, raw_tags=s.raw_tags, content_hash=s.content_hash,
        last_imported_at=now(), is_active=true
      from stage s where b.source_ref = s.source_ref and b.content_hash is distinct from s.content_hash and b.removed_at is null
      returning b.id`);
    stats.updated = upd.rowCount || 0;
    stats.unchanged = (await db.query(`update businesses b set last_imported_at=now(), is_active=true from stage s
      where b.source_ref=s.source_ref and b.content_hash = s.content_hash`)).rowCount || 0;
    const plain = COLS.filter((c) => c !== 'contacts');
    const ins = await db.query(`insert into businesses (source_id, ${plain.join(', ')})
      select $1, ${plain.map((c) => 's.' + c).join(', ')} from stage s
      where not exists (select 1 from businesses b where b.source_ref = s.source_ref) returning id`, [src.id]);
    stats.inserted = ins.rowCount || 0;
    const changedIds = [...upd.rows, ...ins.rows].map((r: any) => r.id);
    if (changedIds.length) {
      await db.query(`delete from business_contacts where business_id = any($1::bigint[])`, [changedIds]);
      await db.query(`insert into business_contacts (business_id, kind, value, normalized, source_tag)
        select b.id, c->>'kind', c->>'value', c->>'normalized', c->>'source_tag'
        from stage s join businesses b on b.source_ref = s.source_ref, jsonb_array_elements(s.contacts) c
        where b.id = any($1::bigint[]) on conflict do nothing`, [changedIds]);
    }
    if (opts.deactivateMissing) {
      stats.deactivated = (await db.query(`update businesses set is_active=false
        where source_id=$1 and state=$2 and is_active and removed_at is null
          and not exists (select 1 from stage s where s.source_ref = businesses.source_ref)`, [src.id, opts.region])).rowCount || 0;
    }
    const states = (await db.query(`select distinct state from stage`)).rows.map((r: any) => r.state);
    for (const st of states) stats.duplicates += await dedupeState(db, st);
    await db.query('commit');
    stats.scored = await rescoreBusinesses(db, changedIds);
    await db.query(`update import_jobs set status='succeeded', finished_at=now(), rows_read=$2, inserted=$3, updated=$4, unchanged=$5, skipped=$6, duplicates=$7, conflicts=$8, deactivated=$9 where id=$1`,
      [jobId, stats.rows_read, stats.inserted, stats.updated, stats.unchanged, stats.skipped, stats.duplicates, stats.conflicts, stats.deactivated]);
    return { jobId, stats };
  } catch (e: any) {
    await db.query('rollback').catch(() => {});
    await db.query(`update import_jobs set status='failed', finished_at=now(), error=$2 where id=$1`, [jobId, String(e?.message || e)]);
    throw e;
  }
}

/** Marks duplicates within a state. Keeps the record with the most source detail. */
export async function dedupeState(db: Db, state: string): Promise<number> {
  await db.query(`update businesses set duplicate_of = null where state=$1 and duplicate_of is not null`, [state]);
  const a = await db.query(`
    with ranked as (
      select id, row_number() over w rn, first_value(id) over w keep_id
      from businesses where state=$1 and is_active and removed_at is null
      window w as (partition by dedupe_key order by jsonb_object_length_safe(raw_tags) desc, id))
    update businesses b set duplicate_of = r.keep_id from ranked r where b.id=r.id and r.rn > 1 returning b.id`, [state]);
  const b = await db.query(`
    update businesses b set duplicate_of = k.id from businesses k
    where b.state=$1 and k.state=$1 and b.is_active and k.is_active and b.duplicate_of is null and k.duplicate_of is null
      and b.phone is not null and b.phone = k.phone and b.id > k.id and similarity(b.name, k.name) > 0.5
      and earth_distance(ll_to_earth(b.lat,b.lon), ll_to_earth(k.lat,k.lon)) < 300
    returning b.id`, [state]);
  return (a.rowCount || 0) + (b.rowCount || 0);
}

async function flushStage(db: Db, rows: NormalizedBusiness[]) {
  await db.query(`insert into stage select * from jsonb_to_recordset($1::jsonb) as x(${colDefs})`, [JSON.stringify(rows)]);
}
async function flushPlaces(db: Db, rows: PlaceRow[]) {
  await db.query(`insert into stage_places select * from jsonb_to_recordset($1::jsonb) as x(source_ref text, name text, place_type text, state text, lat float8, lon float8, population int)`, [JSON.stringify(rows)]);
}
