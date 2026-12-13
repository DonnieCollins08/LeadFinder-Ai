import { Hono } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { config } from '../config';
import { one, q } from '../db';
import type { AppEnv } from '../env';
import { body, bad, z, unauthorized } from '../lib/http';
import { limit, requireUser } from '../lib/guards';
import { verifyPassword, hashPassword } from '../lib/crypto';
import { SESSION_COOKIE, SESSION_DAYS, consumeEmailToken, createSession, createUser, deleteAccount, destroySession, login, passwordRules, resetPassword, sendPasswordReset, sendVerification, validTimezone } from '../services/auth';
import { sendEmail } from '../services/email';
import { getEntitlement } from '../services/entitlements';
import { verifySupabaseToken } from '../services/supabase-auth';

export const authRoutes = new Hono<AppEnv>();
const email = z.string().trim().toLowerCase().email().max(254);
const password = z.string().min(10, 'Password must be at least 10 characters').max(200);

function setSession(c: any, token: string) {
  setCookie(c, SESSION_COOKIE, token, { httpOnly: true, sameSite: 'Lax', secure: config.appUrl.startsWith('https'), path: '/', maxAge: SESSION_DAYS * 86400 });
}

authRoutes.get('/me', async (c) => {
  const u = c.get('user');
  if (!u) return c.json({ user: null, entitlement: await getEntitlement(null), authProvider: config.authProvider });
  const profile = await one(`select full_name, company_name, service_type, pitch_defaults from profiles where user_id=$1`, [u.id]);
  return c.json({ user: { id: u.id, email: u.email, role: u.role, timezone: u.timezone, emailVerified: u.email_verified, createdAt: u.created_at, profile }, entitlement: await getEntitlement(u, c.req.query('returnTo')), authProvider: config.authProvider });
});

authRoutes.post('/register', limit('auth'), async (c) => {
  if (config.authProvider !== 'local') throw bad('Registration is handled by Supabase in this deployment.');
  const b = await body(c, z.object({ email, password, timezone: z.string().max(64).optional(), acceptTerms: z.literal(true, { message: 'You must accept the Terms of Service' }) }));
  const id = await createUser(b.email, b.password, { timezone: validTimezone(b.timezone) ? b.timezone : 'UTC' });
  if (!id) {
    // Existing account: same response shape, no session, and the owner is notified. Prevents enumeration.
    await sendEmail(b.email, `${config.appName} sign-up attempt`, `Someone tried to create an account with this email. If it was you, log in or reset your password at ${config.appUrl}/login`);
    return c.json({ ok: true, needsVerification: true, loggedIn: false });
  }
  await sendVerification(id, b.email);
  await q(`insert into audit_logs (actor_user_id, action) values ($1,'user.register')`, [id]);
  if (config.requireEmailVerification) return c.json({ ok: true, needsVerification: true, loggedIn: false });
  setSession(c, await createSession(id, c.req.header('user-agent')));
  return c.json({ ok: true, needsVerification: false, loggedIn: true });
});

authRoutes.post('/login', limit('auth'), async (c) => {
  if (config.authProvider !== 'local') throw bad('Use Supabase sign-in for this deployment.');
  const b = await body(c, z.object({ email, password: z.string().max(200) }));
  const id = await login(b.email, b.password);
  if (!id) { await q(`insert into abuse_events (kind, ip_hash) values ('login_failed',$1)`, [c.get('ipHash')]); return c.json({ error: 'invalid_credentials', message: 'Incorrect email or password.' }, 401); }
  if (config.requireEmailVerification) {
    const v = await one<{ v: boolean }>(`select email_verified_at is not null as v from users where id=$1`, [id]);
    if (!v?.v) return c.json({ error: 'email_unverified', message: 'Please verify your email first. We just sent a new link.' }, 403);
  }
  setSession(c, await createSession(id, c.req.header('user-agent')));
  return c.json({ ok: true });
});

authRoutes.post('/supabase/session', limit('auth'), async (c) => {
  if (config.authProvider !== 'supabase') throw bad('Supabase auth is not enabled.');
  const b = await body(c, z.object({ accessToken: z.string().max(4000), timezone: z.string().max(64).optional() }));
  const claims = await verifySupabaseToken(b.accessToken);
  if (!claims) throw unauthorized();
  if (config.requireEmailVerification && !claims.emailVerified) return c.json({ error: 'email_unverified', message: 'Please confirm your email first.' }, 403);
  let u = await one<{ id: string }>(`select id from users where supabase_uid=$1 and deleted_at is null`, [claims.sub]);
  if (!u) {
    const existing = await one<{ id: string }>(`update users set supabase_uid=$2 where email=$1 and supabase_uid is null and deleted_at is null returning id`, [claims.email, claims.sub]);
    u = existing || { id: (await createUser(claims.email, null, { supabaseUid: claims.sub, verified: claims.emailVerified, timezone: b.timezone }))! };
  }
  setSession(c, await createSession(u.id, c.req.header('user-agent')));
  return c.json({ ok: true });
});

authRoutes.post('/logout', async (c) => {
  await destroySession(getCookie(c, SESSION_COOKIE));
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
  return c.json({ ok: true });
});

authRoutes.post('/verify-email', limit('auth'), async (c) => {
  const b = await body(c, z.object({ token: z.string().max(200) }));
  const id = await consumeEmailToken(b.token, 'verify');
  if (!id) return c.json({ error: 'invalid_token', message: 'This verification link is invalid or has expired.' }, 400);
  await q(`update users set email_verified_at=coalesce(email_verified_at, now()) where id=$1`, [id]);
  return c.json({ ok: true });
});

authRoutes.post('/resend-verification', requireUser, limit('auth'), async (c) => {
  const u = c.get('user')!;
  if (!u.email_verified) await sendVerification(u.id, u.email);
  return c.json({ ok: true });
});

authRoutes.post('/forgot-password', limit('auth'), async (c) => {
  const b = await body(c, z.object({ email }));
  await sendPasswordReset(b.email);
  return c.json({ ok: true, message: 'If an account exists for that email, a reset link is on its way.' });
});

authRoutes.post('/reset-password', limit('auth'), async (c) => {
  const b = await body(c, z.object({ token: z.string().max(200), password }));
  if (!(await resetPassword(b.token, b.password))) return c.json({ error: 'invalid_token', message: 'This reset link is invalid or has expired.' }, 400);
  return c.json({ ok: true });
});

authRoutes.post('/change-password', requireUser, limit('auth'), async (c) => {
  const b = await body(c, z.object({ currentPassword: z.string().max(200), newPassword: password }));
  const u = c.get('user')!;
  const row = await one<{ h: string | null }>(`select password_hash h from users where id=$1`, [u.id]);
  if (!(await verifyPassword(b.currentPassword, row?.h))) return c.json({ error: 'invalid_credentials', message: 'Current password is incorrect.' }, 400);
  if (!passwordRules(b.newPassword)) throw bad('Password must be 10–200 characters.');
  await q(`update users set password_hash=$2, updated_at=now() where id=$1`, [u.id, await hashPassword(b.newPassword)]);
  await q(`delete from sessions where user_id=$1 and id <> $2`, [u.id, u.session_id]);
  return c.json({ ok: true });
});

authRoutes.patch('/profile', requireUser, async (c) => {
  const b = await body(c, z.object({
    fullName: z.string().trim().max(120).optional(), companyName: z.string().trim().max(120).optional(), serviceType: z.string().max(40).optional(),
    timezone: z.string().max(64).optional(), pitchDefaults: z.record(z.string(), z.string().max(600)).optional(),
  }));
  const u = c.get('user')!;
  if (b.timezone) { if (!validTimezone(b.timezone)) throw bad('Unknown timezone.'); await q(`update users set timezone=$2 where id=$1`, [u.id, b.timezone]); }
  await q(`update profiles set full_name=coalesce($2, full_name), company_name=coalesce($3, company_name), service_type=coalesce($4, service_type),
    pitch_defaults=coalesce($5, pitch_defaults), updated_at=now() where user_id=$1`, [u.id, b.fullName ?? null, b.companyName ?? null, b.serviceType ?? null, b.pitchDefaults ? JSON.stringify(b.pitchDefaults) : null]);
  return c.json({ ok: true });
});

authRoutes.post('/delete-account', requireUser, limit('auth'), async (c) => {
  const b = await body(c, z.object({ confirm: z.literal('DELETE') }));
  const u = c.get('user')!;
  const sub = await one(`select 1 from subscriptions where user_id=$1 and status in ('active','trialing','past_due') and not cancel_at_period_end`, [u.id]);
  if (sub) throw bad('Please cancel your Pro subscription before deleting your account.');
  void b;
  await deleteAccount(u.id);
  await q(`insert into audit_logs (actor_user_id, action) values ($1,'user.delete')`, [u.id]);
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
  return c.json({ ok: true });
});
