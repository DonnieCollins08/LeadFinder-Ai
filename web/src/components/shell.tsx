import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { BarChart3, Bookmark, Columns3, Download, FileText, HelpCircle, History, LayoutDashboard, List, LogOut, Menu as MenuIcon, Moon, Search, Settings, Shield, Sun, CreditCard, X, Gauge, UserRound } from 'lucide-react';
import { api } from '@/lib/api';
import { cn, untilText } from '@/lib/format';
import { useMe, trackUpgrade, type Entitlement } from '@/lib/session';
import { Button, Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger, Skeleton } from './ui';

export function Logo({ className }: { className?: string }) {
  return <Link to="/" className={cn('flex items-center gap-2 font-semibold tracking-tight', className)} aria-label="LeadFinder AI home">
    <svg viewBox="0 0 32 32" className="size-7" aria-hidden><rect width="32" height="32" rx="7" className="fill-sign" /><path d="M16 6c-4.4 0-8 3.4-8 7.8C8 19.6 16 26 16 26s8-6.4 8-12.2C24 9.4 20.4 6 16 6z" className="fill-sign-ink" /><circle cx="16" cy="13.6" r="3.2" className="fill-sign" /></svg>
    <span>LeadFinder<span className="text-muted font-normal"> AI</span></span>
  </Link>;
}

export function ThemeToggle() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  useEffect(() => { document.documentElement.classList.toggle('dark', dark); try { localStorage.setItem('lf-theme', dark ? 'dark' : 'light'); } catch {} }, [dark]);
  return <Button variant="ghost" size="icon" onClick={() => setDark(!dark)} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}>{dark ? <Sun className="size-4" /> : <Moon className="size-4" />}</Button>;
}

/** Link to pricing that remembers where the user came from (search context survives the round trip). */
export function UpgradeLink({ source, children, className, variant = 'primary', size = 'md' }: { source: string; children?: React.ReactNode; className?: string; variant?: 'primary' | 'amber' | 'secondary'; size?: 'sm' | 'md' | 'lg' }) {
  const loc = useLocation();
  const returnTo = loc.pathname.startsWith('/app') ? loc.pathname + loc.search : '/app/search';
  return <Button asChild variant={variant} size={size} className={className}>
    <Link to={`/pricing?returnTo=${encodeURIComponent(returnTo)}`} onClick={() => trackUpgrade(source)} data-testid={`upgrade-${source}`}>{children || 'Upgrade to Pro'}</Link>
  </Button>;
}

export function UsagePill({ ent }: { ent: Entitlement }) {
  if (ent.isPro) return <span className="rounded-full bg-sign-soft px-2.5 py-1 text-xs font-semibold text-sign">{ent.tier === 'business' ? 'Business' : 'Pro'} · unlimited</span>;
  const used = ent.usedToday, lim = ent.dailyLimit || 3;
  return <Link to="/app/usage" className={cn('flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium', ent.remainingToday ? 'border-line' : 'border-amber/50 bg-amber-soft text-amber')} data-testid="usage-pill"
    aria-label={`${ent.remainingToday} of ${lim} free leads left today`}>
    <span className="flex gap-0.5" aria-hidden>{Array.from({ length: lim }, (_, i) => <span key={i} className={cn('h-2.5 w-1.5 rounded-sm', i < used ? 'bg-amber' : 'bg-sign')} />)}</span>
    <span className="sm:hidden">{ent.remainingToday}/{lim} free left</span><span className="hidden sm:inline">{ent.remainingToday} of {lim} free leads left</span>
  </Link>;
}

/** The daily-limit state: never dismissible, always links straight to pricing/checkout. */
export function LimitReached({ ent, compact }: { ent: Entitlement; compact?: boolean }) {
  return <div role="status" data-testid="limit-reached" className={cn('rounded-lg border-2 border-amber bg-amber-soft text-ink', compact ? 'p-4' : 'p-5')}>
    <p className="font-semibold">You've used all {ent.dailyLimit} free leads for today.</p>
    <p className="mt-1 text-sm text-muted">LeadFinder Pro gives you unlimited prospect access for {ent.priceLabel}: unlimited leads, contact info, exports, pitches and saved lists. No credits, no per-lead charges. Your free leads reset in {untilText(ent.resetsAt)}.</p>
    <div className="mt-3 flex flex-wrap items-center gap-3">
      <UpgradeLink source="limit_state" variant="amber">Upgrade to Pro for {ent.priceLabel}</UpgradeLink>
      <span className="text-xs text-muted">You can keep browsing search results.</span>
    </div>
  </div>;
}

export function ProGate({ feature, children }: { feature: string; children?: React.ReactNode }) {
  return <div className="rounded-lg border border-line bg-surface p-6" data-testid="pro-gate">
    <p className="font-semibold">{feature} is part of LeadFinder Pro</p>
    <p className="mt-1 max-w-prose text-sm text-muted">{children || 'Pro is $19.99/month for unlimited leads, contact details, CSV exports, pitches, search history and website analysis. No credits.'}</p>
    <UpgradeLink source={`gate_${feature.toLowerCase().replace(/\W+/g, '_')}`} className="mt-4">Upgrade to Pro</UpgradeLink>
  </div>;
}

const PUBLIC_NAV = [['/features', 'Features'], ['/demo', 'Demo'], ['/pricing', 'Pricing'], ['/faq', 'FAQ']];

export function PublicLayout() {
  const me = useMe();
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => setOpen(false), [loc.pathname]);
  return <div className="min-h-dvh flex flex-col">
    <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-surface focus:px-3 focus:py-2">Skip to content</a>
    <header className="sticky top-0 z-30 border-b border-line bg-paper/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-5">
        <Logo />
        <nav className="hidden items-center gap-6 text-sm md:flex" aria-label="Main">
          {PUBLIC_NAV.map(([to, l]) => <NavLink key={to} to={to} className={({ isActive }) => cn('hover:text-ink', isActive ? 'text-ink font-medium' : 'text-muted')}>{l}</NavLink>)}
        </nav>
        <div className="hidden items-center gap-2 md:flex">
          <ThemeToggle />
          {me.data?.user ? <Button asChild size="sm"><Link to="/app">Open app</Link></Button> : <>
            <Button asChild variant="ghost" size="sm"><Link to="/login">Log in</Link></Button>
            <Button asChild size="sm"><Link to="/register">Get 3 free leads</Link></Button></>}
        </div>
        <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Menu">{open ? <X className="size-5" /> : <MenuIcon className="size-5" />}</Button>
      </div>
      {open && <nav className="border-t border-line px-5 py-3 md:hidden" aria-label="Mobile">
        {PUBLIC_NAV.map(([to, l]) => <Link key={to} to={to} className="block py-2">{l}</Link>)}
        <div className="mt-2 flex gap-2">{me.data?.user ? <Button asChild className="flex-1"><Link to="/app">Open app</Link></Button> : <>
          <Button asChild variant="secondary" className="flex-1"><Link to="/login">Log in</Link></Button><Button asChild className="flex-1"><Link to="/register">Get 3 free leads</Link></Button></>}<ThemeToggle /></div>
      </nav>}
    </header>
    <main id="main" className="flex-1"><Outlet /></main>
    <footer className="border-t border-line">
      <div className="mx-auto grid max-w-6xl gap-8 px-5 py-10 text-sm sm:grid-cols-4">
        <div className="sm:col-span-2"><Logo /><p className="mt-3 max-w-sm text-muted">Find businesses across the US with real, checkable gaps in what you sell.</p>
          <p className="mt-3 text-xs text-muted">Business data © <a className="underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>, ODbL.</p></div>
        <div className="flex flex-col gap-2"><Link to="/features" className="text-muted hover:text-ink">Features</Link><Link to="/pricing" className="text-muted hover:text-ink">Pricing</Link><Link to="/demo" className="text-muted hover:text-ink">Interactive demo</Link><Link to="/contact" className="text-muted hover:text-ink">Contact & support</Link></div>
        <div className="flex flex-col gap-2"><Link to="/privacy" className="text-muted hover:text-ink">Privacy policy</Link><Link to="/terms" className="text-muted hover:text-ink">Terms of service</Link><Link to="/acceptable-use" className="text-muted hover:text-ink">Acceptable use</Link><Link to="/data-sources" className="text-muted hover:text-ink">Data sources & attribution</Link></div>
      </div>
    </footer>
  </div>;
}

const APP_NAV: [string, string, any][] = [
  ['/app', 'Dashboard', LayoutDashboard], ['/app/search', 'Find prospects', Search], ['/app/saved', 'Saved prospects', Bookmark], ['/app/lists', 'Lists', List],
  ['/app/pipeline', 'Pipeline', Columns3], ['/app/pitches', 'Pitch generator', FileText], ['/app/history', 'Search history', History], ['/app/exports', 'Exports', Download],
];

export function AppLayout() {
  const me = useMe();
  const nav = useNavigate();
  const loc = useLocation();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [loc.pathname]);
  useEffect(() => { if (me.data && !me.data.user) nav(`/login?returnTo=${encodeURIComponent(loc.pathname + loc.search)}`, { replace: true }); }, [me.data]);
  if (!me.data?.user) return <div className="p-8"><Skeleton className="h-8 w-48" /></div>;
  const ent = me.data.entitlement;
  const logout = async () => { await api('/auth/logout', { body: {} }); qc.clear(); nav('/'); };
  const side = <nav className="flex flex-col gap-0.5 p-3 text-sm" aria-label="App">
    {APP_NAV.map(([to, l, I]) => <NavLink key={to} to={to} end={to === '/app'} className={({ isActive }) => cn('flex items-center gap-2.5 rounded-md px-2.5 py-2', isActive ? 'bg-sign-soft font-medium text-sign' : 'text-muted hover:bg-ink/5 hover:text-ink')}><I className="size-4" />{l}</NavLink>)}
    <div className="my-2 h-px bg-line" />
    {[['/app/usage', 'Plan & usage', Gauge], ['/app/billing', 'Subscription', CreditCard], ['/app/settings', 'Settings', Settings], ['/app/help', 'Help center', HelpCircle]].map(([to, l, I]: any) =>
      <NavLink key={to} to={to} className={({ isActive }) => cn('flex items-center gap-2.5 rounded-md px-2.5 py-2', isActive ? 'bg-sign-soft font-medium text-sign' : 'text-muted hover:bg-ink/5 hover:text-ink')}><I className="size-4" />{l}</NavLink>)}
    {me.data.user.role === 'admin' && <NavLink to="/admin" className={({ isActive }) => cn('flex items-center gap-2.5 rounded-md px-2.5 py-2', isActive ? 'bg-sign-soft font-medium text-sign' : 'text-muted hover:bg-ink/5')}><Shield className="size-4" />Admin</NavLink>}
  </nav>;
  return <div className="min-h-dvh lg:grid lg:grid-cols-[232px_1fr]">
    <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-surface focus:px-3 focus:py-2">Skip to content</a>
    <aside className="hidden border-r border-line bg-surface lg:block"><div className="sticky top-0"><div className="flex h-14 items-center px-5"><Logo /></div>{side}</div></aside>
    {open && <div className="fixed inset-0 z-40 lg:hidden"><div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} /><aside className="absolute inset-y-0 left-0 w-72 overflow-y-auto bg-surface"><div className="flex h-14 items-center justify-between px-5"><Logo /><Button variant="ghost" size="icon" onClick={() => setOpen(false)} aria-label="Close menu"><X className="size-5" /></Button></div>{side}</aside></div>}
    <div className="min-w-0">
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-line bg-paper/90 px-4 backdrop-blur sm:px-6">
        <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><MenuIcon className="size-5" /></Button>
        <div className="flex min-w-0 flex-1 items-center justify-end gap-1 sm:gap-3">
          <UsagePill ent={ent} />
          {!ent.isPro && <UpgradeLink source="topbar" size="sm" className="hidden sm:inline-flex">Upgrade · {ent.priceLabel.replace('/month', '/mo')}</UpgradeLink>}
          <ThemeToggle />
          <Menu><MenuTrigger asChild><Button variant="ghost" size="sm" className="max-w-48 px-2 sm:px-3" aria-label="Account menu"><UserRound className="size-4 sm:hidden" /><span className="hidden truncate sm:inline">{me.data.user.email}</span></Button></MenuTrigger>
            <MenuContent><MenuItem onSelect={() => nav('/app/settings')}><Settings className="size-4" />Settings</MenuItem><MenuItem onSelect={() => nav('/app/billing')}><CreditCard className="size-4" />Subscription</MenuItem>
              {me.data.user.role === 'admin' && <MenuItem onSelect={() => nav('/admin')}><BarChart3 className="size-4" />Admin</MenuItem>}<MenuSeparator /><MenuItem onSelect={logout}><LogOut className="size-4" />Log out</MenuItem></MenuContent></Menu>
        </div>
      </header>
      {!me.data.user.emailVerified && <VerifyBanner />}
      {ent.state === 'past_due' && <div className="border-b border-amber/40 bg-amber-soft px-6 py-2 text-sm">Your last Pro payment failed, so your account is on the free plan for now. <Link to="/app/billing" className="font-medium underline">Update billing</Link></div>}
      <main id="main" className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:py-8"><Outlet /></main>
    </div>
  </div>;
}

function VerifyBanner() {
  const [sent, setSent] = useState(false);
  return <div className="border-b border-line bg-surface px-6 py-2 text-sm text-muted">Please confirm your email address. {sent ? 'Verification email sent.' : <button className="font-medium text-sign underline" onClick={() => api('/auth/resend-verification', { body: {} }).then(() => setSent(true))}>Resend link</button>}</div>;
}

export function PageHeader({ title, description, actions }: { title: string; description?: React.ReactNode; actions?: React.ReactNode }) {
  return <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-2xl font-semibold tracking-tight">{title}</h1>{description && <p className="mt-1 max-w-prose text-sm text-muted">{description}</p>}</div>{actions && <div className="flex flex-wrap gap-2">{actions}</div>}</div>;
}
