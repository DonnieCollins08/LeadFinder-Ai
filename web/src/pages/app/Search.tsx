import * as React from 'react';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { toast } from 'sonner';
import { SlidersHorizontal, Search as SearchIcon, LocateFixed, Download, MapPinOff } from 'lucide-react';
import { api, download } from '@/lib/api';
import { useMe, useMeta, coverageText } from '@/lib/session';
import { Button, Checkbox, Dialog, DialogContent, Empty, ErrorNote, Field, Input, Select, Skeleton } from '@/components/ui';
import { LeadDetail, ResultsTable } from '@/components/leads';
import { LimitReached, PageHeader, UpgradeLink } from '@/components/shell';

const KEYS = ['keyword', 'category', 'service', 'location', 'radius', 'websiteStatus', 'contact', 'opportunity', 'minScore', 'freshnessDays', 'sort', 'page', 'lat', 'lon'];

export default function SearchPage() {
  const [sp, setSp] = useSearchParams();
  const meta = useMeta();
  const me = useMe();
  const ent = me.data?.entitlement;
  const params = useMemo(() => { const o: Record<string, string> = {}; for (const k of KEYS) { const v = sp.get(k); if (v) o[k] = v; } return o; }, [sp]);
  const hasQuery = !!(params.location || params.lat || params.keyword || params.category);
  const qs = new URLSearchParams(params).toString();
  const search = useQuery({ queryKey: ['search', qs], enabled: hasQuery, placeholderData: keepPreviousData, queryFn: () => api(`/search?${qs}`, { returnTo: `/app/search?${qs}` }) });
  const open = sp.get('lead') ? Number(sp.get('lead')) : null;
  const [draft, setDraft] = useState(params);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  useEffect(() => setDraft(params), [qs]);

  const apply = (next: Record<string, string>) => { const clean = Object.fromEntries(Object.entries(next).filter(([k, v]) => v && k !== 'page')); setSp(clean); setSelected(new Set()); };
  const setLead = (id: number | null) => { const n = new URLSearchParams(sp); if (id) n.set('lead', String(id)); else n.delete('lead'); setSp(n, { replace: !id }); };
  const page = Number(params.page || 1);
  const d = search.data;
  const useMyLocation = () => navigator.geolocation?.getCurrentPosition((p) => apply({ ...draft, location: '', lat: p.coords.latitude.toFixed(4), lon: p.coords.longitude.toFixed(4) }), () => toast.error('Location permission was denied.'));
  const list = (k: string) => (draft[k] || '').split(',').filter(Boolean);
  const activeFilters = ['service', 'websiteStatus', 'contact', 'minScore', 'freshnessDays'].filter((k) => params[k]).length;
  const toggle = (k: string, v: string, on: boolean) => setDraft({ ...draft, [k]: (on ? [...new Set([...list(k), v])] : list(k).filter((x) => x !== v)).join(',') });

  return <div>
    <PageHeader title="Find prospects" description="Search real businesses from OpenStreetMap. Results are free to browse; contact details unlock per lead." />
    <form className="rounded-xl border border-line bg-surface shadow-card" onSubmit={(e) => { e.preventDefault(); apply(draft); }} role="search" aria-label="Prospect search">
      <div className="grid grid-cols-2 lg:grid-cols-[1.25fr_1fr_.7fr_1.25fr_1.3fr]">
        <Cell id="s-cat" label="Industry" className="col-span-2 lg:col-span-1">
          <select id="s-cat" className={cellInput} value={draft.category || ''} onChange={(e) => setDraft({ ...draft, category: e.target.value })}>
            <option value="">Any business</option>
            {meta.data?.categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
          </select></Cell>
        <Cell id="s-kw" label="Custom keyword" className="col-span-2 lg:col-span-1"><input id="s-kw" className={cellInput} placeholder="e.g. towing, salon" value={draft.keyword || ''} onChange={(e) => setDraft({ ...draft, keyword: e.target.value })} maxLength={80} /></Cell>
        <Cell id="s-rad" label="Radius in miles" className="border-r"><select id="s-rad" className={cellInput} value={draft.radius || '25'} onChange={(e) => setDraft({ ...draft, radius: e.target.value })}>{[5, 10, 25, 50, 100, 200].map((r) => <option key={r} value={r}>{r} miles</option>)}</select></Cell>
        <Cell id="s-loc" label="City, state or ZIP"><input id="s-loc" className={cellInput} placeholder="Austin, TX or 48201" value={draft.lat ? 'my location' : draft.location || ''} onChange={(e) => setDraft({ ...draft, location: e.target.value, lat: '', lon: '' })} maxLength={120} /></Cell>
        <Cell id="s-opp" label="Opportunity" className="col-span-2 lg:col-span-1 lg:border-r-0">
          <select id="s-opp" className={cellInput} value={draft.opportunity || ''} onChange={(e) => setDraft({ ...draft, opportunity: e.target.value })}>
            <option value="">Any opportunity</option>
            {meta.data?.opportunities.map((o) => <option key={o.code} value={o.code}>{o.label}</option>)}
          </select></Cell>
      </div>
      <div className="flex flex-wrap items-center gap-2 rounded-b-xl bg-sunken/50 px-3 py-2.5 lg:border-t lg:border-line">
        <Button type="button" variant="secondary" size="sm" onClick={() => setFiltersOpen(true)}><SlidersHorizontal />More filters{activeFilters > 0 && <span className="ml-0.5 rounded bg-ink/[.07] px-1 font-mono text-[11px]">{activeFilters}</span>}</Button>
        <Button type="button" variant="ghost" size="sm" onClick={useMyLocation}><LocateFixed />Use my location</Button>
        <span className="hidden text-xs text-faint md:inline" title={meta.data?.coverage.map((c) => `${c.state}: ${c.businesses.toLocaleString()}`).join(', ')}>Coverage: {coverageText(meta.data, true)} · <span className="tnum text-muted">{(meta.data?.coverage.reduce((a, c) => a + c.businesses, 0) || 0).toLocaleString()}</span> businesses</span>
        <Button type="submit" loading={search.isFetching} className="w-full sm:ml-auto sm:w-auto"><SearchIcon />Search</Button>
      </div>
    </form>

    <Dialog open={filtersOpen} onOpenChange={setFiltersOpen}>
      <DialogContent title="Filters" description="Combine as many as you like.">
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); apply(draft); setFiltersOpen(false); }}>
          <Field label="What you sell" id="f-svc"><Select id="f-svc" value={draft.service || ''} onChange={(e) => setDraft({ ...draft, service: e.target.value })}><option value="">Any service</option>{meta.data?.services.map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}</Select></Field>
          <fieldset><legend className="mb-1.5 text-sm font-medium">Website status</legend><div className="grid grid-cols-2 gap-2">{meta.data?.websiteStatuses.map((w) => <Checkbox key={w.code} id={`ws-${w.code}`} label={w.label} checked={list('websiteStatus').includes(w.code)} onChange={(v) => toggle('websiteStatus', w.code, v)} />)}</div></fieldset>
          <fieldset><legend className="mb-1.5 text-sm font-medium">Must have</legend><div className="grid grid-cols-2 gap-2">{[['phone', 'Phone number'], ['email', 'Email address'], ['website', 'Website'], ['social', 'Social profile']].map(([c, l]) => <Checkbox key={c} id={`ct-${c}`} label={l} checked={list('contact').includes(c)} onChange={(v) => toggle('contact', c, v)} />)}</div></fieldset>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Minimum score" id="f-min"><Select id="f-min" value={draft.minScore || ''} onChange={(e) => setDraft({ ...draft, minScore: e.target.value })}><option value="">Any</option>{[20, 40, 60, 80].map((n) => <option key={n} value={n}>{n}+</option>)}</Select></Field>
            <Field label="Data freshness" id="f-fr"><Select id="f-fr" value={draft.freshnessDays || ''} onChange={(e) => setDraft({ ...draft, freshnessDays: e.target.value })}><option value="">Any age</option><option value="180">Updated in 6 months</option><option value="365">Updated in 1 year</option><option value="730">Updated in 2 years</option></Select></Field>
            <Field label="Sort by" id="f-sort"><Select id="f-sort" value={draft.sort || 'score'} onChange={(e) => setDraft({ ...draft, sort: e.target.value })}><option value="score">Opportunity score</option><option value="distance">Distance</option><option value="freshness">Most recently verified</option><option value="name">Name</option></Select></Field>
          </div>
          <div className="flex justify-between gap-2 pt-2"><Button type="button" variant="ghost" onClick={() => setDraft({ location: draft.location || '', radius: draft.radius || '' })}>Clear filters</Button><Button type="submit">Show results</Button></div>
        </form>
      </DialogContent>
    </Dialog>

    <div className="mt-6">
      {ent && !ent.isPro && ent.remainingToday === 0 && <div className="mb-4"><LimitReached ent={ent} compact /></div>}
      {!hasQuery ? <Empty icon={<SearchIcon className="size-6" />} title="Start with a place">Pick an industry and enter a city or ZIP anywhere we cover. Try "towing companies within 50 miles of Toledo, OH that have no website listed", "roofers near Austin, TX", or "plumbers near Phoenix, AZ".</Empty>
        : search.isLoading ? <div className="space-y-2">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-14" />)}</div>
        : search.error ? <ErrorNote error={search.error} onRetry={() => search.refetch()} />
        : d && <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm">
            <p aria-live="polite" className="text-[13px] text-muted"><span className="font-mono font-medium tabular-nums text-ink">{d.total.toLocaleString()}</span> {d.total === 1 ? 'business' : 'businesses'}{d.center && <> within {d.radiusMiles} mi of <span className="text-ink">{d.center.label}</span></>} <span className="text-faint">· {d.durationMs} ms</span></p>
            {ent?.isPro ? <Button size="sm" variant="secondary" disabled={!selected.size} onClick={() => download('/exports', { scope: 'selection', businessIds: [...selected] }).catch((e) => toast.error(e.message))}><Download className="size-4" />Export {selected.size || ''} selected</Button>
              : <UpgradeLink source="search_export" size="sm" variant="secondary">Export CSV with Pro</UpgradeLink>}
          </div>
          {d.notice && <div className="mb-3 rounded-md border border-amber/40 bg-amber-soft px-4 py-3 text-sm">{d.notice}</div>}
          {d.results.length === 0 ? <Empty icon={<MapPinOff className="size-6" />} title="No matching businesses" action={<div className="flex flex-wrap gap-2">
            {d.suggestions.map((s: string) => s.startsWith('expand_radius') ? <Button key={s} variant="secondary" onClick={() => apply({ ...params, radius: s.split(':')[1] })}>Expand to {s.split(':')[1]} miles</Button>
              : s === 'broaden_industry' ? <Button key={s} variant="secondary" onClick={() => apply({ ...params, category: '', keyword: '' })}>Search all industries</Button>
              : <Button key={s} variant="secondary" onClick={() => apply({ location: params.location || '', lat: params.lat || '', lon: params.lon || '', radius: params.radius || '', category: params.category || '', keyword: params.keyword || '' })}>Remove other filters</Button>)}</div>}>
            We only show real businesses from our data sources, so we won't pad these results. Try a wider area or fewer filters.</Empty>
            : <ResultsTable results={d.results} onOpen={(l) => setLead(l.id)} selected={selected} onSelect={ent?.isPro ? (id, v) => { const n = new Set(selected); v ? n.add(id) : n.delete(id); setSelected(n); } : undefined} />}
          {d.total > d.pageSize && <nav className="mt-4 flex items-center justify-between text-[13px]" aria-label="Pagination">
            <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setSp({ ...params, page: String(page - 1) })}>Previous</Button>
            <span className="font-mono text-xs tabular-nums text-muted">Page {page} of {Math.ceil(d.total / d.pageSize)}</span>
            <Button variant="secondary" size="sm" disabled={page * d.pageSize >= d.total} onClick={() => setSp({ ...params, page: String(page + 1) })}>Next</Button></nav>}
        </>}
    </div>

    <Dialog open={!!open} onOpenChange={(v) => !v && setLead(null)}>
      {open && <DialogContent side title="Lead details">
        <LeadDetail id={open} />
      </DialogContent>}
    </Dialog>
  </div>;
}

const cellInput = 'w-full truncate bg-transparent text-[14px] font-medium text-ink placeholder:font-normal placeholder:text-faint focus:outline-none appearance-none cursor-pointer [&:is(input)]:cursor-text';
function Cell({ id, label, className, children }: { id: string; label: string; className?: string; children: React.ReactNode }) {
  return <div className={`group relative border-b border-line px-4 pb-2.5 pt-2 transition-colors focus-within:bg-sunken/60 hover:bg-sunken/40 lg:border-b-0 lg:border-r ${className || ''}`}>
    <label htmlFor={id} className="block text-[11px] font-medium text-faint">{label}</label>
    {children}
  </div>;
}
