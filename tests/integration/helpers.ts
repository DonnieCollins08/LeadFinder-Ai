import { execSync } from 'node:child_process';
import { createApp } from '../../server/app';
import { resetLimits } from '../../server/lib/ratelimit';
import { pool } from '../../server/db';

export const app = createApp();
let n = 0;
export function resetDb() {
  // Fresh schema + the synthetic fixture (fictional businesses, test DB only).
  execSync('npx tsx scripts/migrate.ts --reset && npx tsx ingest/import.ts tests/fixtures/MI.ndjson.gz', { env: { ...process.env }, stdio: 'pipe' });
  resetLimits();
}
export class Client {
  cookie = '';
  async req(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const res = await app.fetch(new Request(`http://localhost:8787${path}`, {
      method, headers: { 'content-type': 'application/json', 'x-requested-with': 'leadfinder', origin: 'http://localhost:8787', ...(this.cookie ? { cookie: this.cookie } : {}), ...headers },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    }));
    const sc = res.headers.get('set-cookie');
    if (sc) this.cookie = sc.split(';')[0];
    const text = await res.text();
    let json: any = null; try { json = JSON.parse(text); } catch {}
    return { status: res.status, json, text, headers: res.headers };
  }
  get(p: string) { return this.req('GET', p); }
  post(p: string, b: unknown = {}) { return this.req('POST', p, b); }
  patch(p: string, b: unknown) { return this.req('PATCH', p, b); }
}
export async function newUser(email = `user${++n}_${Date.now()}@test.local`, password = 'correct-horse-battery') {
  resetLimits();
  const c = new Client();
  const r = await c.post('/api/auth/register', { email, password, timezone: 'America/Detroit', acceptTerms: true });
  if (r.status !== 200 || !r.json.loggedIn) throw new Error('register failed ' + r.text);
  return c;
}
export async function businessIds(): Promise<number[]> {
  return (await pool.query(`select id from businesses where duplicate_of is null and is_active order by id`)).rows.map((r) => r.id);
}
export { pool };
