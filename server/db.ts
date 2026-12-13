import pg from 'pg';
import { config } from './config';

pg.types.setTypeParser(20, (v) => Number(v)); // bigint ids → number (safe below 2^53)
pg.types.setTypeParser(1082, (v) => v); // date → 'YYYY-MM-DD' string

export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  max: Number(process.env.DB_POOL_MAX || 10),
  ssl: /supabase|sslmode=require/.test(config.databaseUrl) ? { rejectUnauthorized: false } : undefined,
});

export type Q = { query: pg.Pool['query'] };

export async function q<T = any>(text: string, params: unknown[] = []): Promise<T[]> {
  const r = await pool.query(text, params as any[]);
  return r.rows as T[];
}
export async function one<T = any>(text: string, params: unknown[] = []): Promise<T | undefined> {
  return (await q<T>(text, params))[0];
}
export async function tx<T>(fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query('begin');
    const r = await fn(c);
    await c.query('commit');
    return r;
  } catch (e) {
    await c.query('rollback').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
