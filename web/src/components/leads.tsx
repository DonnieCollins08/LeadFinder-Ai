import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Copy, ExternalLink, Globe, Lock, Mail, MapPin, Phone, Bookmark, FileText, CheckCircle2, Unlock, Database, AlertTriangle, RefreshCw, Download } from 'lucide-react';
import { api, download, ApiError } from '@/lib/api';
import { cn, date, relative, WEBSITE_LABELS } from '@/lib/format';
import { useRefreshMe, type Entitlement } from '@/lib/session';
import { Badge, Button, ErrorNote, ScoreMeter, Skeleton } from './ui';
import { LimitReached, ProGate, UpgradeLink } from './shell';

export type Lead = any;

export function WebsiteBadge({ status }: { status: string }) {
  const tone = status === 'verified' ? 'sign' : status === 'unknown' ? 'outline' : status === 'conflicting' ? 'neutral' : 'amber';
  return <Badge tone={tone as any}>{WEBSITE_LABELS[status] || status}</Badge>;
}

function Unavailable({ children = 'Unavailable' }: { children?: string }) { return <span className="text-muted italic">{children}</span>; }

function copy(text: string, label: string) {
  navigator.clipboard?.writeText(text).then(() => toast.success(`${label} copied`), () => toast.error('Copy failed. Select the text instead.'));
}

export function ResultsTable({ results, onOpen, selected, onSelect }: { results: Lead[]; onOpen: (l: Lead) => void; selected?: Set<number>; onSelect?: (id: number, v: boolean) => void }) {
  return <>
    <div className="hidden overflow-x-auto rounded-xl border border-line bg-surface shadow-card md:block">
      <table className="w-full text-[13px]" data-testid="results-table">
        <thead className="border-b border-line bg-sunken/60 text-left text-[11.5px] text-muted">
          <tr>{onSelect && <th className="w-8 px-3 py-2.5"><span className="sr-only">Select</span></th>}<th className="px-3 py-2.5 font-medium">Business</th><th className="px-3 py-2.5 font-medium">Opportunity</th><th className="px-3 py-2.5 font-medium">Website</th><th className="px-3 py-2.5 font-medium">Contact</th><th className="px-3 py-2.5 font-medium text-right">Distance</th><th className="px-3 py-2.5 font-medium">Verified</th><th className="px-3 py-2.5 font-medium"><span className="sr-only">Access</span></th></tr>
        </thead>
        <tbody>
          {results.map((r) => <tr key={r.id} className="group cursor-pointer border-b border-line transition-colors last:border-0 hover:bg-sunken/70" onClick={() => onOpen(r)} data-testid="result-row">
            {onSelect && <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label={`Select ${r.name}`} disabled={r.locked} checked={selected?.has(r.id) || false} onChange={(e) => onSelect(r.id, e.target.checked)} className="accent-[var(--color-sign)]" /></td>}
            <td className="px-3 py-2.5"><div className="flex items-center gap-3"><Monogram name={r.name} /><div className="min-w-0"><button className="max-w-[34ch] truncate text-left font-medium text-ink decoration-line-strong underline-offset-2 group-hover:underline" onClick={(e) => { e.stopPropagation(); onOpen(r); }}>{r.name}</button>
              <div className="truncate text-xs text-muted">{r.categoryName || r.category}{r.city ? ` · ${r.city}, ${r.state}` : ` · ${r.state}`}</div></div></div></td>
            <td className="px-3 py-2.5"><ScoreMeter score={r.score} confidence={r.confidence} /><div className="mt-1.5 flex max-w-72 flex-wrap gap-1">{r.opportunities.slice(0, 1).map((o: any) => <Badge key={o.code} tone="outline">{o.label}</Badge>)}{r.opportunities.length > 1 && <span className="text-[11.5px] text-faint">+{r.opportunities.length - 1}</span>}</div></td>
            <td className="px-3 py-2.5"><WebsiteBadge status={r.websiteStatus} /></td>
            <td className="px-3 py-2.5 text-muted"><ContactIcons has={r.has} />{!r.locked && r.phoneDisplay && <div className="mt-1 whitespace-nowrap font-mono text-[12px] text-ink">{r.phoneDisplay}</div>}</td>
            <td className="px-3 py-2.5 text-right font-mono text-[12px] tabular-nums text-muted">{r.distanceMi != null ? `${r.distanceMi} mi` : '—'}</td>
            <td className="px-3 py-2.5 text-xs text-faint">{relative(r.lastVerified)}</td>
            <td className="px-3 py-2.5 text-right">{r.locked ? <Badge tone="amber"><Lock className="size-3" />Locked</Badge> : r.saved ? <Badge tone="sign">Saved</Badge> : <Badge tone="sign"><Unlock className="size-3" />Open</Badge>}</td>
          </tr>)}
        </tbody>
      </table>
    </div>
    <ul className="flex flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-card md:hidden" data-testid="results-cards">
      {results.map((r) => <li key={r.id} className="border-b border-line last:border-0"><button className="flex w-full flex-col p-4 text-left transition-colors active:bg-sunken" onClick={() => onOpen(r)}>
        <div className="flex w-full items-start justify-between gap-3"><div className="flex min-w-0 items-start gap-3"><Monogram name={r.name} /><div className="min-w-0"><div className="truncate text-[14px] font-medium">{r.name}</div><div className="truncate text-xs text-muted">{r.categoryName} · {r.city || r.state}{r.distanceMi != null && ` · ${r.distanceMi} mi`}</div></div></div>{r.locked ? <Badge tone="amber"><Lock className="size-3" />Locked</Badge> : <Badge tone="sign">Open</Badge>}</div>
        <div className="mt-3 flex w-full items-center justify-between pl-11"><ScoreMeter score={r.score} /><WebsiteBadge status={r.websiteStatus} /></div>
        <div className="mt-2 flex flex-wrap gap-1 pl-11">{r.opportunities.slice(0, 3).map((o: any) => <Badge key={o.code} tone="outline">{o.label}</Badge>)}</div>
      </button></li>)}
    </ul>
  </>;
}

const MONO_TONES = ['bg-[#E8EEFD] text-[#3451B2] dark:bg-[#1B2340] dark:text-[#9DB1F5]', 'bg-[#E7F4EE] text-[#0C7A55] dark:bg-[#10261D] dark:text-[#5FD3A4]', 'bg-[#FBEFE3] text-[#A4501A] dark:bg-[#2E1D10] dark:text-[#F2A66B]', 'bg-[#F1EAFB] text-[#6B3FB0] dark:bg-[#241A35] dark:text-[#C3A4F2]', 'bg-[#E6F3F6] text-[#18707F] dark:bg-[#102629] dark:text-[#6CCAD8]', 'bg-[#FBE9EE] text-[#A6334F] dark:bg-[#2E141B] dark:text-[#F08CA5]'];
export function Monogram({ name, size }: { name: string; size?: 'lg' }) {
  const clean = name.replace(/[^A-Za-z0-9 ]/g, '').trim();
  const letters = (clean.split(/\s+/).filter((w) => !/^(the|and|of)$/i.test(w)).slice(0, 2).map((w) => w[0]).join('') || '?').toUpperCase();
  let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return <span aria-hidden className={cn('flex shrink-0 items-center justify-center rounded-md font-semibold tracking-tight', size === 'lg' ? 'size-10 text-[13px]' : 'size-8 text-[11px]', MONO_TONES[h % MONO_TONES.length])}>{letters}</span>;
}

function ContactIcons({ has }: { has: any }) {
  const items: [boolean, any, string][] = [[has.phone, Phone, 'Phone'], [has.email, Mail, 'Email'], [has.website, Globe, 'Website']];
  return <span className="inline-flex gap-1.5" aria-label={`Available: ${items.filter((i) => i[0]).map((i) => i[2]).join(', ') || 'none listed'}`}>{items.map(([v, I, l]) => <I key={l} className={cn('size-3.5', v ? 'text-ink/80' : 'text-line-strong')} aria-hidden />)}</span>;
}

export function useLead(id: number | null) {
  const loc = useLocation();
  return useQuery({ queryKey: ['lead', id], enabled: !!id, queryFn: () => api(`/businesses/${id}?returnTo=${encodeURIComponent(loc.pathname + loc.search)}`) });
}

export function LeadDetail({ id, onChanged }: { id: number; onChanged?: () => void }) {
  const q = useLead(id);
  const qc = useQueryClient();
  const refreshMe = useRefreshMe();
  const loc = useLocation();
  const [limitHit, setLimitHit] = useState<Entitlement | null>(null);
  const after = () => { qc.invalidateQueries({ queryKey: ['lead', id] }); qc.invalidateQueries({ queryKey: ['search'] }); refreshMe(); onChanged?.(); };
  const unlock = useMutation({
    mutationFn: () => api(`/businesses/${id}/unlock`, { body: { returnTo: loc.pathname + loc.search } }),
    onSuccess: (r: any) => { toast.success(r.status === 'unlocked' ? `Lead unlocked · ${r.entitlement.remainingToday} free left today` : 'Lead opened'); after(); },
    onError: (e: any) => { if (e instanceof ApiError && e.code === 'daily_limit_reached') { setLimitHit(e.data.entitlement); refreshMe(); } else toast.error(e.message); },
  });
  const save = useMutation({ mutationFn: () => api('/prospects', { body: { businessId: id } }), onSuccess: (r: any) => { toast.success(r.duplicate ? 'Already in your saved prospects' : 'Saved to prospects'); after(); }, onError: (e: any) => toast.error(e.message) });
  const contacted = useMutation({
    mutationFn: async () => { const s: any = q.data?.saved || (await api('/prospects', { body: { businessId: id } })); return api(`/prospects/${s.id}/contacts`, { body: { channel: 'call', outcome: 'Marked as contacted' } }); },
    onSuccess: () => { toast.success('Marked as contacted'); after(); }, onError: (e: any) => toast.error(e.message),
  });
  const check = useMutation({ mutationFn: () => api(`/businesses/${id}/check-website`, { body: {} }), onSuccess: (r: any) => { toast.success(r.cached ? 'Checked within the last day' : 'Website analysis updated'); after(); }, onError: (e: any) => toast.error(e.message) });

  if (q.isLoading) return <div className="space-y-3"><Skeleton className="h-6 w-2/3" /><Skeleton className="w-1/2" /><Skeleton className="h-24" /></div>;
  if (q.error) return <ErrorNote error={q.error} onRetry={() => q.refetch()} />;
  const b = q.data.business; const ent: Entitlement = q.data.entitlement;
  const exhausted = limitHit || (b.locked && !ent.isPro && ent.remainingToday === 0 ? ent : null);

  return <div className="space-y-6" data-testid="lead-detail">
    <div>
      <div className="flex flex-wrap items-center gap-2"><WebsiteBadge status={b.websiteStatus} />{b.possiblyOutdated && <Badge tone="amber"><AlertTriangle className="size-3" />May be outdated</Badge>}{b.conflictFlags?.length > 0 && <Badge tone="neutral">Conflicting {b.conflictFlags.join(', ')}</Badge>}</div>
      <div className="mt-3 flex items-center gap-3"><Monogram name={b.name} size="lg" /><div className="min-w-0"><h2 className="text-[19px] font-semibold leading-tight tracking-[-0.02em]">{b.name}</h2>
      <p className="mt-0.5 text-[13px] text-muted">{b.categoryName}{b.city ? ` · ${b.city}, ${b.state}` : ` · ${b.state}`}{b.distanceMi != null ? ` · ${b.distanceMi} mi` : ''}</p></div></div>
    </div>

    <section aria-label="Opportunity" className="rounded-xl border border-line bg-sunken/40 p-4">
      <div className="flex items-center justify-between"><h3 className="text-[13px] font-semibold">Opportunity score</h3><ScoreMeter score={b.score} confidence={`${b.confidence} confidence`} /></div>
      <p className="mt-1 text-xs text-muted">How strong the public evidence is for a sellable gap. Not a prediction that they'll buy.</p>
      <ul className="mt-3 space-y-2 text-[13px]">
        {(b.opportunityDetails || b.opportunities).map((o: any) => <li key={o.code} className="flex gap-2"><span className={cn('mt-1.5 size-1.5 shrink-0 rounded-full', o.kind === 'support' ? 'bg-muted' : 'bg-sign')} aria-hidden /><span><span className="font-medium">{o.label}</span>{o.detail && <span className="text-muted"> · {o.detail}</span>}</span></li>)}
        {!(b.opportunityDetails || b.opportunities).length && <li className="text-muted">No specific gaps detected in the available data.</li>}
      </ul>
      {b.suggestion && <p className="mt-3 border-t border-line pt-3 text-sm"><span className="font-medium">Potential service:</span> {b.suggestion.service}{b.suggestion.approach && <span className="text-muted"> · {b.suggestion.approach}</span>}</p>}
      {!b.locked && !ent.isPro && <p className="mt-3 text-xs text-muted">Full evidence, website analysis and recommended approach are included with Pro.</p>}
    </section>

    {b.locked ? <section aria-label="Locked lead" className="space-y-4">
      <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">{['Phone', 'Email', 'Website', 'Address'].map((k) => <div key={k} className="rounded-lg border border-line bg-sunken/40 p-3"><div className="text-[11.5px] text-faint">{k}</div><div className="mt-1 flex items-center gap-1 text-[13px] text-muted"><Lock className="size-3" />{k === 'Address' ? 'Locked' : b.has[k.toLowerCase()] ? 'Available' : 'Not listed'}</div></div>)}</div>
      {exhausted ? <LimitReached ent={exhausted} /> : <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => unlock.mutate()} loading={unlock.isPending} data-testid="unlock-button"><Unlock className="size-4" />{ent.isPro ? 'Open lead' : `Unlock lead · uses 1 of ${ent.remainingToday} free today`}</Button>
        {!ent.isPro && <UpgradeLink source="lead_panel" variant="secondary">Unlimited with Pro</UpgradeLink>}
      </div>}
      {!ent.isPro && <p className="text-xs text-muted">A lead counts once when you unlock it. Re-opening a lead you've already unlocked is always free.</p>}
    </section> : <>
      <section aria-label="Contact details" className="grid gap-2.5 text-[13px] sm:grid-cols-2">
        <Detail label="Phone" icon={Phone}>{b.phone ? <div className="flex flex-wrap items-center gap-2"><a href={`tel:${b.phone}`} className="font-mono text-[14px] font-medium text-ink hover:underline">{b.phoneDisplay}</a><Button size="sm" variant="ghost" onClick={() => copy(b.phoneDisplay, 'Phone number')} aria-label="Copy phone number"><Copy className="size-3.5" /></Button></div> : <Unavailable />}</Detail>
        <Detail label="Email" icon={Mail}>{b.email ? <div className="flex flex-wrap items-center gap-2"><a href={`mailto:${b.email}`} className="break-all font-medium text-sign hover:underline">{b.email}</a><Button size="sm" variant="ghost" onClick={() => copy(b.email, 'Email')} aria-label="Copy email"><Copy className="size-3.5" /></Button></div> : <Unavailable />}</Detail>
        <Detail label="Website" icon={Globe}>{b.website ? <a href={b.website} target="_blank" rel="noopener noreferrer nofollow" className="break-all font-medium text-sign hover:underline">{b.website.replace(/^https?:\/\//, '').replace(/\/$/, '')}</a> : <Unavailable>None listed (unverified)</Unavailable>}</Detail>
        <Detail label="Address" icon={MapPin}>{b.address?.line ? <span>{b.address.line}, {b.address.city || ''} {b.address.state} {b.address.postcode || ''}</span> : <Unavailable>{`Street address unavailable${b.address?.city ? ` · ${b.address.city}` : ''}`}</Unavailable>}</Detail>
        {Object.keys(b.social || {}).length > 0 && <Detail label="Social" icon={Globe}><div className="flex flex-wrap gap-2">{Object.entries(b.social).map(([k, v]: any) => <a key={k} href={v} target="_blank" rel="noopener noreferrer nofollow" className="capitalize text-sign hover:underline">{k}</a>)}</div></Detail>}
      </section>
      <div className="flex flex-wrap gap-2">
        {b.phone && <Button asChild size="sm" variant="secondary"><a href={`tel:${b.phone}`}><Phone className="size-4" />Call</a></Button>}
        {b.website && <Button asChild size="sm" variant="secondary"><a href={b.website} target="_blank" rel="noopener noreferrer nofollow"><ExternalLink className="size-4" />Visit website</a></Button>}
        <Button asChild size="sm" variant="secondary"><a href={`https://www.openstreetmap.org/?mlat=${b.lat}&mlon=${b.lon}#map=18/${b.lat}/${b.lon}`} target="_blank" rel="noopener noreferrer"><MapPin className="size-4" />Open in maps</a></Button>
        <Button asChild size="sm" variant="secondary"><a href={b.sourceUrl} target="_blank" rel="noopener noreferrer"><Database className="size-4" />View source</a></Button>
        <Button size="sm" variant={q.data.saved ? 'secondary' : 'primary'} onClick={() => save.mutate()} loading={save.isPending} disabled={!!q.data.saved}><Bookmark className="size-4" />{q.data.saved ? 'Saved' : 'Save prospect'}</Button>
        <Button size="sm" variant="secondary" onClick={() => contacted.mutate()} loading={contacted.isPending}><CheckCircle2 className="size-4" />Mark as contacted</Button>
        {q.data.saved && <Button asChild size="sm" variant="secondary"><Link to={`/app/saved/${q.data.saved.id}`}>Add notes</Link></Button>}
        {ent.isPro ? <>
          <Button asChild size="sm" variant="secondary"><Link to={`/app/pitches?business=${b.id}`}><FileText className="size-4" />Generate pitch</Link></Button>
          <Button size="sm" variant="secondary" onClick={() => download('/exports', { scope: 'selection', businessIds: [b.id] }).catch((e) => toast.error(e.message))}><Download className="size-4" />Export</Button>
        </> : <><Button asChild size="sm" variant="secondary"><Link to={`/pricing?returnTo=${encodeURIComponent(loc.pathname + loc.search)}`}><Lock className="size-4" />Generate pitch (Pro)</Link></Button><Button asChild size="sm" variant="secondary"><Link to={`/pricing?returnTo=${encodeURIComponent(loc.pathname + loc.search)}`}><Lock className="size-4" />Export (Pro)</Link></Button></>}
      </div>
      {ent.isPro ? <WebsiteAnalysis b={b} onCheck={() => check.mutate()} checking={check.isPending} /> : <ProGate feature="Website analysis">See HTTPS, mobile, speed, booking, ordering, SEO and broken-link checks for every lead with Pro.</ProGate>}
    </>}

    <footer className="border-t border-line pt-4 text-xs text-muted">
      Source: {b.source?.name} ({b.source?.license}). Last verified {b.lastVerified ? date(b.lastVerified) : 'never'}.{' '}
      {b.sourceUrl && <><a href={b.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline">View original record</a>.{' '}</>}Something wrong? <Link to={`/contact?business=${b.id}`} className="underline">Request a correction</Link>.
    </footer>
  </div>;
}

function Detail({ label, icon: I, children }: { label: string; icon: any; children: React.ReactNode }) {
  return <div className="rounded-lg border border-line bg-surface p-3 shadow-xs"><div className="flex items-center gap-1.5 text-[11.5px] text-faint"><I className="size-3.5" />{label}</div><div className="mt-1">{children}</div></div>;
}

function WebsiteAnalysis({ b, onCheck, checking }: { b: any; onCheck: () => void; checking: boolean }) {
  const w = b.websiteCheck;
  const yes = (v: boolean | null | undefined, good = true) => v == null ? <span className="text-muted">Not checked</span> : (v === good ? <span className="text-sign">Yes</span> : <span className="text-amber">No</span>);
  return <section aria-label="Website analysis" className="rounded-xl border border-line p-4">
    <div className="flex items-center justify-between gap-3"><h3 className="text-sm font-medium">Website analysis</h3><Button size="sm" variant="secondary" onClick={onCheck} loading={checking}><RefreshCw className="size-3.5" />{w ? 'Re-check' : 'Run check'}</Button></div>
    {!w ? <p className="mt-2 text-sm text-muted">Not checked yet. Checks are lightweight and only read public pages.</p> : <>
      <p className="mt-1 text-xs text-muted">Checked {date(w.checkedAt)}{w.httpStatus ? ` · HTTP ${w.httpStatus}` : ''}{w.loadMs ? ` · ${(w.loadMs / 1000).toFixed(1)}s` : ''}</p>
      <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1.5 text-sm sm:grid-cols-3">
        {[['HTTPS', yes(w.https)], ['Mobile viewport', yes(w.hasViewport)], ['Contact info', yes(w.hasContactInfo)], ['Online booking', yes(w.hasBooking)], ['Online ordering', yes(w.hasOrdering)], ['H1 heading', yes(w.hasH1)],
          ['Page title', w.title ? <span className="line-clamp-1">{w.title}</span> : yes(false)], ['Meta description', yes(!!w.metaDescription)], ['Broken links', w.linksChecked ? `${w.brokenLinks} of ${w.linksChecked}` : '—']].map(([k, v]: any) =>
          <div key={k} className="flex justify-between gap-2 border-b border-line/60 py-1"><dt className="text-muted">{k}</dt><dd>{v}</dd></div>)}
      </dl>
      {w.evidence?.length > 0 && <ul className="mt-3 list-disc pl-5 text-xs text-muted">{w.evidence.map((e: string, i: number) => <li key={i}>{e}</li>)}</ul>}
    </>}
  </section>;
}
