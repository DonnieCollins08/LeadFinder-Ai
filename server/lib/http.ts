import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { z, type ZodTypeAny } from 'zod';

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public extra: Record<string, unknown> = {}) { super(message); }
}
export const bad = (msg: string, code = 'bad_request') => new ApiError(400, code, msg);
export const unauthorized = () => new ApiError(401, 'unauthorized', 'Please log in to continue.');
export const forbidden = (msg = 'You do not have access to this.', code = 'forbidden', extra = {}) => new ApiError(403, code, msg, extra);
export const notFound = (what = 'Not found') => new ApiError(404, 'not_found', what);

export async function body<T extends ZodTypeAny>(c: Context, schema: T): Promise<z.infer<T>> {
  let raw: unknown;
  try { raw = await c.req.json(); } catch { throw bad('Request body must be JSON.'); }
  const r = schema.safeParse(raw);
  if (!r.success) throw new ApiError(400, 'validation_error', r.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; '));
  return r.data;
}
export function parseQuery<T extends ZodTypeAny>(c: Context, schema: T): z.infer<T> {
  const url = new URL(c.req.url);
  const obj: Record<string, string | string[]> = {};
  for (const k of new Set(url.searchParams.keys())) {
    const all = url.searchParams.getAll(k);
    obj[k] = all.length > 1 ? all : all[0];
  }
  const r = schema.safeParse(obj);
  if (!r.success) throw new ApiError(400, 'validation_error', r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
  return r.data;
}

/** Only same-site relative paths are allowed as post-login / post-checkout destinations. */
export function safeReturnTo(v: unknown, fallback = '/app'): string {
  if (typeof v !== 'string' || v.length > 2000) return fallback;
  if (!v.startsWith('/') || v.startsWith('//') || v.includes('\\') || /[\u0000-\u001f]/.test(v)) return fallback;
  try { const u = new URL(v, 'http://x.invalid'); if (u.host !== 'x.invalid') return fallback; return u.pathname + u.search + u.hash; } catch { return fallback; }
}
export { HTTPException, z };
