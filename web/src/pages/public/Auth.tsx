import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { useQueryClient, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useMe, useMeta, useRefreshMe } from '@/lib/session';
import { Button, Field, Input, Skeleton } from '@/components/ui';

function safe(v: string | null, fallback = '/app') { return v && v.startsWith('/') && !v.startsWith('//') && !v.includes('\\') ? v : fallback; }
const tz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return 'UTC'; } };

/** Supabase mode: sign in with Supabase's REST auth API, then exchange the token for our session cookie. */
async function supabaseAuth(meta: any, kind: 'login' | 'register', email: string, password: string) {
  const { url, anonKey } = meta.supabase;
  const ep = kind === 'login' ? `${url}/auth/v1/token?grant_type=password` : `${url}/auth/v1/signup`;
  const r = await fetch(ep, { method: 'POST', headers: { apikey: anonKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error_description || j.msg || 'Sign-in failed.');
  if (!j.access_token) return { needsVerification: true };
  await api('/auth/supabase/session', { body: { accessToken: j.access_token, timezone: tz() } });
  return { needsVerification: false };
}

function AuthCard({ title, children, footer }: { title: string; children: React.ReactNode; footer?: React.ReactNode }) {
  return <div className="mx-auto max-w-sm px-5 py-16"><h1 className="text-3xl font-bold tracking-tight">{title}</h1><div className="mt-8">{children}</div>{footer && <div className="mt-6 text-sm text-muted">{footer}</div>}</div>;
}

export function LoginPage() {
  const [sp] = useSearchParams(); const nav = useNavigate(); const qc = useQueryClient(); const meta = useMeta();
  const [f, setF] = useState({ email: '', password: '' }); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      if (meta.data?.authProvider === 'supabase') await supabaseAuth(meta.data, 'login', f.email, f.password);
      else await api('/auth/login', { body: f });
      await qc.invalidateQueries(); nav(safe(sp.get('returnTo')));
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  return <AuthCard title="Log in" footer={<>New here? <Link className="text-sign underline" to={`/register${sp.get('returnTo') ? `?returnTo=${encodeURIComponent(sp.get('returnTo')!)}` : ''}`}>Get 3 free leads a day</Link></>}>
    <form className="space-y-4" onSubmit={submit}>
      <Field label="Email" id="l-email"><Input id="l-email" type="email" autoComplete="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
      <Field label="Password" id="l-pw"><Input id="l-pw" type="password" autoComplete="current-password" required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
      {err && <p className="text-sm text-danger" role="alert">{err}</p>}
      <Button type="submit" className="w-full" loading={busy}>Log in</Button>
      <Link to="/forgot-password" className="block text-sm text-muted underline">Forgot your password?</Link>
    </form></AuthCard>;
}

export function RegisterPage() {
  const [sp] = useSearchParams(); const nav = useNavigate(); const qc = useQueryClient(); const meta = useMeta();
  const [f, setF] = useState({ email: '', password: '', accept: false }); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [sent, setSent] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      let r: any;
      if (meta.data?.authProvider === 'supabase') r = await supabaseAuth(meta.data, 'register', f.email, f.password);
      else r = await api('/auth/register', { body: { email: f.email, password: f.password, timezone: tz(), acceptTerms: f.accept } });
      if (r.loggedIn || r.needsVerification === false) { await qc.invalidateQueries(); nav(safe(sp.get('returnTo'), '/app/search')); } else setSent(true);
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  if (sent) return <AuthCard title="Check your email"><p className="text-muted">We sent a link to {f.email}. Open it to finish setting up your account, then log in.</p><Button asChild variant="secondary" className="mt-6"><Link to="/login">Go to log in</Link></Button></AuthCard>;
  return <AuthCard title="Get 3 free leads a day" footer={<>Already have an account? <Link className="text-sign underline" to="/login">Log in</Link></>}>
    <p className="-mt-4 mb-6 text-sm text-muted">Free plan, not a trial. No credit card.</p>
    <form className="space-y-4" onSubmit={submit}>
      <Field label="Email" id="r-email"><Input id="r-email" type="email" autoComplete="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
      <Field label="Password" id="r-pw" hint="At least 10 characters"><Input id="r-pw" type="password" autoComplete="new-password" minLength={10} required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" required checked={f.accept} onChange={(e) => setF({ ...f, accept: e.target.checked })} className="mt-1 accent-[var(--color-sign)]" /><span>I agree to the <Link to="/terms" className="underline" target="_blank">Terms</Link> and <Link to="/acceptable-use" className="underline" target="_blank">Acceptable Use Policy</Link>, and have read the <Link to="/privacy" className="underline" target="_blank">Privacy Policy</Link>.</span></label>
      {err && <p className="text-sm text-danger" role="alert">{err}</p>}
      <Button type="submit" className="w-full" loading={busy}>Create free account</Button>
    </form></AuthCard>;
}

export function ForgotPage() {
  const [email, setEmail] = useState(''); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  return <AuthCard title="Reset your password">{msg ? <p className="text-muted" role="status">{msg}</p> :
    <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); setBusy(true); const r = await api('/auth/forgot-password', { body: { email } }).catch((er) => ({ message: er.message })); setMsg(r.message); setBusy(false); }}>
      <Field label="Email" id="f-email"><Input id="f-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field><Button type="submit" className="w-full" loading={busy}>Send reset link</Button></form>}</AuthCard>;
}

export function ResetPage() {
  const [sp] = useSearchParams(); const nav = useNavigate();
  const [pw, setPw] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  return <AuthCard title="Choose a new password"><form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); setBusy(true); setErr('');
    try { await api('/auth/reset-password', { body: { token: sp.get('token') || '', password: pw } }); nav('/login?reset=1'); } catch (er: any) { setErr(er.message); } finally { setBusy(false); } }}>
    <Field label="New password" id="rp-pw" hint="At least 10 characters"><Input id="rp-pw" type="password" autoComplete="new-password" minLength={10} required value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
    {err && <p className="text-sm text-danger" role="alert">{err}</p>}<Button type="submit" className="w-full" loading={busy}>Save new password</Button></form></AuthCard>;
}

export function VerifyPage() {
  const [sp] = useSearchParams(); const [state, setState] = useState<'busy' | 'ok' | 'err'>('busy'); const refreshMe = useRefreshMe();
  useEffect(() => { api('/auth/verify-email', { body: { token: sp.get('token') || '' } }).then(() => { setState('ok'); refreshMe(); }, () => setState('err')); }, []);
  return <AuthCard title="Email verification">{state === 'busy' ? <Skeleton /> : state === 'ok' ? <><p className="text-muted">Your email is confirmed.</p><Button asChild className="mt-6"><Link to="/app">Open LeadFinder</Link></Button></> : <p className="text-danger">This link is invalid or has expired. Log in to request a new one.</p>}</AuthCard>;
}

/** Simulated checkout used in development and tests (no Stripe keys). Clearly labelled; charges nothing. */
export function TestCheckoutPage() {
  const { id } = useParams(); const nav = useNavigate(); const refreshMe = useRefreshMe(); const me = useMe(); const qc = useQueryClient();
  const s = useQuery({ queryKey: ['checkout', id], queryFn: () => api(`/billing/checkout/${id}`), enabled: !!me.data?.user });
  const [busy, setBusy] = useState(''); const [err, setErr] = useState('');
  useEffect(() => { if (me.data && !me.data.user) nav(`/login?returnTo=${encodeURIComponent(location.pathname)}`); }, [me.data]);
  const go = async (outcome: 'success' | 'card_declined') => {
    setBusy(outcome); setErr('');
    try { const r = await api(`/billing/simulated/${id}/complete`, { body: { outcome } }); await refreshMe(); qc.invalidateQueries(); nav(`/billing/success?returnTo=${encodeURIComponent(r.returnTo)}`); }
    catch (e: any) { setErr(e.message); } finally { setBusy(''); }
  };
  return <div className="mx-auto max-w-md px-5 py-14">
    <p className="rounded-md border-2 border-dashed border-amber bg-amber-soft px-4 py-2 text-sm font-medium">Test checkout: no real payment is taken</p>
    <h1 className="mt-6 text-2xl font-bold">Subscribe to LeadFinder {s.data?.planName || ''}</h1>
    <p className="mt-1 text-muted">{s.data?.price || ''} per month · cancel anytime</p>
    {s.error && <p className="mt-4 text-danger">{(s.error as any).message}</p>}
    <div className="mt-6 space-y-3 rounded-lg border border-line bg-surface p-5 text-sm">
      <div className="flex justify-between"><span>LeadFinder {s.data?.planName} (monthly)</span><span>{s.data?.price}</span></div><div className="flex justify-between border-t border-line pt-3 font-semibold"><span>Due today</span><span>{s.data?.price}</span></div>
      <p className="text-xs text-muted">This development checkout simulates Stripe. With Stripe keys configured, you'll see Stripe's secure checkout page instead.</p>
    </div>
    {err && <p className="mt-4 text-sm text-danger" role="alert">{err}</p>}
    <div className="mt-6 flex flex-col gap-2"><Button size="lg" onClick={() => go('success')} loading={busy === 'success'} disabled={!s.data} data-testid="sim-pay">Complete test payment</Button><Button variant="ghost" onClick={() => go('card_declined')} loading={busy === 'card_declined'} disabled={!s.data}>Simulate a declined card</Button><Button asChild variant="link"><Link to="/pricing?canceled=1">Cancel</Link></Button></div>
  </div>;
}

export function BillingSuccessPage() {
  const [sp] = useSearchParams(); const me = useMe(); const refreshMe = useRefreshMe();
  const returnTo = safe(sp.get('returnTo'), '/app');
  useEffect(() => { const t = setInterval(() => refreshMe(), 2000); return () => clearInterval(t); }, []);
  const pro = me.data?.entitlement.isPro;
  return <AuthCard title={pro ? `You're on ${me.data?.entitlement.tier === 'business' ? 'Business' : 'Pro'}` : 'Finishing up…'}>
    <p className="text-muted">{pro ? 'Unlimited prospect access is active. Your previous search is right where you left it.' : 'Waiting for the payment confirmation from our billing provider. This usually takes a few seconds.'}</p>
    <Button asChild className="mt-6" disabled={!pro}><Link to={returnTo} data-testid="return-to-search">Back to where you were</Link></Button>
  </AuthCard>;
}
