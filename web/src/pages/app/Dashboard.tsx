import { Link, useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { CalendarClock, Search } from 'lucide-react';
import { api } from '@/lib/api';
import { date, dateTime, money, untilText } from '@/lib/format';
import { useMe, useMeta } from '@/lib/session';
import { Button, Empty, ErrorNote, Input, Panel, Skeleton } from '@/components/ui';
import { LimitReached, PageHeader, UpgradeLink } from '@/components/shell';

const RECOMMENDED: Record<string, string[]> = {
  web_design: ['towing', 'roofer', 'plumber', 'restaurant', 'salon'], seo: ['dentist', 'auto_repair', 'plumber', 'lodging'], social_media: ['restaurant', 'bar', 'gym', 'salon'],
  automation: ['salon', 'barbershop', 'dentist', 'restaurant'], cleaning: ['professional', 'medical', 'dentist', 'gym'], landscaping: ['lodging', 'professional', 'retail_home'],
};

export function describeSearch(p: any) {
  return [p.category || p.keyword || 'All businesses', p.location || (p.lat ? 'my location' : ''), p.radius && `${p.radius} mi`].filter(Boolean).join(' · ');
}

export default function Dashboard() {
  const me = useMe(); const meta = useMeta(); const nav = useNavigate();
  const q = useQuery({ queryKey: ['dashboard'], queryFn: () => api('/dashboard') });
  const [loc, setLoc] = useState('');
  const ent = me.data!.entitlement;
  const s = q.data?.stats;
  const recs = RECOMMENDED[q.data?.serviceType || ''] || ['towing', 'restaurant', 'roofer', 'salon', 'auto_repair'];
  const catName = (slug: string) => meta.data?.categories.find((c) => c.slug === slug)?.name || slug;
  return <div className="space-y-8">
    <PageHeader title="Dashboard" description={ent.isPro ? 'LeadFinder Pro · unlimited prospect access.' : `Free plan · ${ent.remainingToday} of ${ent.dailyLimit} free leads left today · resets in ${untilText(ent.resetsAt)}`} />
    <form className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-2 shadow-card sm:flex-row" onSubmit={(e) => { e.preventDefault(); nav(`/app/search?location=${encodeURIComponent(loc)}&radius=25`); }}>
      <label htmlFor="dash-loc" className="sr-only">City, state or ZIP</label>
      <Input id="dash-loc" placeholder="Where are you prospecting? e.g. Grand Rapids, MI" value={loc} onChange={(e) => setLoc(e.target.value)} required className="h-10 border-transparent shadow-none hover:border-transparent focus:border-transparent focus:ring-0" />
      <Button type="submit" className="h-10"><Search />Find prospects</Button>
    </form>

    {!ent.isPro && (ent.remainingToday === 0 ? <LimitReached ent={ent} /> :
      <Panel className="flex flex-wrap items-center justify-between gap-4 p-5"><div><p className="text-[14.5px] font-semibold">{ent.usedToday} of {ent.dailyLimit} free leads used today</p><p className="mt-0.5 text-[13px] text-muted">Resets at midnight ({ent.timezone}), in {untilText(ent.resetsAt)}. Pro removes the daily allowance for {ent.priceLabel}.</p></div><UpgradeLink source="dashboard">Upgrade to Pro</UpgradeLink></Panel>)}

    {q.error ? <ErrorNote error={q.error} onRetry={() => q.refetch()} /> : <section aria-label="Your numbers">
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line shadow-card sm:grid-cols-4">
        {[['Leads unlocked', s?.discovered], ['Saved prospects', s?.saved], ['Contacted', s?.contacted], ['Interested', s?.interested], ['Follow-ups due', s?.followups_due], ['Closed deals', s?.closed], ['Open pipeline', s && money(Number(s.pipeline_cents))], ['Won value', s && money(Number(s.won_cents))]].map(([k, v]) =>
          <div key={k as string} className="bg-surface px-4 py-3.5"><dt className="text-xs text-muted">{k}</dt><dd className="mt-1.5 font-mono text-[22px] font-medium tracking-tight tabular-nums">{q.isLoading ? <Skeleton className="h-7 w-12" /> : v ?? 0}</dd></div>)}
      </dl>
      {s && s.saved > 0 && <p className="mt-2 text-xs text-muted">Conversion: {s.contacted ? Math.round((100 * s.interested) / s.contacted) : 0}% of contacted prospects interested · {s.contacted ? Math.round((100 * s.closed) / s.contacted) : 0}% closed.</p>}
    </section>}

    <div className="grid gap-6 lg:grid-cols-2">
      <section><h2 className="mb-3 text-[14px] font-semibold">Follow-ups this week</h2>
        {q.isLoading ? <Skeleton className="h-24" /> : q.data?.dueFollowUps.length ? <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface shadow-card">{q.data.dueFollowUps.map((p: any) =>
          <li key={p.id}><Link to={`/app/saved/${p.id}`} className="flex items-center justify-between gap-3 p-3 transition-colors hover:bg-sunken/70"><span><span className="font-medium">{p.name}</span><span className="block text-xs text-muted">{p.city || p.state}</span></span><span className="flex items-center gap-1 text-sm text-muted"><CalendarClock className="size-4" />{date(p.follow_up_at)}</span></Link></li>)}</ul>
          : <Empty title="Nothing due">Set a follow-up date on a saved prospect and it shows up here.</Empty>}
      </section>
      <section><h2 className="mb-3 text-[14px] font-semibold">Recent searches</h2>
        {q.isLoading ? <Skeleton className="h-24" /> : q.data?.recentSearches.length ? <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface shadow-card">{q.data.recentSearches.map((h: any) =>
          <li key={h.id}><Link to={`/app/search?${new URLSearchParams(Object.fromEntries(Object.entries(h.params).filter(([, v]) => v !== undefined && !(Array.isArray(v) && !v.length)).map(([k, v]) => [k, Array.isArray(v) ? v.join(',') : String(v)])))}`} className="flex items-center justify-between gap-3 p-3 transition-colors hover:bg-sunken/70"><span className="text-sm">{describeSearch({ ...h.params, category: h.params.category?.length ? catName(h.params.category[0]) : '' })}</span><span className="text-xs text-muted">{h.result_count} results · {dateTime(h.created_at)}</span></Link></li>)}</ul>
          : <Empty title="No searches yet">Your recent searches appear here.</Empty>}
      </section>
    </div>
    <section><h2 className="mb-3 text-[14px] font-semibold">Suggested searches</h2>
      <div className="flex flex-wrap gap-2">{recs.map((slug) => <Button key={slug} asChild variant="secondary" size="sm"><Link to={`/app/search?category=${slug}&opportunity=no_website_listed&location=${encodeURIComponent(loc || 'Columbus, OH')}&radius=25`}>{catName(slug)} without a listed website</Link></Button>)}</div>
      {!q.data?.serviceType && <p className="mt-2 text-xs text-muted">Tell us what you sell in <Link to="/app/settings" className="underline">Settings</Link> to tailor these.</p>}
    </section>
  </div>;
}
