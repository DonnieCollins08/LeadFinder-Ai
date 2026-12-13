import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearchParams, Navigate } from 'react-router';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { dateTime, money } from '@/lib/format';
import { useMe } from '@/lib/session';
import { Badge, Button, ErrorNote, Field, Input, Panel, Skeleton, Tabs, TabsContent, TabsList, TabsTrigger, Textarea, Checkbox } from '@/components/ui';
import { PageHeader } from '@/components/shell';

function useAdmin(path: string, enabled = true) { return useQuery({ queryKey: ['admin', path], queryFn: () => api(`/admin${path}`), enabled }); }
function Stat({ label, value }: { label: string; value: React.ReactNode }) { return <div className="bg-surface p-4"><dt className="text-xs text-muted">{label}</dt><dd className="mt-1 text-2xl font-semibold tabular-nums">{value}</dd></div>; }
function Table({ cols, rows }: { cols: string[]; rows: React.ReactNode[][] }) {
  return <div className="overflow-x-auto rounded-lg border border-line bg-surface"><table className="w-full text-sm"><thead className="border-b border-line text-left text-xs text-muted"><tr>{cols.map((c) => <th key={c} className="px-3 py-2 font-medium">{c}</th>)}</tr></thead>
    <tbody>{rows.length ? rows.map((r, i) => <tr key={i} className="border-b border-line/70 last:border-0">{r.map((c, j) => <td key={j} className="px-3 py-2 align-top">{c}</td>)}</tr>) : <tr><td className="px-3 py-6 text-muted" colSpan={cols.length}>Nothing yet.</td></tr>}</tbody></table></div>;
}
function Loading({ q, children }: { q: any; children: () => React.ReactNode }) { return q.isLoading ? <Skeleton className="h-40" /> : q.error ? <ErrorNote error={q.error} onRetry={() => q.refetch()} /> : <>{children()}</>; }

export default function AdminPage() {
  const me = useMe(); const [sp, setSp] = useSearchParams();
  if (me.data && me.data.user?.role !== 'admin') return <Navigate to="/app" replace />;
  const tab = sp.get('tab') || 'overview';
  return <div><PageHeader title="Admin" description="Operations, data quality and revenue." />
    <Tabs value={tab} onValueChange={(t) => setSp({ tab: t })}>
      <TabsList>{[['overview', 'Overview'], ['users', 'Users'], ['revenue', 'Subscriptions & revenue'], ['conversion', 'Free leads & conversion'], ['data', 'Data & imports'], ['records', 'Record corrections'], ['performance', 'Performance & infrastructure'], ['errors', 'Errors'], ['abuse', 'Abuse'], ['requests', 'Requests'], ['audit', 'Audit log']].map(([v, l]) => <TabsTrigger key={v} value={v}>{l}</TabsTrigger>)}</TabsList>
      <TabsContent value="overview"><Overview /></TabsContent><TabsContent value="users"><Users /></TabsContent><TabsContent value="revenue"><Revenue /></TabsContent>
      <TabsContent value="conversion"><Conversion /></TabsContent><TabsContent value="data"><Data /></TabsContent><TabsContent value="records"><Records /></TabsContent>
      <TabsContent value="performance"><Performance /></TabsContent><TabsContent value="errors"><Errors /></TabsContent><TabsContent value="abuse"><Abuse /></TabsContent>
      <TabsContent value="requests"><Requests /></TabsContent><TabsContent value="audit"><Audit /></TabsContent>
    </Tabs></div>;
}

function Overview() {
  const q = useAdmin('/overview');
  return <Loading q={q}>{() => { const s = q.data.stats; return <>
    {q.data.billingMode !== 'stripe' && <p className="mb-4 rounded-md bg-amber-soft px-4 py-2 text-sm">Billing mode: {q.data.billingMode}. Revenue figures include simulated test payments.</p>}
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-4">
      <Stat label="Users" value={s.users} /><Stat label="New (7 days)" value={s.users_7d} /><Stat label="Active Pro" value={s.pro_active} /><Stat label="MRR" value={money(q.data.mrrCents)} />
      <Stat label="Revenue (30 days)" value={money(Number(s.revenue_30d_cents))} /><Stat label="Past due" value={s.past_due} /><Stat label="Canceling" value={s.canceling} /><Stat label="Businesses indexed" value={s.businesses.toLocaleString()} />
      <Stat label="Searches (24h)" value={s.searches_24h} /><Stat label="Free unlocks (24h)" value={s.free_unlocks_24h} /><Stat label="Errors (24h)" value={s.errors_24h} /><Stat label="Abuse events (24h)" value={s.abuse_24h} />
    </dl>{s.open_requests > 0 && <p className="mt-4 text-sm">{s.open_requests} open correction/removal requests.</p>}</>; }}</Loading>;
}

function Users() {
  const [q, setQ] = useState(''); const users = useAdmin(`/users?q=${encodeURIComponent(q)}`); const qc = useQueryClient();
  const upd = useMutation({ mutationFn: (b: any) => api(`/admin/users/${b.id}`, { method: 'PATCH', body: b.body }), onSuccess: () => { toast.success('Updated'); qc.invalidateQueries({ queryKey: ['admin'] }); } });
  return <><Input aria-label="Search users" placeholder="Search by email" value={q} onChange={(e) => setQ(e.target.value)} className="mb-4 max-w-sm" />
    <Loading q={users}>{() => <Table cols={['Email', 'Role', 'Plan', 'Unlocks', 'Searches', 'Last seen', 'Joined', '']} rows={users.data.users.map((u: any) => [u.email, u.role, u.sub_status || 'free', u.unlocks, u.searches, dateTime(u.last_seen), dateTime(u.created_at),
      <div className="flex gap-1"><Button size="sm" variant="ghost" onClick={() => upd.mutate({ id: u.id, body: { role: u.role === 'admin' ? 'user' : 'admin' } })}>{u.role === 'admin' ? 'Remove admin' : 'Make admin'}</Button><Button size="sm" variant="ghost" onClick={() => upd.mutate({ id: u.id, body: { signOut: true } })}>Sign out</Button></div>])} />}</Loading></>;
}

function Revenue() {
  const q = useAdmin('/subscriptions');
  return <Loading q={q}>{() => <div className="space-y-6">
    <section><h2 className="mb-2 font-semibold">Subscriptions by status</h2><Table cols={['Status', 'Provider', 'Count']} rows={q.data.byStatus.map((r: any) => [r.status, r.provider, r.n])} /></section>
    <section><h2 className="mb-2 font-semibold">Revenue by month</h2><Table cols={['Month', 'Revenue', 'Payments']} rows={q.data.revenue.map((r: any) => [r.month, money(Number(r.cents)), r.payments])} /></section>
    <section><h2 className="mb-2 font-semibold">Failed payments</h2><Table cols={['Customer', 'Amount', 'When']} rows={q.data.failed.map((r: any) => [r.email, money(r.amount_cents), dateTime(r.created_at)])} /></section>
    <section><h2 className="mb-2 font-semibold">Recent subscription changes</h2><Table cols={['Customer', 'Status', 'Provider', 'Period end', 'Canceling']} rows={q.data.recent.map((r: any) => [r.email, r.status, r.provider, dateTime(r.current_period_end), r.cancel_at_period_end ? 'yes' : ''])} /></section>
  </div>}</Loading>;
}

function Conversion() {
  const q = useAdmin('/conversion');
  return <Loading q={q}>{() => { const f = q.data.funnel; const steps = [['Registered', f.registered], ['Unlocked a free lead', f.used_free_lead], ['Hit the daily limit', f.hit_limit], ['Clicked upgrade', f.clicked_upgrade], ['Started checkout', f.started_checkout], ['Subscribed', f.subscribed]];
    return <div className="space-y-6"><section><h2 className="mb-2 font-semibold">Free → Pro funnel</h2><ol className="space-y-2">{steps.map(([l, n]: any) => <li key={l} className="grid grid-cols-[180px_1fr_60px] items-center gap-3 text-sm"><span>{l}</span><span className="h-2 rounded-full bg-line"><span className="block h-2 rounded-full bg-sign" style={{ width: `${f.registered ? (100 * n) / f.registered : 0}%` }} /></span><span className="text-right tabular-nums">{n}</span></li>)}</ol></section>
      <section><h2 className="mb-2 font-semibold">Daily free-lead usage (30 days)</h2><Table cols={['Day', 'Users', 'Unlocks', 'Users at limit']} rows={q.data.daily.map((d: any) => [d.day, d.users, d.unlocks, d.at_limit])} /></section>
      <section><h2 className="mb-2 font-semibold">Upgrade clicks by source</h2><Table cols={['Source', 'Clicks']} rows={q.data.clicks.map((c: any) => [c.source, c.n])} /></section>
      <section><h2 className="mb-2 font-semibold">Denied entitlement checks</h2><Table cols={['Action', 'Reason', 'Count']} rows={q.data.denied.map((d: any) => [d.action, d.reason, d.n])} /></section></div>; }}</Loading>;
}

function Data() {
  const q = useAdmin('/data'); const qc = useQueryClient();
  const [u, setU] = useState({ csv: '', sourceName: '', license: '', licenseUrl: '', attribution: '', commercialUseConfirmed: false });
  const upload = useMutation({ mutationFn: () => api('/admin/imports/upload', { body: { ...u, licenseUrl: u.licenseUrl || undefined } }), onSuccess: (r: any) => { toast.success(`Import job ${r.jobId}: ${r.stats.inserted} new, ${r.stats.updated} updated`); if (r.warnings.length) toast.warning(r.warnings.slice(0, 3).join('\n')); qc.invalidateQueries({ queryKey: ['admin'] }); }, onError: (e: any) => toast.error(e.message) });
  const toggle = useMutation({ mutationFn: (s: any) => api(`/admin/data-sources/${s.id}`, { method: 'PATCH', body: { enabled: !s.enabled } }), onSuccess: () => qc.invalidateQueries({ queryKey: ['admin'] }) });
  const rescore = useMutation({ mutationFn: () => api('/admin/rescore', { body: {} }), onSuccess: (r: any) => toast.success(`Rescored ${r.rescored}`) });
  return <Loading q={q}>{() => <div className="space-y-8">
    <section><h2 className="mb-2 font-semibold">Data providers</h2><Table cols={['Source', 'License', 'Commercial use', 'Records', 'Enabled']} rows={q.data.sources.map((s: any) => [s.name, s.license, s.commercial_use ? 'yes' : 'no', s.records.toLocaleString(), <Button size="sm" variant="ghost" onClick={() => toggle.mutate(s)}>{s.enabled ? 'Enabled' : 'Disabled'}</Button>])} /></section>
    <section><h2 className="mb-2 font-semibold">Data quality by state</h2><Table cols={['State', 'Active', 'Phone %', 'Website %', 'Email %', 'Address %', 'Possibly outdated', 'Conflicts', 'Duplicates', 'Websites checked']} rows={q.data.quality.map((r: any) => [r.state, r.total.toLocaleString(), r.pct_phone, r.pct_website, r.pct_email, r.pct_address, r.outdated, r.conflicts, r.duplicates, r.websites_checked])} />
      <Button size="sm" variant="secondary" className="mt-2" onClick={() => rescore.mutate()} loading={rescore.isPending}>Recompute all scores</Button></section>
    <section><h2 className="mb-2 font-semibold">Import jobs</h2><Table cols={['#', 'Source', 'Region', 'Status', 'Read', 'New', 'Updated', 'Unchanged', 'Skipped', 'Dupes', 'Deactivated', 'Started']} rows={q.data.jobs.map((j: any) => [j.id, j.source_key, j.region, <Badge tone={j.status === 'succeeded' ? 'sign' : j.status === 'failed' ? 'danger' : 'neutral'}>{j.status}</Badge>, j.rows_read, j.inserted, j.updated, j.unchanged, j.skipped, j.duplicates, j.deactivated, dateTime(j.started_at)])} /></section>
    <section className="max-w-2xl"><h2 className="mb-2 font-semibold">Upload a licensed dataset (CSV)</h2>
      <form className="space-y-3 rounded-lg border border-line bg-surface p-4" onSubmit={(e) => { e.preventDefault(); upload.mutate(); }}>
        <p className="text-sm text-muted">Required columns: name, lat, lon, state. Optional: category, address, city, postcode, phone, email, website, source_url, source_id. Only upload data whose license permits commercial reuse.</p>
        <input type="file" accept=".csv,text/csv" aria-label="CSV file" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setU({ ...u, csv: await f.text() }); }} />
        <div className="grid gap-3 sm:grid-cols-2"><Field label="Source name" id="up-n"><Input id="up-n" required value={u.sourceName} onChange={(e) => setU({ ...u, sourceName: e.target.value })} /></Field><Field label="License" id="up-l"><Input id="up-l" required placeholder="e.g. CC-BY-4.0" value={u.license} onChange={(e) => setU({ ...u, license: e.target.value })} /></Field>
          <Field label="License URL" id="up-lu"><Input id="up-lu" type="url" value={u.licenseUrl} onChange={(e) => setU({ ...u, licenseUrl: e.target.value })} /></Field><Field label="Attribution text" id="up-a"><Input id="up-a" required value={u.attribution} onChange={(e) => setU({ ...u, attribution: e.target.value })} /></Field></div>
        <Checkbox id="up-c" checked={u.commercialUseConfirmed} onChange={(v) => setU({ ...u, commercialUseConfirmed: v })} label="I confirm this license permits commercial use and redistribution in this product" />
        <Button type="submit" loading={upload.isPending} disabled={!u.csv}>Import</Button></form></section>
  </div>}</Loading>;
}

function Records() {
  const [q, setQ] = useState(''); const list = useAdmin(`/businesses?q=${encodeURIComponent(q)}`, q.length > 1); const qc = useQueryClient();
  const [edit, setEdit] = useState<any>(null);
  const save = useMutation({ mutationFn: (b: any) => api(`/admin/businesses/${edit.id}`, { method: 'PATCH', body: b }), onSuccess: () => { toast.success('Saved. Edited fields are locked against future imports.'); setEdit(null); qc.invalidateQueries({ queryKey: ['admin'] }); }, onError: (e: any) => toast.error(e.message) });
  return <div className="space-y-4"><Input aria-label="Find business" placeholder="Business name or ID" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-sm" />
    {list.data && <Table cols={['ID', 'Name', 'Location', 'Phone', 'Website', 'Locked fields', '']} rows={list.data.businesses.map((b: any) => [b.id, <>{b.name}{b.removed_at && <Badge tone="danger" className="ml-1">removed</Badge>}</>, `${b.city || ''} ${b.state}`, b.phone || '—', b.website || '—', b.admin_locked_fields.join(', '), <Button size="sm" variant="ghost" onClick={() => setEdit({ ...b })}>Edit</Button>])} />}
    {edit && <form className="max-w-xl space-y-3 rounded-lg border border-line bg-surface p-4" onSubmit={(e) => { e.preventDefault(); const { id, removed_at, admin_locked_fields, source_ref, conflict_flags, is_active, category_slug, ...rest } = edit; save.mutate({ ...rest, reason: edit.reason }); }}>
      <h3 className="font-semibold">Correct #{edit.id}</h3>
      {['name', 'phone', 'email', 'website', 'city'].map((k) => <Field key={k} label={k} id={`ed-${k}`}><Input id={`ed-${k}`} value={edit[k] || ''} onChange={(e) => setEdit({ ...edit, [k]: e.target.value || null })} /></Field>)}
      <Field label="Reason (audit log)" id="ed-r"><Textarea id="ed-r" value={edit.reason || ''} onChange={(e) => setEdit({ ...edit, reason: e.target.value })} className="min-h-16" /></Field>
      <div className="flex gap-2"><Button type="submit" loading={save.isPending}>Save correction</Button><Button type="button" variant="danger" onClick={() => save.mutate({ remove: !edit.removed_at, reason: edit.reason || 'removal request' })}>{edit.removed_at ? 'Restore listing' : 'Remove listing'}</Button><Button type="button" variant="ghost" onClick={() => setEdit(null)}>Cancel</Button></div></form>}
  </div>;
}

function Performance() {
  const q = useAdmin('/performance');
  return <Loading q={q}>{() => <div className="space-y-6"><dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-4"><Stat label="Searches (24h)" value={q.data.search.n} /><Stat label="Avg search" value={`${q.data.search.avg_ms ?? 0} ms`} /><Stat label="p95 search" value={`${q.data.search.p95_ms ?? 0} ms`} /><Stat label="Database size" value={q.data.db.size} />
    <Stat label="Server memory" value={`${q.data.process.rssMb} MB`} /><Stat label="Uptime" value={`${Math.round(q.data.process.uptimeSec / 3600)} h`} /></dl>
    <p className="text-sm text-muted">Supabase free tier allows 500 MB of database storage. Watch database size here before upgrading.</p>
    <section><h2 className="mb-2 font-semibold">API routes (24h, sampled)</h2><Table cols={['Route', 'Requests', 'Avg ms', 'p95 ms', '5xx']} rows={q.data.routes.map((r: any) => [r.route, r.n, r.avg_ms, r.p95_ms, r.errors])} /></section>
    <section><h2 className="mb-2 font-semibold">Largest tables</h2><Table cols={['Table', 'Size', 'Rows']} rows={q.data.tables.map((t: any) => [t.table, t.size, Number(t.rows).toLocaleString()])} /></section></div>}</Loading>;
}
function Errors() { const q = useAdmin('/errors'); return <Loading q={q}>{() => <Table cols={['When', 'Route', 'Message']} rows={q.data.errors.map((e: any) => [dateTime(e.created_at), e.route, <span className="font-[ui-monospace] text-xs">{e.message}</span>])} />}</Loading>; }
function Abuse() { const q = useAdmin('/abuse'); return <Loading q={q}>{() => <div className="space-y-6"><Table cols={['Event (7 days)', 'Count']} rows={q.data.summary.map((s: any) => [s.kind, s.n])} /><Table cols={['When', 'Kind', 'Account', 'IP hash', 'Details']} rows={q.data.events.map((e: any) => [dateTime(e.created_at), e.kind, e.email || '—', e.ip_hash?.slice(0, 10), JSON.stringify(e.details)])} /></div>}</Loading>; }
function Requests() {
  const q = useAdmin('/requests'); const qc = useQueryClient();
  const set = (id: number, status: string) => api(`/admin/requests/${id}`, { method: 'PATCH', body: { status } }).then(() => qc.invalidateQueries({ queryKey: ['admin'] }));
  return <Loading q={q}>{() => <div className="space-y-6"><section><h2 className="mb-2 font-semibold">Correction & removal requests</h2><Table cols={['When', 'Kind', 'Business', 'From', 'Message', 'Status']} rows={q.data.corrections.map((r: any) => [dateTime(r.created_at), r.kind, r.business_name ? `${r.business_name} (#${r.business_id})` : '—', r.requester_email, r.message, r.status === 'open' ? <div className="flex gap-1"><Button size="sm" variant="ghost" onClick={() => set(r.id, 'resolved')}>Resolve</Button><Button size="sm" variant="ghost" onClick={() => set(r.id, 'rejected')}>Reject</Button></div> : r.status])} /></section>
    <section><h2 className="mb-2 font-semibold">Support messages</h2><Table cols={['When', 'From', 'Topic', 'Message']} rows={q.data.support.map((s: any) => [dateTime(s.created_at), s.email, s.topic, s.message])} /></section></div>}</Loading>;
}
function Audit() { const q = useAdmin('/audit'); return <Loading q={q}>{() => <Table cols={['When', 'Actor', 'Action', 'Target', 'Details']} rows={q.data.logs.map((l: any) => [dateTime(l.created_at), l.email || 'system', l.action, l.target, <span className="text-xs">{JSON.stringify(l.details).slice(0, 200)}</span>])} />}</Loading>; }
export { Panel };
