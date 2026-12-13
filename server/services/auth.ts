import crypto from 'node:crypto';
import { config } from '../config';
import { one, q } from '../db';
import { hashPassword, randomToken, sha256, verifyPassword } from '../lib/crypto';
import { sendEmail } from './email';

export type SessionUser = { id: string; email: string; role: 'user' | 'admin'; timezone: string; email_verified: boolean; created_at: string };
export const SESSION_COOKIE = 'lf_session';
export const SESSION_DAYS = 30;

export async function createUser(email: string, password: string | null, opts: { timezone?: string; supabaseUid?: string; verified?: boolean } = {}) {
  const role = config.adminEmails.includes(email.toLowerCase()) ? 'admin' : 'user';
  const hash = password ? await hashPassword(password) : null;
  const tz = validTimezone(opts.timezone) ? opts.timezone! : 'UTC';
  const u = await one<{ id: string }>(
    `insert into users (email, password_hash, role, timezone, supabase_uid, email_verified_at)
     values ($1,$2,$3,$4,$5, case when $6 then now() end) on conflict (email) do nothing returning id`,
    [email, hash, role, tz, opts.supabaseUid || null, !!opts.verified]);
  if (u) await q(`insert into profiles (user_id) values ($1) on conflict do nothing`, [u.id]);
  return u?.id || null;
}

export function validTimezone(tz?: string | null): boolean {
  if (!tz || tz.length > 64) return false;
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; }
}

export async function login(email: string, password: string) {
  const u = await one<{ id: string; password_hash: string | null; deleted_at: string | null }>(
    `select id, password_hash, deleted_at from users where email=$1`, [email]);
  const ok = await verifyPassword(password, u?.password_hash);
  if (!u || !ok || u.deleted_at) return null;
  return u.id;
}

export async function createSession(userId: string, userAgent?: string) {
  const token = randomToken();
  await q(`insert into sessions (user_id, token_hash, expires_at, user_agent) values ($1,$2, now() + interval '${SESSION_DAYS} days', $3)`,
    [userId, sha256(token), (userAgent || '').slice(0, 300)]);
  // Keep at most 5 live sessions per account; older ones are signed out.
  await q(`delete from sessions where user_id=$1 and id not in (select id from sessions where user_id=$1 order by last_seen_at desc limit 5)`, [userId]);
  return token;
}

export async function sessionUser(token: string | undefined): Promise<(SessionUser & { session_id: string }) | null> {
  if (!token || token.length > 200) return null;
  const r = await one<any>(
    `select s.id as session_id, s.last_seen_at, u.id, u.email, u.role, u.timezone, (u.email_verified_at is not null) as email_verified, u.created_at
     from sessions s join users u on u.id = s.user_id
     where s.token_hash=$1 and s.expires_at > now() and u.deleted_at is null`, [sha256(token)]);
  if (!r) return null;
  if (Date.now() - new Date(r.last_seen_at).getTime() > 5 * 60000) q(`update sessions set last_seen_at=now() where id=$1`, [r.session_id]).catch(() => {});
  return r;
}

export async function destroySession(token: string | undefined) {
  if (token) await q(`delete from sessions where token_hash=$1`, [sha256(token)]);
}

export async function issueEmailToken(userId: string, purpose: 'verify' | 'reset') {
  const token = randomToken();
  const ttl = purpose === 'verify' ? '48 hours' : '1 hour';
  await q(`update email_tokens set used_at=now() where user_id=$1 and purpose=$2 and used_at is null`, [userId, purpose]);
  await q(`insert into email_tokens (user_id, purpose, token_hash, expires_at) values ($1,$2,$3, now() + interval '${ttl}')`, [userId, purpose, sha256(token)]);
  return token;
}

export async function consumeEmailToken(token: string, purpose: 'verify' | 'reset') {
  const r = await one<{ user_id: string }>(
    `update email_tokens set used_at=now() where token_hash=$1 and purpose=$2 and used_at is null and expires_at > now() returning user_id`,
    [sha256(token), purpose]);
  return r?.user_id || null;
}

export async function sendVerification(userId: string, email: string) {
  const token = await issueEmailToken(userId, 'verify');
  const link = `${config.appUrl}/verify-email?token=${encodeURIComponent(token)}`;
  await sendEmail(email, `Verify your ${config.appName} email`, `Welcome to ${config.appName}!\n\nConfirm your email address:\n${link}\n\nThis link expires in 48 hours.`);
}

export async function sendPasswordReset(email: string) {
  const u = await one<{ id: string }>(`select id from users where email=$1 and deleted_at is null`, [email]);
  if (!u) return; // same response either way: no account enumeration
  const token = await issueEmailToken(u.id, 'reset');
  const link = `${config.appUrl}/reset-password?token=${encodeURIComponent(token)}`;
  await sendEmail(email, `Reset your ${config.appName} password`, `Someone asked to reset your password.\n\nSet a new password:\n${link}\n\nThis link expires in 1 hour. If this wasn't you, ignore this email.`);
}

export async function resetPassword(token: string, password: string) {
  const userId = await consumeEmailToken(token, 'reset');
  if (!userId) return false;
  await q(`update users set password_hash=$2, email_verified_at=coalesce(email_verified_at, now()), updated_at=now() where id=$1`, [userId, await hashPassword(password)]);
  await q(`delete from sessions where user_id=$1`, [userId]);
  return true;
}

/** Account deletion: removes personal data and CRM content; keeps anonymized billing records Stripe requires. */
export async function deleteAccount(userId: string) {
  const anon = `deleted-${crypto.randomUUID()}@deleted.invalid`;
  await q(`delete from saved_prospects where user_id=$1`, [userId]);
  await q(`delete from prospect_lists where user_id=$1`, [userId]);
  await q(`delete from search_history where user_id=$1`, [userId]);
  await q(`delete from generated_pitches where user_id=$1`, [userId]);
  await q(`delete from sessions where user_id=$1`, [userId]);
  await q(`update profiles set full_name=null, company_name=null, pitch_defaults='{}' where user_id=$1`, [userId]);
  await q(`update users set email=$2, password_hash=null, supabase_uid=null, deleted_at=now(), updated_at=now() where id=$1`, [userId, anon]);
}

export const passwordRules = (pw: string) => pw.length >= 10 && pw.length <= 200;
