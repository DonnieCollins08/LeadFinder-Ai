import { useState } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Check, Minus } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/format';
import { useMe, useMeta, trackUpgrade } from '@/lib/session';
import { Badge, Button, ScoreMeter } from '@/components/ui';
import { WebsiteBadge } from '@/components/leads';

const DEMO_CATS = [['', 'any business'], ['towing', 'towing companies'], ['restaurant', 'restaurants'], ['barbershop', 'barbershops'], ['plumber', 'plumbers'], ['dentist', 'dentists'], ['roofer', 'roofers']];
const DEMO_OPS = [['', 'have any opportunity'], ['no_website_found', 'have no website'], ['social_only', 'only use social media'], ['no_online_booking', 'have no online booking'], ['no_https', 'have no HTTPS'], ['website_unavailable', 'have a broken website']];

export function DemoSearch({ compact }: { compact?: boolean }) {
  const [cat, setCat] = useState('towing'); const [op, setOp] = useState('');
  const q = useQuery({ queryKey: ['demo', cat, op], queryFn: () => api(`/demo/search?category=${cat}&opportunity=${op}`) });
  const [open, setOpen] = useState<string | null>(null);
  return <div className="rounded-xl border border-line bg-surface shadow-[0_1px_0_var(--color-line),0_24px_48px_-24px_rgba(24,33,43,.25)]" data-testid="demo">
    <div className="border-b border-line p-5">
      <p className="text-lg leading-[2.3] sm:text-xl">Find{' '}
        <label className="sr-only" htmlFor="d-cat">Industry</label><select id="d-cat" className="sentence-select" value={cat} onChange={(e) => setCat(e.target.value)}>{DEMO_CATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>{' '}
        near Sampleton, OH that{' '}
        <label className="sr-only" htmlFor="d-op">Opportunity</label><select id="d-op" className="sentence-select" value={op} onChange={(e) => setOp(e.target.value)}>{DEMO_OPS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></p>
      <p className="mt-1 text-xs text-muted">Demo with fictional businesses. Sign up free to search real businesses across the US.</p>
    </div>
    <ul className="divide-y divide-line" aria-live="polite">
      {q.data?.results.length === 0 && <li className="p-5 text-sm text-muted">No demo businesses match. Real searches suggest how to widen the search, and never pad results with made-up businesses.</li>}
      {q.data?.results.slice(0, compact ? 3 : 6).map((r: any) => <li key={r.id}>
        <button className="grid w-full grid-cols-[1fr_auto] items-center gap-3 px-5 py-3 text-left hover:bg-ink/[.025]" onClick={() => setOpen(open === r.id ? null : r.id)} aria-expanded={open === r.id}>
          <span><span className="font-medium">{r.name}</span><span className="block text-xs text-muted">{r.categoryName} · {r.city}, {r.state} · {r.distanceMi} mi</span></span>
          <span className="flex items-center gap-3"><span className="hidden sm:inline"><WebsiteBadge status={r.websiteStatus} /></span><ScoreMeter score={r.score} /></span>
        </button>
        {open === r.id && <div className="space-y-2 bg-paper/60 px-5 pb-4 pt-1 text-sm">
          <ul className="space-y-1">{r.opportunities.map((o: any) => <li key={o.code}><span className="font-medium">{o.label}</span> <span className="text-muted">· {o.detail}</span></li>)}</ul>
          <p><span className="font-medium">Potential service:</span> {r.suggestion}</p>
          <p className="text-muted">Phone {r.phone || 'unavailable'} · Email {r.email || 'unavailable'} · Website {r.website || 'none found'}</p>
        </div>}
      </li>)}
    </ul>
  </div>;
}

export function Home() {
  const me = useMe();
  return <>
    <section className="mx-auto grid max-w-6xl items-start gap-12 px-5 pb-16 pt-14 lg:grid-cols-[1fr_1.05fr] lg:pt-20">
      <div>
        <h1 className="text-[2.6rem] font-bold leading-[1.05] tracking-[-0.03em] sm:text-6xl">Find your next customer. Stop wasting hours looking for them.</h1>
        <p className="mt-5 max-w-xl text-lg text-muted">Discover businesses that could benefit from your services. Find their contact information, uncover sales opportunities and manage your outreach in one platform.</p>
        <p className="mt-6 text-base font-medium">Get 3 free leads every day. Upgrade to unlimited prospect access for $19.99/month.</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button asChild size="lg"><Link to={me.data?.user ? '/app/search' : '/register'} data-testid="cta-free">Get 3 free leads</Link></Button>
          <Button asChild size="lg" variant="secondary"><Link to="/pricing" onClick={() => trackUpgrade('home_hero')} data-testid="cta-upgrade">Upgrade to Pro</Link></Button>
        </div>
        <p className="mt-4 text-sm text-muted">No credit card for the free plan. No credits or per-lead charges.</p>
      </div>
      <DemoSearch compact />
    </section>

    <section className="border-y border-line bg-surface">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-16 md:grid-cols-3">
        {[['Search a territory', 'Pick an industry, a city or ZIP and a radius. Filter by what you sell, website status, contact methods and score.'],
          ['See the gap, with evidence', 'Each business shows what we found: no website listed, no HTTPS, no mobile layout, no online booking. Every score explains itself.'],
          ['Reach out and track it', 'Call or email from the lead, draft a pitch from the verified gaps, then move the prospect through your pipeline.']].map(([t, d], i) =>
          <div key={t}><span className="text-sm font-semibold text-sign">Step {i + 1}</span><h2 className="mt-1 text-lg font-semibold">{t}</h2><p className="mt-2 text-muted">{d}</p></div>)}
      </div>
    </section>

    <section className="mx-auto max-w-6xl px-5 py-16">
      <h2 className="text-3xl font-semibold tracking-tight">Built for people who sell to local businesses</h2>
      <div className="mt-8 grid gap-x-10 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
        {[['Web designers & agencies', 'Find towing companies, roofers and restaurants with no website listed, broken sites or no mobile layout.'],
          ['SEO agencies', 'Spot sites missing titles, descriptions and headings, or loading slowly.'],
          ['Social media marketers', 'Find businesses with little online presence or no linked social profiles.'],
          ['Automation agencies', 'Salons, dentists and restaurants without online booking or ordering.'],
          ['Commercial cleaning & landscaping', 'Offices, clinics, gyms and hotels in your service radius, with phone numbers.'],
          ['IT providers & independent reps', 'Businesses with insecure (non-HTTPS) or unavailable websites, and recently opened businesses.']].map(([t, d]) =>
          <div key={t} className="border-l-2 border-sign pl-4"><h3 className="font-semibold">{t}</h3><p className="mt-1 text-sm text-muted">{d}</p></div>)}
      </div>
    </section>

    <section className="border-t border-line bg-surface">
      <div className="mx-auto max-w-6xl px-5 py-16">
        <h2 className="text-3xl font-semibold tracking-tight">Inside the app</h2>
        <p className="mt-2 max-w-prose text-muted">Screenshots from the running application, using fictional test data.</p>
        <div className="mt-8 grid gap-6 md:grid-cols-2">
          {[['/screens/search.png', 'Search results with opportunity scores and the free-lead counter'], ['/screens/lead.png', 'Lead detail with verified gaps and contact actions'], ['/screens/pipeline.png', 'Kanban sales pipeline'], ['/screens/limit.png', 'The daily limit, with a direct upgrade link']].map(([src, alt]) =>
            <figure key={src}><img src={src} alt={alt} loading="lazy" className="w-full rounded-lg border border-line" onError={(e) => ((e.target as HTMLImageElement).parentElement!.style.display = 'none')} /><figcaption className="mt-2 text-sm text-muted">{alt}</figcaption></figure>)}
        </div>
      </div>
    </section>

    <PricingTable />
    <section className="mx-auto max-w-6xl px-5 pb-20"><FaqList limit={5} /><Link to="/faq" className="mt-4 inline-block text-sm text-sign underline">All questions</Link></section>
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
  const cell = (v: V) => v === true ? <Check className="mx-auto size-4 text-sign" aria-label="Included" /> : v === false ? <Minus className="mx-auto size-4 text-muted" aria-label="Not included" /> : <span>{v}</span>;
  const PlanButton = ({ plan, children, variant }: { plan: 'pro' | 'business'; children: React.ReactNode; variant?: 'primary' | 'secondary' }) =>
    tier === plan ? <Button asChild variant="secondary" className="mt-6 w-full"><Link to="/app/billing">Your current plan</Link></Button>
      : <Button className="mt-6 w-full" size="lg" variant={variant} onClick={() => checkout(plan)} loading={loading === plan} data-testid={plan === 'pro' ? 'checkout-button' : 'checkout-business'}>{tier !== 'free' ? `Switch to ${plan === 'pro' ? 'Pro' : 'Business'}` : children}</Button>;
  return <section className="mx-auto max-w-5xl px-5 py-16" id="pricing">
    <h2 className="text-3xl font-semibold tracking-tight">Simple plans. No credits.</h2>
    <p className="mt-2 text-muted">Start free with 3 leads a day. Upgrade when it's paying off.</p>
    {sp.get('canceled') && <p className="mt-4 rounded-md bg-amber-soft px-4 py-3 text-sm">Checkout was canceled. You haven't been charged.</p>}
    <div className="mt-8 grid items-stretch gap-4 md:grid-cols-[1fr_1.12fr_1fr]">
      <div className="flex flex-col rounded-xl border border-line bg-surface p-6"><h3 className="font-semibold">Free</h3><p className="mt-3 text-4xl font-bold">$0</p><p className="mt-1 text-sm text-muted">3 free leads every day</p>
        <ul className="mt-5 flex-1 space-y-2 text-sm text-muted"><li>Search and browse all results</li><li>3 unlocked leads per day</li><li>Save and track unlocked leads</li></ul>
        {me.data?.user ? <Button asChild variant="secondary" className="mt-6 w-full"><Link to="/app/search">{tier === 'free' ? 'Your current plan' : 'Open app'}</Link></Button> : <Button asChild variant="secondary" className="mt-6 w-full"><Link to="/register">Get 3 free leads</Link></Button>}</div>
      <div className="relative flex flex-col rounded-xl border-2 border-sign bg-surface p-6 shadow-[0_20px_40px_-24px_rgba(11,110,79,.45)] md:-my-3 md:py-9" data-testid="plan-pro">
        <span className="absolute -top-3 left-6 rounded-full bg-sign px-3 py-1 text-xs font-semibold text-sign-ink">Best value</span>
        <h3 className="font-semibold">Pro</h3><p className="mt-3 text-4xl font-bold">$19.99<span className="text-base font-normal text-muted">/month</span></p><p className="mt-1 text-sm text-muted">Unlimited prospect access</p>
        <ul className="mt-5 flex-1 space-y-2 text-sm"><li className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-sign" />Unlimited leads and contact details</li><li className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-sign" />Full website analysis</li><li className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-sign" />Pitch generator and CSV exports</li><li className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-sign" />Unlimited saved lists and pipeline</li></ul>
        <PlanButton plan="pro">Upgrade to Pro</PlanButton>
        <p className="mt-2 text-center text-xs text-muted">Cancel anytime</p></div>
      <div className="flex flex-col rounded-xl border border-line bg-surface p-6" data-testid="plan-business"><h3 className="font-semibold">Business</h3><p className="mt-3 text-4xl font-bold">$29.99<span className="text-base font-normal text-muted">/month</span></p><p className="mt-1 text-sm text-muted">Everything in Pro, plus</p>
        <ul className="mt-5 flex-1 space-y-2 text-sm text-muted"><li>Hourly website re-checks</li><li>Priority support (1 business day)</li></ul>
        <PlanButton plan="business" variant="secondary">Choose Business</PlanButton></div>
    </div>
    {err && <p className="mt-4 text-sm text-danger" role="alert">{err}</p>}
    <div className="mt-10 overflow-x-auto"><table className="w-full min-w-[560px] text-sm"><thead><tr className="border-b border-line text-left"><th className="py-2 font-medium">Feature</th><th className="w-32 py-2 text-center font-medium">Free</th><th className="w-36 bg-sign-soft/60 py-2 text-center font-medium">Pro</th><th className="w-36 py-2 text-center font-medium">Business</th></tr></thead>
      <tbody>{rows.map(([f, a, b, c]) => <tr key={f} className="border-b border-line/70"><td className="py-2.5">{f}</td><td className="py-2.5 text-center text-muted">{cell(a)}</td><td className="bg-sign-soft/60 py-2.5 text-center">{cell(b)}</td><td className="py-2.5 text-center text-muted">{cell(c)}</td></tr>)}</tbody></table></div>
    <p className="mt-4 text-xs text-muted">Unlimited means no monthly cap on searches or leads for normal, human use. Short per-minute safeguards block automated scraping. Prices in USD.</p>
  </section>;
}

export function PricingPage() {
  const me = useMe(); const [sp] = useSearchParams();
  const ent = me.data?.entitlement;
  return <>{ent && !ent.isPro && ent.remainingToday === 0 && <div className="mx-auto mt-8 max-w-4xl px-5"><p className="rounded-md border-2 border-amber bg-amber-soft px-4 py-3 text-sm">You've used today's {ent.dailyLimit} free leads. Upgrade below for unlimited access{sp.get('returnTo') ? '. We will take you back to your search afterwards' : ''}.</p></div>}<PricingTable /><section className="mx-auto max-w-4xl px-5 pb-16"><FaqList limit={6} /></section></>;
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
  return <div><h2 className="mb-4 text-2xl font-semibold tracking-tight">Questions</h2><div className="divide-y divide-line rounded-lg border border-line bg-surface">{FAQS.slice(0, limit).map(([q, a]) => <details key={q} className="p-4"><summary className="cursor-pointer font-medium">{q}</summary><p className="mt-2 text-sm text-muted">{a}</p></details>)}</div></div>;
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
    <p className="mt-3 max-w-prose text-muted">Change the sentence to filter. Tap a business to see what a lead looks like. Every business here is fictional; the real app searches real businesses across the US.</p>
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
