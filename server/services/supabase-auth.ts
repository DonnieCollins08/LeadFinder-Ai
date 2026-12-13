// Supabase Auth bridge (AUTH_PROVIDER=supabase). The browser signs in with Supabase,
// then posts its access token here; we verify it and issue our own httpOnly session.
// Supports legacy HS256 JWT secrets and the newer asymmetric signing keys (JWKS).
import crypto from 'node:crypto';
import { config } from '../config';

let jwksCache: { at: number; keys: any[] } | null = null;
async function jwks() {
  if (jwksCache && Date.now() - jwksCache.at < 10 * 60000) return jwksCache.keys;
  const r = await fetch(`${config.supabaseUrl}/auth/v1/.well-known/jwks.json`);
  if (!r.ok) throw new Error('jwks fetch failed');
  jwksCache = { at: Date.now(), keys: ((await r.json()) as any).keys || [] };
  return jwksCache.keys;
}

const b64 = (s: string) => Buffer.from(s, 'base64url');

export async function verifySupabaseToken(token: string): Promise<{ sub: string; email: string; emailVerified: boolean } | null> {
  const [h, p, s] = token.split('.');
  if (!h || !p || !s) return null;
  let header: any, payload: any;
  try { header = JSON.parse(b64(h).toString()); payload = JSON.parse(b64(p).toString()); } catch { return null; }
  const data = Buffer.from(`${h}.${p}`);
  let ok = false;
  if (header.alg === 'HS256' && config.supabaseJwtSecret) {
    const exp = crypto.createHmac('sha256', config.supabaseJwtSecret).update(data).digest();
    ok = exp.length === b64(s).length && crypto.timingSafeEqual(exp, b64(s));
  } else if (header.alg === 'ES256' || header.alg === 'RS256') {
    const jwk = (await jwks()).find((k) => k.kid === header.kid);
    if (!jwk) return null;
    const key = crypto.createPublicKey({ key: jwk, format: 'jwk' });
    ok = crypto.verify(header.alg === 'RS256' ? 'sha256' : 'sha256', data, header.alg === 'ES256' ? { key, dsaEncoding: 'ieee-p1363' } : key, b64(s));
  }
  if (!ok) return null;
  const now = Math.floor(Date.now() / 1000);
  if (!payload.exp || payload.exp < now || payload.aud !== 'authenticated' || !payload.sub || !payload.email) return null;
  if (config.supabaseUrl && payload.iss && !String(payload.iss).startsWith(config.supabaseUrl)) return null;
  return { sub: payload.sub, email: String(payload.email).toLowerCase(), emailVerified: !!payload.email_confirmed_at || payload.user_metadata?.email_verified === true || !!payload.email_verified };
}
