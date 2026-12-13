import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams, useNavigate } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Copy, FileText, History as HistoryIcon, Download, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { date, dateTime, money, untilText } from '@/lib/format';
import { useMe, useMeta, useRefreshMe } from '@/lib/session';
import { Badge, Button, Empty, ErrorNote, Field, Input, Select, Skeleton, Textarea, Panel } from '@/components/ui';
import { LeadDetail } from '@/components/leads';
import { LimitReached, PageHeader, ProGate, UpgradeLink } from '@/components/shell';
import { describeSearch } from './Dashboard';

export function LeadPage() {
  const { id } = useParams();
  return <div className="max-w-3xl"><PageHeader title="Lead" description={<Link to="/app/search" className="underline">Back to search</Link>} /><Panel className="p-6"><LeadDetail id={Number(id)} /></Panel></div>;
}

const KINDS = [['cold_call', 'Cold-call script'], ['cold_email', 'Cold email'], ['follow_up', 'Follow-up'], ['voicemail', 'Voicemail'], ['direct_message', 'Direct message'], ['objections', 'Objection responses'], ['proposal', 'Service proposal']];

export function PitchesPage() {
  const me = useMe(); const [sp] = useSearchParams();
  const ent = me.data!.entitlement;
  const profile = me.data?.user?.profile || {};
  const defaults = profile.pitch_defaults || {};
  const unlocks = useQuery({ queryKey: ['unlocks'], queryFn: () => api('/unlocks') });
  const history = useQuery({ queryKey: ['pitches'], queryFn: () => api('/pitches'), enabled: ent.isPro });
  const qc = useQueryClient();
  const [f, setF] = useState({ businessId: sp.get('business') || '', kind: 'cold_email', tone: 'friendly', senderName: profile.full_name || '', senderBusiness: profile.company_name || '', service: defaults.service || '', pricing: defaults.pricing || '', offer: defaults.offer || '', sellingPoints: defaults.sellingPoints || '' });
  const [out, setOut] = useState('');
  const gen = useMutation({ mutationFn: () => api(`/businesses/${f.businessId}/pitch`, { body: { ...f, businessId: undefined } }), onSuccess: (r: any) => { setOut(r.text); qc.invalidateQueries({ queryKey: ['pitches'] }); }, onError: (e: any) => toast.error(e.message) });
  const saveDefaults = () => api('/auth/profile', { method: 'PATCH', body: { fullName: f.senderName || undefined, companyName: f.senderBusiness || undefined, pitchDefaults: { service: f.service, pricing: f.pricing, offer: f.offer, sellingPoints: f.sellingPoints } } }).then(() => toast.success('Saved as your defaults'));
  if (!ent.isPro) return <div><PageHeader title="Sales pitch generator" /><ProGate feature="Sales pitch generation">Pitches are written from each prospect's verified gaps: cold-call scripts, emails, voicemails, follow-ups, objection responses and proposals. Included with Pro for $19.99/month.</ProGate></div>;
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  return <div>
    <PageHeader title="Sales pitch generator" description="Drafts use only facts we verified about the business. Review and edit before you send. Nothing is sent automatically." />
    <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
      <form className="space-y-3 rounded-lg border border-line bg-surface p-4" onSubmit={(e) => { e.preventDefault(); gen.mutate(); }}>
        <Field label="Prospect" id="pg-b"><Select id="pg-b" value={f.businessId} onChange={set('businessId')} required><option value="">Choose a lead you've opened</option>{unlocks.data?.unlocks.map((u: any) => <option key={u.id} value={u.id}>{u.name} · {u.city || u.state}</option>)}</Select></Field>
        <div className="grid grid-cols-2 gap-3"><Field label="Format" id="pg-k"><Select id="pg-k" value={f.kind} onChange={set('kind')}>{KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
          <Field label="Tone" id="pg-t"><Select id="pg-t" value={f.tone} onChange={set('tone')}><option value="friendly">Friendly</option><option value="professional">Professional</option><option value="direct">Direct</option></Select></Field></div>
        <div className="grid grid-cols-2 gap-3"><Field label="Your name" id="pg-n"><Input id="pg-n" value={f.senderName} onChange={set('senderName')} maxLength={80} /></Field><Field label="Your business" id="pg-sb"><Input id="pg-sb" value={f.senderBusiness} onChange={set('senderBusiness')} maxLength={120} /></Field></div>
        <Field label="Your service" id="pg-s"><Input id="pg-s" value={f.service} onChange={set('service')} placeholder="e.g. mobile-friendly websites" maxLength={120} /></Field>
        <Field label="Pricing" id="pg-p"><Input id="pg-p" value={f.pricing} onChange={set('pricing')} placeholder="e.g. from $900, or $49/month" maxLength={120} /></Field>
        <Field label="Offer" id="pg-o"><Input id="pg-o" value={f.offer} onChange={set('offer')} placeholder="e.g. free homepage mockup" maxLength={240} /></Field>
        <Field label="Selling points" hint="One per line" id="pg-sp"><Textarea id="pg-sp" value={f.sellingPoints} onChange={set('sellingPoints')} maxLength={600} className="min-h-20" /></Field>
        <div className="flex flex-wrap gap-2"><Button type="submit" loading={gen.isPending} disabled={!f.businessId}><FileText className="size-4" />Generate</Button><Button type="button" variant="ghost" onClick={saveDefaults}>Save as defaults</Button></div>
      </form>
      <div className="space-y-4">
        <div className="rounded-lg border border-line bg-surface p-4">
          <div className="mb-2 flex items-center justify-between"><h2 className="font-semibold">Draft</h2>{out && <Button size="sm" variant="secondary" onClick={() => navigator.clipboard.writeText(out).then(() => toast.success('Copied'))}><Copy className="size-4" />Copy</Button>}</div>
          {out ? <Textarea aria-label="Generated pitch" value={out} onChange={(e) => setOut(e.target.value)} className="min-h-96 font-[inherit] leading-relaxed" /> : <p className="text-sm text-muted">Choose a prospect and format, then generate. Edit freely; this box is yours.</p>}
        </div>
        {history.data?.pitches.length > 0 && <div className="rounded-lg border border-line bg-surface p-4"><h2 className="mb-2 font-semibold">Recent pitches</h2><ul className="divide-y divide-line text-sm">{history.data.pitches.slice(0, 10).map((p: any) =>
          <li key={p.id} className="flex items-center justify-between gap-2 py-2"><span>{p.business_name} · {KINDS.find((k) => k[0] === p.kind)?.[1]}</span><span className="flex items-center gap-2 text-xs text-muted">{dateTime(p.created_at)}<Button size="sm" variant="ghost" onClick={() => setOut(p.output)}>Open</Button></span></li>)}</ul></div>}
      </div>
    </div>
  </div>;
}

export function HistoryPage() {
  const me = useMe(); const meta = useMeta(); const qc = useQueryClient();
  const q = useQuery({ queryKey: ['history'], queryFn: () => api('/search-history'), enabled: !!me.data?.entitlement.isPro });
  if (!me.data?.entitlement.isPro) return <div><PageHeader title="Search history" /><ProGate feature="Search history" /></div>;
  const catName = (s: string) => meta.data?.categories.find((c) => c.slug === s)?.name || s;
  const toQs = (p: any) => new URLSearchParams(Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined && !(Array.isArray(v) && !v.length)).map(([k, v]) => [k, Array.isArray(v) ? v.join(',') : String(v)]))).toString();
  return <div>
    <PageHeader title="Search history" description="Re-run any past search with one click." actions={<Button variant="ghost" onClick={() => confirm('Clear all search history?') && api('/search-history', { method: 'DELETE' }).then(() => qc.invalidateQueries({ queryKey: ['history'] }))}><Trash2 className="size-4" />Clear history</Button>} />
    {q.isLoading ? <Skeleton className="h-40" /> : !q.data?.history.length ? <Empty icon={<HistoryIcon className="size-6" />} title="No searches yet" /> :
      <ul className="divide-y divide-line rounded-lg border border-line bg-surface">{q.data.history.map((h: any) => <li key={h.id}><Link to={`/app/search?${toQs(h.params)}`} className="flex flex-wrap items-center justify-between gap-2 p-3 hover:bg-ink/[.025]">
        <span className="text-sm">{describeSearch({ ...h.params, category: h.params.category?.length ? catName(h.params.category[0]) : '' })}{h.params.opportunity?.length ? ` · ${h.params.opportunity.join(', ')}` : ''}</span><span className="text-xs text-muted">{h.result_count} results · {dateTime(h.created_at)}</span></Link></li>)}</ul>}
  </div>;
}

export function ExportsPage() {
  const me = useMe();
  const q = useQuery({ queryKey: ['exports'], queryFn: () => api('/exports') });
  return <div>
    <PageHeader title="Export center" description="Exports are CSV files that open in Excel, Google Sheets or any CRM. Spreadsheet formulas in source data are neutralized for safety." />
    {!me.data?.entitlement.isPro ? <ProGate feature="CSV export" /> : <Panel className="p-4 text-sm"><p>Export from <Link to="/app/saved" className="text-sign underline">Saved prospects</Link> (all, by status or by list) or select rows in <Link to="/app/search" className="text-sign underline">search results</Link>.</p></Panel>}
    <h2 className="mb-3 mt-8 font-semibold">Past exports</h2>
    {q.isLoading ? <Skeleton className="h-20" /> : !q.data?.exports.length ? <Empty icon={<Download className="size-6" />} title="No exports yet" /> :
      <ul className="divide-y divide-line rounded-lg border border-line bg-surface">{q.data.exports.map((e: any) => <li key={e.id} className="flex justify-between p-3 text-sm"><span className="capitalize">{e.scope} · {e.row_count} rows</span><span className="text-muted">{dateTime(e.created_at)}</span></li>)}</ul>}
  </div>;
}

export function BillingPage() {
  const q = useQuery({ queryKey: ['billing'], queryFn: () => api('/billing/status') });
  const refreshMe = useRefreshMe(); const qc = useQueryClient(); const [sp] = useSearchParams();
  const manage = useMutation({ mutationFn: (action: string) => api('/billing/simulated/manage', { body: { action } }), onSuccess: () => { toast.success('Subscription updated'); qc.invalidateQueries({ queryKey: ['billing'] }); refreshMe(); }, onError: (e: any) => toast.error(e.message) });
  const portal = useMutation({ mutationFn: () => api('/billing/portal', { body: {} }), onSuccess: (r: any) => r.url ? (window.location.href = r.url) : toast.info(r.message) });
  if (q.isLoading) return <Skeleton className="h-40" />;
  if (q.error) return <ErrorNote error={q.error} />;
  const ent = q.data.entitlement; const sub = ent.subscription;
  return <div className="max-w-3xl">
    <PageHeader title="Subscription" />
    {sp.get('already') && <p className="mb-4 rounded-md bg-sign-soft px-4 py-3 text-sm text-sign">You're already on this plan.</p>}
    {sp.get('changed') && <p className="mb-4 rounded-md bg-sign-soft px-4 py-3 text-sm text-sign">Plan changed to {sp.get('changed') === 'business' ? 'Business' : 'Pro'}.</p>}
    {q.data.mode === 'simulated' && <p className="mb-4 rounded-md border border-amber/40 bg-amber-soft px-4 py-3 text-sm">Test mode: payments are simulated and no card is charged. Add Stripe test keys to use real Stripe Checkout.</p>}
    <Panel className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div><p className="text-sm text-muted">Current plan</p><p className="text-xl font-semibold">{ent.tier === 'business' ? 'LeadFinder Business' : ent.isPro ? 'LeadFinder Pro' : 'Free'}</p>
          <p className="mt-1 text-sm text-muted">{ent.isPro ? `${ent.tier === 'business' ? '$29.99/month' : ent.priceLabel}${sub?.currentPeriodEnd ? ` · ${sub.cancelAtPeriodEnd ? 'ends' : 'renews'} ${date(sub.currentPeriodEnd)}` : ''}` : `${ent.dailyLimit} free leads per day · ${ent.remainingToday} left today`}</p>
          {sub?.status === 'past_due' && <Badge tone="amber" className="mt-2">Payment failed</Badge>}</div>
        {ent.isPro ? (q.data.mode === 'stripe' ? <Button variant="secondary" onClick={() => portal.mutate()} loading={portal.isPending}>Manage billing</Button> : null) : <UpgradeLink source="billing_page">Upgrade to Pro · {ent.priceLabel}</UpgradeLink>}
      </div>
      {q.data.mode === 'simulated' && sub && <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
        {sub.cancelAtPeriodEnd ? <Button size="sm" variant="secondary" onClick={() => manage.mutate('resume')}>Resume subscription</Button> : ent.isPro && <Button size="sm" variant="secondary" onClick={() => manage.mutate('cancel')}>Cancel at period end</Button>}
        {ent.isPro && <Button asChild size="sm" variant="secondary"><Link to="/pricing">Change plan</Link></Button>}
        <Button size="sm" variant="ghost" onClick={() => manage.mutate('fail_renewal')}>Simulate failed renewal</Button>
        <Button size="sm" variant="ghost" onClick={() => manage.mutate('expire')}>Simulate subscription ending</Button>
      </div>}
    </Panel>
    <h2 className="mb-3 mt-8 font-semibold">Payment history</h2>
    {!q.data.payments.length ? <Empty title="No payments yet" /> : <ul className="divide-y divide-line rounded-lg border border-line bg-surface">{q.data.payments.map((p: any) => <li key={p.id} className="flex justify-between p-3 text-sm"><span>{money(p.amount_cents)} · <span className={p.status === 'paid' ? 'text-sign' : 'text-danger'}>{p.status}</span>{p.provider === 'simulated' && <span className="text-muted"> (test)</span>}</span><span className="text-muted">{date(p.paid_at || p.created_at)}{p.hosted_invoice_url && <> · <a className="underline" href={p.hosted_invoice_url} target="_blank" rel="noreferrer">Invoice</a></>}</span></li>)}</ul>}
  </div>;
}

export function UsagePage() {
  const me = useMe();
  const q = useQuery({ queryKey: ['unlocks'], queryFn: () => api('/unlocks') });
  const ent = me.data!.entitlement;
  const [, tick] = useState(0); useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 30000); return () => clearInterval(t); }, []);
  const today = (q.data?.unlocks || []).filter((u: any) => u.period_date === ent.periodDate);
  return <div className="max-w-3xl">
    <PageHeader title="Plan & usage" />
    {ent.isPro ? <Panel className="p-5"><p className="font-semibold">LeadFinder Pro: no daily allowance</p><p className="mt-1 text-sm text-muted">Search and open as many leads as you need. Fair-use safeguards only slow down automated bursts. See the <Link to="/acceptable-use" className="underline">acceptable use policy</Link>.</p></Panel> : <>
      <Panel className="p-5" data-testid="usage-panel">
        <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm text-muted">Free leads today</p><p className="text-3xl font-semibold tabular-nums">{ent.usedToday} <span className="text-lg font-normal text-muted">of {ent.dailyLimit} used</span></p></div>
          <p className="text-sm text-muted">Resets at midnight {ent.timezone} · in {untilText(ent.resetsAt)}</p></div>
        <div className="mt-4 flex gap-1.5" aria-hidden>{Array.from({ length: ent.dailyLimit || 3 }, (_, i) => <div key={i} className={`h-2 flex-1 rounded-full ${i < ent.usedToday ? 'bg-amber' : 'bg-sign'}`} />)}</div>
      </Panel>
      <div className="mt-4">{ent.remainingToday === 0 ? <LimitReached ent={ent} /> : <Panel className="flex flex-wrap items-center justify-between gap-4 p-5"><p className="text-sm">Need more than {ent.dailyLimit} a day? Pro is unlimited for {ent.priceLabel}.</p><UpgradeLink source="usage_page">Upgrade to Pro</UpgradeLink></Panel>}</div>
      <section className="mt-6 text-sm text-muted"><h2 className="mb-2 font-semibold text-ink">How free leads are counted</h2>
        <ul className="list-disc space-y-1 pl-5"><li>Searching and browsing results is free and unlimited.</li><li>A lead counts when you unlock its details: contact info, address and opportunity details.</li><li>Each business counts once. Re-opening a lead you've unlocked before, today or any later day, is free.</li><li>If you hit the limit, blocked attempts don't count against you.</li></ul></section></>}
    <h2 className="mb-3 mt-8 font-semibold">Leads unlocked today</h2>
    {q.isLoading ? <Skeleton className="h-20" /> : !today.length ? <Empty title="None yet today" action={<Button asChild variant="secondary"><Link to="/app/search">Find prospects</Link></Button>} /> :
      <ul className="divide-y divide-line rounded-lg border border-line bg-surface">{today.map((u: any) => <li key={u.id}><Link to={`/app/leads/${u.id}`} className="flex justify-between p-3 text-sm hover:bg-ink/[.025]"><span className="font-medium">{u.name}</span><span className="text-muted">{u.city || u.state} · {dateTime(u.unlocked_at)}</span></Link></li>)}</ul>}
  </div>;
}

export function SettingsPage() {
  const me = useMe(); const meta = useMeta(); const refreshMe = useRefreshMe(); const nav = useNavigate();
  const u = me.data!.user!;
  const [p, setP] = useState({ fullName: u.profile?.full_name || '', companyName: u.profile?.company_name || '', serviceType: u.profile?.service_type || '', timezone: u.timezone });
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [del, setDel] = useState('');
  const zones = (Intl as any).supportedValuesOf ? (Intl as any).supportedValuesOf('timeZone').filter((z: string) => z.startsWith('America/') || z === 'UTC') : ['America/New_York', 'America/Detroit', 'America/Chicago', 'UTC'];
  return <div className="max-w-2xl space-y-8">
    <PageHeader title="Account settings" />
    <form className="space-y-4 rounded-lg border border-line bg-surface p-5" onSubmit={(e) => { e.preventDefault(); api('/auth/profile', { method: 'PATCH', body: p }).then(() => { toast.success('Profile saved'); refreshMe(); }).catch((er) => toast.error(er.message)); }}>
      <h2 className="font-semibold">Profile</h2>
      <p className="text-sm text-muted">Signed in as {u.email}</p>
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Your name" id="st-n"><Input id="st-n" value={p.fullName} onChange={(e) => setP({ ...p, fullName: e.target.value })} maxLength={120} /></Field><Field label="Business name" id="st-c"><Input id="st-c" value={p.companyName} onChange={(e) => setP({ ...p, companyName: e.target.value })} maxLength={120} /></Field></div>
      <Field label="What you sell" id="st-s" hint="Tailors suggested searches on your dashboard."><Select id="st-s" value={p.serviceType} onChange={(e) => setP({ ...p, serviceType: e.target.value })}><option value="">Not set</option>{meta.data?.services.map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}</Select></Field>
      <Field label="Timezone" id="st-tz" hint="Your free leads reset at midnight in this timezone."><Select id="st-tz" value={p.timezone} onChange={(e) => setP({ ...p, timezone: e.target.value })}>{zones.map((z: string) => <option key={z}>{z}</option>)}</Select></Field>
      <Button type="submit">Save profile</Button>
    </form>
    {me.data?.authProvider === 'local' && <form className="space-y-4 rounded-lg border border-line bg-surface p-5" onSubmit={(e) => { e.preventDefault(); api('/auth/change-password', { body: pw }).then(() => { toast.success('Password changed. Other devices were signed out.'); setPw({ currentPassword: '', newPassword: '' }); }).catch((er) => toast.error(er.message)); }}>
      <h2 className="font-semibold">Password</h2>
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Current password" id="st-cp"><Input id="st-cp" type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} required /></Field><Field label="New password" id="st-np" hint="At least 10 characters"><Input id="st-np" type="password" autoComplete="new-password" minLength={10} value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} required /></Field></div>
      <Button type="submit" variant="secondary">Change password</Button>
    </form>}
    <form className="space-y-3 rounded-lg border border-danger/30 bg-surface p-5" onSubmit={(e) => { e.preventDefault(); api('/auth/delete-account', { body: { confirm: del } }).then(() => { toast.success('Account deleted'); nav('/'); location.reload(); }).catch((er) => toast.error(er.message)); }}>
      <h2 className="font-semibold text-danger">Delete account</h2>
      <p className="text-sm text-muted">Permanently deletes your saved prospects, notes, lists, pitches and search history. Cancel Pro first. Payment records required by law are kept in anonymized form.</p>
      <Field label='Type DELETE to confirm' id="st-del"><Input id="st-del" value={del} onChange={(e) => setDel(e.target.value)} /></Field>
      <Button type="submit" variant="danger" disabled={del !== 'DELETE'}>Delete my account</Button>
    </form>
  </div>;
}

export function HelpPage() {
  const items: [string, React.ReactNode][] = [
    ['How do free leads work?', <>You get 3 free leads per calendar day. Searching and browsing are free; a lead counts when you unlock its details. Each business counts once per account, so re-opening a lead is free. Your allowance resets at midnight in your timezone (set in <Link to="/app/settings" className="underline">Settings</Link>).</>],
    ['What does "No website listed" mean?', 'OpenStreetMap has no website for that business. That is a hint, not proof: they may still have one. "No website found" is only shown after a check across our configured sources finds nothing.'],
    ['What is the opportunity score?', 'A 0–100 measure of how much public evidence points to a gap you could help with, like a missing website, no HTTPS or no online booking, plus whether there is a way to contact them. It is not a prediction that they will buy.'],
    ['Where does the data come from?', <>Mainly OpenStreetMap, a community-maintained map, updated monthly. See <Link to="/data-sources" className="underline">Data sources</Link>. Coverage spans the US; the Data sources page shows live counts by state.</>],
    ['Something is wrong with a listing', <>Use <Link to="/contact" className="underline">Contact</Link> and choose "Data correction", or the "Request a correction" link on any lead.</>],
    ['Can LeadFinder email or call prospects for me?', 'No. LeadFinder finds prospects and drafts outreach; you review and send everything yourself. Follow anti-spam and telemarketing laws (CAN-SPAM, TCPA, Do Not Call).'],
    ['Are there limits on Pro?', <>No monthly limits or credits. Short per-minute safeguards stop automated scraping and protect the service; normal use never hits them. See the <Link to="/acceptable-use" className="underline">acceptable use policy</Link>.</>],
    ['How do I cancel?', <>Go to <Link to="/app/billing" className="underline">Subscription</Link>. You keep Pro until the end of the period you paid for.</>],
  ];
  return <div className="max-w-3xl"><PageHeader title="Help center" description="Quick answers. Still stuck? Contact support." />
    <div className="divide-y divide-line rounded-lg border border-line bg-surface">{items.map(([q, a]) => <details key={q} className="group p-4"><summary className="cursor-pointer font-medium">{q}</summary><div className="mt-2 text-sm text-muted">{a}</div></details>)}</div>
    <Button asChild variant="secondary" className="mt-6"><Link to="/contact">Contact support</Link></Button></div>;
}
