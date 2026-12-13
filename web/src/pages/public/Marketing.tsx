import { useState } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Check, LineChart, MapPinned, MessagesSquare, Minus, PanelsTopLeft, PhoneCall, Plus, ScanSearch, Server, Sparkles, Workflow } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/format';
import { useMe, useMeta, trackUpgrade, coverageText } from '@/lib/session';
import { Badge, Button, ScoreMeter } from '@/components/ui';
import { Monogram, WebsiteBadge } from '@/components/leads';

const DEMO_CATS = [['', 'any business'], ['towing', 'towing companies'], ['restaurant', 'restaurants'], ['barbershop', 'barbershops'], ['plumber', 'plumbers'], ['dentist', 'dentists'], ['roofer', 'roofers']];
const DEMO_PLACES = [['', 'anywhere in the US'], ['OH', 'Columbus, OH'], ['TX', 'Houston, TX'], ['CA', 'Los Angeles, CA'], ['FL', 'Miami, FL'], ['AZ', 'Phoenix, AZ'], ['NY', 'New York, NY']];
const DEMO_OPS = [['', 'have any opportunity'], ['no_website_found', 'have no website'], ['social_only', 'only use social media'], ['no_online_booking', 'have no online booking'], ['no_https', 'have no HTTPS'], ['website_unavailable', 'have a broken website']];

export function DemoSearch({ compact }: { compact?: boolean }) {
  const [cat, setCat] = useState('towing'); const [op, setOp] = useState(''); const [st, setSt] = useState('');
  const q = useQuery({ queryKey: ['demo', cat, op, st], queryFn: () => api(`/demo/search?category=${cat}&opportunity=${op}&state=${st}`) });
  const [open, setOpen] = useState<string | null>(null);
  return <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-pop" data-testid="demo">
    <div className="flex items-center gap-2 border-b border-line bg-sunken/60 px-4 py-2.5" aria-hidden>
      <span className="flex gap-1.5"><span className="size-2.5 rounded-full bg-line-strong" /><span className="size-2.5 rounded-full bg-line-strong" /><span className="size-2.5 rounded-full bg-line-strong" /></span>
      <span className="mx-auto rounded-md border border-line bg-surface px-3 py-0.5 font-mono text-[11px] text-faint">app.leadfinder.ai/search</span>
      <span className="w-[42px]" />
    </div>
    <div className="border-b border-line p-4 sm:p-5">
      <p className="text-[17px] leading-[2.3] sm:text-lg">Find{' '}
        <label className="sr-only" htmlFor="d-cat">Industry</label><select id="d-cat" className="sentence-select" value={cat} onChange={(e) => setCat(e.target.value)}>{DEMO_CATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>{' '}
        in{' '}
        <label className="sr-only" htmlFor="d-loc">Location</label><select id="d-loc" className="sentence-select" value={st} onChange={(e) => setSt(e.target.value)}>{DEMO_PLACES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>{' '}
        that{' '}
        <label className="sr-only" htmlFor="d-op">Opportunity</label><select id="d-op" className="sentence-select" value={op} onChange={(e) => setOp(e.target.value)}>{DEMO_OPS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></p>
      <p className="mt-1 text-xs text-faint">Sample businesses for illustration only; they aren’t real. Sign up free to search real businesses nationwide.</p>
    </div>
    <ul className="divide-y divide-line" aria-live="polite">
      {q.data?.results.length === 0 && <li className="p-5 text-[13px] text-muted">No demo businesses match. Real searches suggest how to widen the search, and never pad results with made-up businesses.</li>}
      {q.data?.results.slice(0, compact ? 4 : 6).map((r: any) => <li key={r.id}>
        <button className="grid w-full grid-cols-[1fr_auto] items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-sunken/60 sm:px-5" onClick={() => setOpen(open === r.id ? null : r.id)} aria-expanded={open === r.id}>
          <span className="flex min-w-0 items-center gap-3"><Monogram name={r.name} /><span className="min-w-0"><span className="block truncate text-[13.5px] font-medium">{r.name}</span><span className="block truncate text-xs text-muted">{r.categoryName} · {r.city}, {r.state} · {r.distanceMi} mi</span></span></span>
          <span className="flex items-center gap-4"><span className="hidden sm:inline"><WebsiteBadge status={r.websiteStatus} /></span><ScoreMeter score={r.score} /></span>
        </button>
        {open === r.id && <div className="animate-fade-up space-y-2 border-t border-dashed border-line bg-sunken/40 px-5 py-4 text-[13px]">
          <ul className="space-y-1">{r.opportunities.map((o: any) => <li key={o.code}><span className="font-medium">{o.label}</span> <span className="text-muted">· {o.detail}</span></li>)}</ul>
          <p><span className="font-medium">Potential service:</span> {r.suggestion}</p>
          <p className="font-mono text-xs text-muted">Phone {r.phone || 'unavailable'} · Email {r.email || 'unavailable'} · Website {r.website || 'none found'}</p>
        </div>}
      </li>)}
    </ul>
  </div>;
}

const STEPS: [string, string, any][] = [
  ['Pick a territory', 'Choose an industry, a city or ZIP and a radius. Every result is a real business with a phone number and no website listed.', MapPinned],
  ['See why they need you', 'Each lead shows the evidence: no website in the source data, social-only presence, recently opened. Every score explains itself.', ScanSearch],
  ['Call, then track it', 'Tap to call, draft a pitch from the verified facts, and move the prospect through your pipeline until it closes.', PhoneCall],
];
const AUDIENCES: [string, string, any][] = [
  ['Web designers & agencies', 'Towing companies, roofers and restaurants with no website listed.', PanelsTopLeft],
  ['SEO & local marketing', 'Businesses with no web presence to rank, ready for a first site and listings.', LineChart],
  ['Social media marketers', 'Owners who only have a Facebook page, or nothing at all.', MessagesSquare],
  ['Automation agencies', 'Salons, dentists and restaurants still booking everything by phone.', Workflow],
  ['Cleaning & landscaping', 'Offices, clinics and gyms in your service radius, with phone numbers.', Sparkles],
  ['IT providers & reps', 'Recently opened businesses that haven’t picked their vendors yet.', Server],
];

export function Home() {
  const me = useMe(); const meta = useMeta();
  const total = meta.data?.coverage.reduce((a, c) => a + c.businesses, 0) || 0;
  return <>
    <section className="relative overflow-hidden">
      <div className="bg-grid pointer-events-none absolute inset-0 opacity-70" aria-hidden />
      <div className="pointer-events-none absolute left-1/2 top-[-180px] h-[420px] w-[820px] -translate-x-1/2 rounded-full bg-sign/[.09] blur-3xl" aria-hidden />
      <div className="relative mx-auto max-w-6xl px-5 pb-14 pt-14 text-center sm:pt-24">
        <Link to="/data-sources" className="animate-fade-up inline-flex items-center gap-2 rounded-full border border-line bg-surface/80 py-1 pl-1 pr-3 text-xs text-muted shadow-xs backdrop-blur transition-colors hover:text-ink">
          <span className="rounded-full bg-sign-soft px-2 py-0.5 font-medium text-sign">Live data</span>
          {total ? <><span className="tnum font-medium text-ink">{total.toLocaleString()}</span> cold-call-ready businesses · {coverageText(meta.data, true)}</> : 'Real businesses from OpenStreetMap'}<ArrowRight className="size-3" />
        </Link>
        <h1 className="animate-fade-up mx-auto mt-6 max-w-4xl text-balance text-[2.5rem] font-semibold leading-[1.02] tracking-[-0.045em] [animation-delay:60ms] sm:text-[4.1rem]">Find your next customer. Stop wasting hours looking for them.</h1>
        <p className="animate-fade-up mx-auto mt-6 max-w-2xl text-pretty text-[17px] leading-relaxed text-muted [animation-delay:120ms]">Discover businesses that could benefit from your services. Find their contact information, uncover sales opportunities and manage your outreach in one platform.</p>
        <div className="animate-fade-up mt-8 flex flex-wrap justify-center gap-2.5 [animation-delay:180ms]">
          <Button asChild size="lg"><Link to={me.data?.user ? '/app/search' : '/register'} data-testid="cta-free">Get 3 free leads<ArrowRight className="size-4" /></Link></Button>
          <Button asChild size="lg" variant="secondary"><Link to="/pricing" onClick={() => trackUpgrade('home_hero')} data-testid="cta-upgrade">Upgrade to Pro</Link></Button>
        </div>
        <p className="animate-fade-up mt-5 text-[13px] font-medium text-ink [animation-delay:220ms]">Get 3 free leads every day. Upgrade to unlimited prospect access for $19.99/month.</p>
        <p className="mt-1 text-xs text-faint">No credit card for the free plan. No credits or per-lead charges.</p>
      </div>
      <div className="relative mx-auto max-w-4xl px-5 pb-20 text-left">
        <div className="animate-fade-up [animation-delay:260ms]"><DemoSearch compact /></div>
      </div>
    </section>

    <section className="border-y border-line bg-surface">
      <div className="mx-auto max-w-6xl px-5 py-20">
        <p className="font-mono text-xs uppercase tracking-[.12em] text-faint">How it works</p>
        <h2 className="mt-3 max-w-xl text-[30px] font-semibold leading-tight tracking-[-0.03em]">From a map to a phone call in under a minute.</h2>
        <div className="mt-12 grid overflow-hidden rounded-xl border border-line md:grid-cols-3">
          {STEPS.map(([t, d, I], i) => <div key={t} className="border-b border-line p-6 last:border-b-0 md:border-b-0 md:border-r md:last:border-r-0">
            <div className="flex items-center justify-between"><div className="flex size-9 items-center justify-center rounded-lg border border-line bg-sunken text-ink"><I className="size-[18px]" /></div><span className="font-mono text-xs text-faint">0{i + 1}</span></div>
            <h3 className="mt-6 text-[15px] font-semibold">{t}</h3><p className="mt-2 text-[13.5px] leading-relaxed text-muted">{d}</p></div>)}
        </div>
      </div>
    </section>

    <section className="mx-auto max-w-6xl px-5 py-20">
      <p className="font-mono text-xs uppercase tracking-[.12em] text-faint">Who it’s for</p>
      <h2 className="mt-3 max-w-xl text-[30px] font-semibold leading-tight tracking-[-0.03em]">Built for people who sell to local businesses</h2>
      <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {AUDIENCES.map(([t, d, I]) => <div key={t} className="group rounded-xl border border-line bg-surface p-5 shadow-card transition-[border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-line-strong">
          <I className="size-[18px] text-muted transition-colors group-hover:text-sign" /><h3 className="mt-4 text-[14.5px] font-semibold">{t}</h3><p className="mt-1 text-[13px] leading-relaxed text-muted">{d}</p></div>)}
      </div>
    </section>

    <section className="border-t border-line bg-surface">
      <div className="mx-auto max-w-6xl px-5 py-20">
        <p className="font-mono text-xs uppercase tracking-[.12em] text-faint">Product</p>
        <h2 className="mt-3 text-[30px] font-semibold tracking-[-0.03em]">Inside the app</h2>
        <p className="mt-2 max-w-prose text-[14px] text-muted">Screenshots from the running application, using fictional test data.</p>
        <div className="mt-10 grid gap-6 md:grid-cols-2">
          {[['/screens/search.png', 'Search results with opportunity scores and the free-lead counter'], ['/screens/lead.png', 'Lead detail with verified gaps and contact actions'], ['/screens/pipeline.png', 'Kanban sales pipeline'], ['/screens/limit.png', 'The daily limit, with a direct upgrade link']].map(([src, alt]) =>
            <figure key={src}><div className="overflow-hidden rounded-xl border border-line bg-sunken p-1.5 shadow-card"><img src={src} alt={alt} className="aspect-[16/10] w-full rounded-lg border border-line object-cover object-left-top" onError={(e) => ((e.target as HTMLImageElement).closest('figure')!.style.display = 'none')} /></div><figcaption className="mt-3 text-[13px] text-muted">{alt}</figcaption></figure>)}
        </div>
      </div>
    </section>

    <PricingTable />
    <section className="mx-auto max-w-3xl px-5 pb-24"><FaqList limit={5} /><Link to="/faq" className="mt-4 inline-flex items-center gap-1 text-[13px] font-medium text-ink hover:underline">All questions<ArrowRight className="size-3.5" /></Link></section>
  </>;
}

export function PricingTable() {
  const me = useMe(); const nav = useNavigate(); const [sp] = useSearchParams();
  const returnTo = sp.get('returnTo') || '/app/search';
  const ent = me.data?.entitlement;
  const [loading, setLoading] = useState(''); const [err, setErr] = useState('');
  const checkout = async (plan: 'pro' | 'business') => {
    trackUpgrade(`pricing_checkout_${plan}`);
    if (!me.data?.user) return nav(`/register?returnTo=${encodeURIComponent(`/pricing?returnTo=${encodeURIComponent(returnTo)}`)}`);
    setLoading(plan); setErr('');
    try { const r = await api('/billing/checkout', { body: { returnTo, plan } }); if (r.url.startsWith('http')) window.location.href = r.url; else nav(r.url); }
    catch (e: any) { setErr(e.message); setLoading(''); }
  };
  const tier = ent?.tier || 'free';
  type V = boolean | string;
  const rows: [string, V, V, V][] = [
    ['Prospect search & result browsing', true, true, true], ['Unlocked leads', '3 per day', 'Unlimited', 'Unlimited'], ['Contact details & addresses', 'Unlocked leads', 'Unlimited', 'Unlimited'],
    ['Opportunity score & gaps', 'Basic', 'Full evidence', 'Full evidence'], ['Website analysis', false, 'Re-check daily', 'Re-check hourly'], ['Sales pitch generator', false, true, true], ['CSV exports', false, 'Unlimited', 'Unlimited'],
    ['Saved prospects, lists & pipeline', 'Unlocked leads', 'Unlimited', 'Unlimited'], ['Search history', false, true, true], ['Support', 'Standard', 'Standard', 'Priority, 1 business day'],
  ];
  const cell = (v: V) => v === true ? <Check className="mx-auto size-4 text-ink" aria-label="Included" /> : v === false ? <Minus className="mx-auto size-4 text-muted" aria-label="Not included" /> : <span>{v}</span>;
  const PlanButton = ({ plan, children, variant }: { plan: 'pro' | 'business'; children: React.ReactNode; variant?: 'primary' | 'secondary' }) =>
    tier === plan ? <Button asChild variant="secondary" className="mt-8 w-full"><Link to="/app/billing">Your current plan</Link></Button>
      : <Button className="mt-8 w-full" variant={variant} onClick={() => checkout(plan)} loading={loading === plan} data-testid={plan === 'pro' ? 'checkout-button' : 'checkout-business'}>{tier !== 'free' ? `Switch to ${plan === 'pro' ? 'Pro' : 'Business'}` : children}</Button>;
  const feats = (items: string[], strong?: boolean) => <ul className="mt-6 flex-1 space-y-2.5 text-[13.5px]">{items.map((i) => <li key={i} className={cn('flex gap-2.5', !strong && 'text-muted')}><Check className={cn('mt-0.5 size-4 shrink-0', strong ? 'text-sign' : 'text-faint')} />{i}</li>)}</ul>;
  return <section className="mx-auto max-w-5xl px-5 py-20" id="pricing">
    <div className="text-center">
      <p className="font-mono text-xs uppercase tracking-[.12em] text-faint">Pricing</p>
      <h2 className="mt-3 text-[30px] font-semibold tracking-[-0.03em] sm:text-[36px]">Simple plans. No credits.</h2>
      <p className="mt-2 text-[15px] text-muted">Start free with 3 leads a day. Upgrade when it's paying off.</p>
    </div>
    {sp.get('canceled') && <p className="mx-auto mt-6 max-w-md rounded-lg border border-amber/30 bg-amber-soft px-4 py-3 text-center text-[13px]">Checkout was canceled. You haven't been charged.</p>}
    <div className="mt-12 grid items-stretch gap-4 md:grid-cols-3 md:gap-0">
      <div className="flex flex-col rounded-xl border border-line bg-surface p-6 md:rounded-r-none md:border-r-0"><h3 className="text-[15px] font-semibold">Free</h3><p className="mt-1 text-[13px] text-muted">3 free leads every day</p><p className="mt-6 flex items-baseline gap-1"><span className="text-[40px] font-semibold tracking-[-0.04em]">$0</span></p>
        {feats(['Search and browse all results', '3 unlocked leads per day', 'Save and track unlocked leads'])}
        {me.data?.user ? <Button asChild variant="secondary" className="mt-8 w-full"><Link to="/app/search">{tier === 'free' ? 'Your current plan' : 'Open app'}</Link></Button> : <Button asChild variant="secondary" className="mt-8 w-full"><Link to="/register">Get 3 free leads</Link></Button>}</div>
      <div className="relative z-10 flex flex-col rounded-xl border border-ink/80 bg-surface p-6 shadow-pop ring-4 ring-ink/[.04] md:-my-4 md:py-10" data-testid="plan-pro">
        <span className="absolute -top-3 left-6 inline-flex items-center gap-1 rounded-full bg-action px-2.5 py-1 text-[11px] font-semibold text-action-ink shadow-xs"><span className="size-1.5 rounded-full bg-sign" aria-hidden />Best value</span>
        <h3 className="text-[15px] font-semibold">Pro</h3><p className="mt-1 text-[13px] text-muted">Unlimited prospect access</p><p className="mt-6 flex items-baseline gap-1"><span className="text-[40px] font-semibold tracking-[-0.04em]">$19.99</span><span className="text-[13px] text-muted">/month</span></p>
        {feats(['Unlimited leads and contact details', 'Full website analysis', 'Pitch generator and CSV exports', 'Unlimited saved lists and pipeline'], true)}
        <PlanButton plan="pro">Upgrade to Pro</PlanButton>
        <p className="mt-2 text-center text-xs text-faint">Cancel anytime</p></div>
      <div className="flex flex-col rounded-xl border border-line bg-surface p-6 md:rounded-l-none md:border-l-0" data-testid="plan-business"><h3 className="text-[15px] font-semibold">Business</h3><p className="mt-1 text-[13px] text-muted">Everything in Pro, plus</p><p className="mt-6 flex items-baseline gap-1"><span className="text-[40px] font-semibold tracking-[-0.04em]">$29.99</span><span className="text-[13px] text-muted">/month</span></p>
        {feats(['Hourly website re-checks', 'Priority support (1 business day)'])}
        <PlanButton plan="business" variant="secondary">Choose Business</PlanButton></div>
    </div>
    {err && <p className="mt-4 text-[13px] text-danger" role="alert">{err}</p>}
    <div className="mt-16 overflow-x-auto rounded-xl border border-line bg-surface shadow-card"><table className="w-full min-w-[560px] text-[13px]"><thead><tr className="border-b border-line bg-sunken/60 text-left"><th className="px-4 py-3 font-medium">Feature</th><th className="w-32 py-3 text-center font-medium">Free</th><th className="w-36 bg-ink/[.03] py-3 text-center font-semibold">Pro</th><th className="w-36 py-3 text-center font-medium">Business</th></tr></thead>
      <tbody>{rows.map(([f, a, b, c]) => <tr key={f} className="border-b border-line last:border-0"><td className="px-4 py-3">{f}</td><td className="py-3 text-center text-muted">{cell(a)}</td><td className="bg-ink/[.03] py-3 text-center font-medium">{cell(b)}</td><td className="py-3 text-center text-muted">{cell(c)}</td></tr>)}</tbody></table></div>
    <p className="mt-4 text-xs text-faint">Unlimited means no monthly cap on searches or leads for normal, human use. Short per-minute safeguards block automated scraping. Prices in USD.</p>
  </section>;
}

export function PricingPage() {
  const me = useMe(); const [sp] = useSearchParams();
  const ent = me.data?.entitlement;
  return <>{ent && !ent.isPro && ent.remainingToday === 0 && <div className="mx-auto mt-8 max-w-4xl px-5"><p className="rounded-lg border border-amber/30 bg-amber-soft px-4 py-3 text-[13px]">You've used today's {ent.dailyLimit} free leads. Upgrade below for unlimited access{sp.get('returnTo') ? '. We will take you back to your search afterwards' : ''}.</p></div>}<PricingTable /><section className="mx-auto max-w-4xl px-5 pb-16"><FaqList limit={6} /></section></>;
}

export const FAQS: [string, string][] = [
  ['What counts as a free lead?', 'Searching and browsing results never count. A lead counts when you unlock a business’s details (contact info, address and opportunity details). Each business counts once per account, so re-opening it later is free.'],
  ['When do my free leads reset?', 'At midnight in the timezone set on your account (UTC if none is set). The app shows a countdown.'],
  ['What happens when I use all 3?', 'You can keep searching and browsing. Unlocking more details is paused until the reset, or you can upgrade to Pro straight from the limit message.'],
  ['Is the free plan a trial?', 'No. It’s a permanent free plan with 3 leads a day. There’s no credit card and nothing converts automatically.'],
  ['What does Pro include?', 'Unlimited searches, leads, contact details, CSV exports, saved lists, pitch generation, search history and website analysis for $19.99/month. No credits and no per-lead charges.'],
  ['What’s the difference between Pro and Business?', 'Business includes everything in Pro, plus priority website re-checks (hourly instead of daily) and priority support with a 1-business-day reply target, for $29.99/month. Most people are best served by Pro.'],
  ['Where does the business data come from?', 'Mainly OpenStreetMap, an openly licensed map built by contributors, refreshed regularly. We show the source and last-verified date on every lead and never invent businesses, phone numbers or emails.'],
  ['Which areas are covered?', 'Businesses across the United States, built from OpenStreetMap and refreshed monthly. Coverage depth varies by area: dense cities usually have more listed businesses than rural counties. The Data sources page shows live counts by state.'],
  ['Does LeadFinder contact businesses for me?', 'No. You review and send your own outreach. Please follow anti-spam and telemarketing rules.'],
  ['Can I cancel anytime?', 'Yes. Cancel from your subscription page and keep Pro until the end of the period you paid for.'],
];
export function FaqList({ limit }: { limit?: number }) {
  return <div><h2 className="mb-6 text-[26px] font-semibold tracking-[-0.03em]">Questions</h2><div className="divide-y divide-line border-y border-line">{FAQS.slice(0, limit).map(([q, a]) => <details key={q} className="group py-1"><summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-3.5 text-[14.5px] font-medium [&::-webkit-details-marker]:hidden">{q}<Plus className="size-4 shrink-0 text-faint transition-transform duration-200 group-open:rotate-45" /></summary><p className="max-w-[65ch] pb-4 text-[13.5px] leading-relaxed text-muted">{a}</p></details>)}</div></div>;
}
export function FaqPage() { return <div className="mx-auto max-w-3xl px-5 py-14"><FaqList /></div>; }

export function FeaturesPage() {
  const groups: [string, string[]][] = [
    ['Search', ['Industry categories from restaurants to roofers, plus your own keywords', 'City, state, ZIP, or your current location, with a 5–200 mile radius', 'Filter by the service you sell, website status, contact methods, opportunity, score and data freshness', 'Results come from our own indexed database, fast and consistent']],
    ['Opportunity detection', ['Website checks: availability, HTTPS, mobile viewport, load time, booking and ordering links, SEO basics, broken links', 'Deterministic 0–100 score with a plain explanation of every point', 'Confidence levels based on how fresh and complete the evidence is', 'Never claims a website is missing unless sources were actually checked']],
    ['Outreach', ['Tap to call, copy phone or email, open in maps, view the source record', 'Pitch drafts for calls, emails, voicemails, DMs, objections and proposals, built from verified facts', 'You review and send everything yourself']],
    ['Mini CRM', ['Saved prospects and custom lists', 'Kanban pipeline from new prospect to closed sale', 'Notes, tags, follow-up dates, contact history, deal values', 'Persistent do-not-contact flags, CSV export']],
  ];
  return <div className="mx-auto max-w-5xl px-5 py-14"><h1 className="text-4xl font-bold tracking-tight">Features</h1><p className="mt-3 max-w-prose text-muted">Everything you need to go from "who should I call?" to a tracked conversation.</p>
    <div className="mt-10 grid gap-10 md:grid-cols-2">{groups.map(([t, items]) => <section key={t}><h2 className="text-xl font-semibold">{t}</h2><ul className="mt-3 space-y-2">{items.map((i) => <li key={i} className="flex gap-2 text-muted"><Check className="mt-1 size-4 shrink-0 text-sign" />{i}</li>)}</ul></section>)}</div>
    <div className="mt-12 flex gap-3"><Button asChild size="lg"><Link to="/register">Get 3 free leads</Link></Button><Button asChild size="lg" variant="secondary"><Link to="/demo">Try the demo</Link></Button></div></div>;
}

export function DemoPage() {
  return <div className="mx-auto max-w-4xl px-5 py-14"><h1 className="text-4xl font-bold tracking-tight">Interactive demo</h1>
    <p className="mt-3 max-w-prose text-muted">Change the sentence to filter. Tap a business to see what a lead looks like. The cities are real, but every business in this demo is a made-up example. The app itself searches real businesses nationwide.</p>
    <div className="mt-8"><DemoSearch /></div>
    <div className="mt-8 flex gap-3"><Button asChild size="lg"><Link to="/register">Get 3 free leads</Link></Button><Button asChild size="lg" variant="secondary"><Link to="/pricing" onClick={() => trackUpgrade('demo')}>Upgrade to Pro</Link></Button></div></div>;
}

export function ContactPage() {
  const [sp] = useSearchParams(); const business = sp.get('business');
  const [f, setF] = useState({ email: '', topic: business ? 'data' : 'general', message: '', kind: 'correction' });
  const [done, setDone] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      const r = f.topic === 'data' ? await api('/data-requests', { body: { email: f.email, kind: f.kind, message: f.message, businessId: business ? Number(business) : undefined } }) : await api('/support', { body: { email: f.email, topic: f.topic, message: f.message } });
      setDone(r.message);
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  return <div className="mx-auto max-w-xl px-5 py-14"><h1 className="text-4xl font-bold tracking-tight">Contact & support</h1><p className="mt-3 text-muted">We reply by email. Business owners can request corrections or removal of their listing here.</p>
    {done ? <p className="mt-8 rounded-md bg-sign-soft p-4 text-sign" role="status">{done}</p> : <form className="mt-8 space-y-4" onSubmit={submit}>
      <div><label className="mb-1.5 block text-sm font-medium" htmlFor="c-email">Your email</label><input id="c-email" type="email" required className="h-10 w-full rounded-md border border-line bg-surface px-3" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
      <div><label className="mb-1.5 block text-sm font-medium" htmlFor="c-topic">Topic</label><select id="c-topic" className="h-10 w-full rounded-md border border-line bg-surface px-3" value={f.topic} onChange={(e) => setF({ ...f, topic: e.target.value })}><option value="general">General question</option><option value="billing">Billing</option><option value="bug">Something isn't working</option><option value="data">Data correction or removal</option><option value="privacy">Privacy request</option></select></div>
      {f.topic === 'data' && <div><label className="mb-1.5 block text-sm font-medium" htmlFor="c-kind">Request</label><select id="c-kind" className="h-10 w-full rounded-md border border-line bg-surface px-3" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}><option value="correction">Correct a listing</option><option value="removal">Remove a listing</option></select>{business && <p className="mt-1 text-xs text-muted">About business #{business}</p>}</div>}
      <div><label className="mb-1.5 block text-sm font-medium" htmlFor="c-msg">Message</label><textarea id="c-msg" required minLength={5} maxLength={5000} className="min-h-32 w-full rounded-md border border-line bg-surface px-3 py-2" value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} /></div>
      {err && <p className="text-sm text-danger" role="alert">{err}</p>}
      <Button type="submit" loading={busy}>Send message</Button></form>}</div>;
}

export { cn };
