import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, BarChart3, Bookmark, Columns3, Download, FileText, HelpCircle, History, LayoutDashboard, List, LogOut, Menu as MenuIcon, Moon, Search, Settings, Shield, Sun, CreditCard, X, Gauge, ChevronRight, Sparkles } from 'lucide-react';
import { api } from '@/lib/api';
import { cn, untilText } from '@/lib/format';
import { useMe, trackUpgrade, type Entitlement } from '@/lib/session';
import { Button, Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger, Skeleton } from './ui';

/** Brand mark: a target reticle. Ink tile, green lock-on dot. */
export function Mark({ className }: { className?: string }) {
  return <svg viewBox="0 0 24 24" className={cn('size-6', className)} aria-hidden>
    <rect width="24" height="24" rx="6" className="fill-action" />
    <circle cx="12" cy="12" r="6.25" fill="none" strokeWidth="1.6" className="stroke-action-ink/55" />
    <path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3" strokeWidth="1.6" strokeLinecap="round" className="stroke-action-ink/55" />
    <circle cx="12" cy="12" r="2.4" className="fill-sign" />
  </svg>;
}

export function Logo({ className }: { className?: string }) {
  return <Link to="/" className={cn('flex items-center gap-2 text-[15px] font-semibold tracking-[-0.02em]', className)} aria-label="LeadFinder AI home">
    <Mark /><span>LeadFinder<span className="font-medium text-faint"> AI</span></span>
  </Link>;
}

export function ThemeToggle() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  useEffect(() => { document.documentElement.classList.toggle('dark', dark); try { localStorage.setItem('lf-theme', dark ? 'dark' : 'light'); } catch {} }, [dark]);
  return <Button variant="ghost" size="icon" onClick={() => setDark(!dark)} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}>{dark ? <Sun /> : <Moon />}</Button>;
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
  if (ent.isPro) return <span className="inline-flex h-7 items-center gap-1.5 rounded-full border border-sign/20 bg-sign-soft px-2.5 text-xs font-medium text-sign"><span className="size-1.5 rounded-full bg-sign" aria-hidden />{ent.tier === 'business' ? 'Business' : 'Pro'} · unlimited</span>;
  const used = ent.usedToday, lim = ent.dailyLimit || 3, out = !ent.remainingToday;
  return <Link to="/app/usage" className={cn('flex h-7 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-2.5 text-xs font-medium shadow-xs transition-colors', out ? 'border-amber/30 bg-amber-soft text-amber' : 'border-line bg-surface text-ink hover:border-line-strong')} data-testid="usage-pill"
    aria-label={`${ent.remainingToday} of ${lim} free leads left today`}>
    <span className="flex gap-[3px]" aria-hidden>{Array.from({ length: lim }, (_, i) => <span key={i} className={cn('size-[7px] rounded-full', i < used ? (out ? 'bg-amber' : 'bg-line-strong') : 'bg-sign')} />)}</span>
    <span className="sm:hidden">{ent.remainingToday}/{lim} free left</span><span className="hidden sm:inline">{ent.remainingToday} of {lim} free leads left</span>
  </Link>;
}

/** The daily-limit state: never dismissible, always links straight to pricing/checkout. */
export function LimitReached({ ent, compact }: { ent: Entitlement; compact?: boolean }) {
  return <div role="status" data-testid="limit-reached" className={cn('relative overflow-hidden rounded-xl border border-amber/30 bg-surface text-ink shadow-card', compact ? 'p-4' : 'p-5')}>
    <div className="absolute inset-y-0 left-0 w-1 bg-amber" aria-hidden />
    <div className="flex gap-3.5">
      <div className="hidden size-9 shrink-0 items-center justify-center rounded-lg bg-amber-soft text-amber sm:flex" aria-hidden><Gauge className="size-[18px]" /></div>
      <div className="min-w-0">
        <p className="text-[14.5px] font-semibold">You've used all {ent.dailyLimit} free leads for today.</p>
        <p className="mt-1 max-w-[62ch] text-[13px] leading-relaxed text-muted">LeadFinder Pro gives you unlimited prospect access for {ent.priceLabel}: unlimited leads, contact info, exports, pitches and saved lists. No credits, no per-lead charges. Your free leads reset in {untilText(ent.resetsAt)}.</p>
        <div className="mt-3.5 flex flex-wrap items-center gap-3">
          <UpgradeLink source="limit_state" variant="amber">Upgrade to Pro for {ent.priceLabel}</UpgradeLink>
          <span className="text-xs text-faint">You can keep browsing search results.</span>
        </div>
      </div>
    </div>
  </div>;
}

export function ProGate({ feature, children }: { feature: string; children?: React.ReactNode }) {
  return <div className="relative overflow-hidden rounded-xl border border-line bg-surface p-5 shadow-card" data-testid="pro-gate">
    <div className="pointer-events-none absolute -right-8 -top-10 size-40 rounded-full bg-sign/[.07] blur-2xl" aria-hidden />
    <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[.08em] text-sign"><Sparkles className="size-3.5" />Pro feature</div>
    <p className="mt-2 text-[15px] font-semibold">{feature} is part of LeadFinder Pro</p>
    <p className="mt-1 max-w-prose text-[13px] leading-relaxed text-muted">{children || 'Pro is $19.99/month for unlimited leads, contact details, CSV exports, pitches, search history and website analysis. No credits.'}</p>
    <UpgradeLink source={`gate_${feature.toLowerCase().replace(/\W+/g, '_')}`} className="mt-4">Upgrade to Pro</UpgradeLink>
  </div>;
}

const PUBLIC_NAV = [['/features', 'Features'], ['/demo', 'Demo'], ['/pricing', 'Pricing'], ['/faq', 'FAQ']];

export function PublicLayout() {
  const me = useMe();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const loc = useLocation();
  useEffect(() => setOpen(false), [loc.pathname]);
  useEffect(() => { const f = () => setScrolled(window.scrollY > 8); f(); window.addEventListener('scroll', f, { passive: true }); return () => window.removeEventListener('scroll', f); }, []);
  return <div className="flex min-h-dvh flex-col">
    <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-surface focus:px-3 focus:py-2">Skip to content</a>
    <header className={cn('sticky top-0 z-30 border-b transition-colors duration-200', scrolled || open ? 'border-line bg-paper/80 backdrop-blur-md' : 'border-transparent')}>
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-6 px-5">
        <Logo />
        <nav className="hidden items-center gap-1 text-[13.5px] md:flex" aria-label="Main">
          {PUBLIC_NAV.map(([to, l]) => <NavLink key={to} to={to} className={({ isActive }) => cn('rounded-md px-3 py-1.5 transition-colors hover:text-ink', isActive ? 'text-ink' : 'text-muted')}>{l}</NavLink>)}
        </nav>
        <div className="hidden items-center gap-1.5 md:flex">
          <ThemeToggle />
          {me.data?.user ? <Button asChild size="sm"><Link to="/app">Open app</Link></Button> : <>
            <Button asChild variant="ghost" size="sm"><Link to="/login">Log in</Link></Button>
            <Button asChild size="sm"><Link to="/register">Get 3 free leads</Link></Button></>}
        </div>
        <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Menu">{open ? <X /> : <MenuIcon />}</Button>
      </div>
      {open && <nav className="border-t border-line px-5 pb-4 pt-2 md:hidden" aria-label="Mobile">
        {PUBLIC_NAV.map(([to, l]) => <Link key={to} to={to} className="flex items-center justify-between border-b border-line py-3 text-[15px]">{l}<ChevronRight className="size-4 text-faint" /></Link>)}
        <div className="mt-4 flex gap-2">{me.data?.user ? <Button asChild className="flex-1"><Link to="/app">Open app</Link></Button> : <>
          <Button asChild variant="secondary" className="flex-1"><Link to="/login">Log in</Link></Button><Button asChild className="flex-1"><Link to="/register">Get 3 free leads</Link></Button></>}<ThemeToggle /></div>
      </nav>}
    </header>
    <main id="main" className="flex-1"><Outlet /></main>
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 pb-10 pt-12 text-[13px] sm:grid-cols-[2fr_1fr_1fr]">
        <div><Logo /><p className="mt-3 max-w-xs leading-relaxed text-muted">Real local businesses with a phone number and no website. Ready to call.</p>
          <p className="mt-4 text-xs text-faint">Business data © <a className="underline underline-offset-2 hover:text-ink" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>, ODbL.</p></div>
        <div className="flex flex-col gap-2.5"><p className="mb-1 text-xs font-medium text-ink">Product</p><Link to="/features" className="text-muted hover:text-ink">Features</Link><Link to="/pricing" className="text-muted hover:text-ink">Pricing</Link><Link to="/demo" className="text-muted hover:text-ink">Interactive demo</Link><Link to="/contact" className="text-muted hover:text-ink">Contact & support</Link></div>
        <div className="flex flex-col gap-2.5"><p className="mb-1 text-xs font-medium text-ink">Legal</p><Link to="/privacy" className="text-muted hover:text-ink">Privacy policy</Link><Link to="/terms" className="text-muted hover:text-ink">Terms of service</Link><Link to="/acceptable-use" className="text-muted hover:text-ink">Acceptable use</Link><Link to="/data-sources" className="text-muted hover:text-ink">Data sources & attribution</Link></div>
      </div>
      <div className="border-t border-line"><div className="mx-auto flex max-w-6xl justify-between px-5 py-4 text-xs text-faint"><span>© {new Date().getFullYear()} LeadFinder AI</span><span>Made for people who sell to local businesses</span></div></div>
    </footer>
  </div>;
}

type NavItem = [string, string, any];
const NAV_GROUPS: [string, NavItem[]][] = [
  ['Prospecting', [['/app', 'Dashboard', LayoutDashboard], ['/app/search', 'Find prospects', Search], ['/app/saved', 'Saved prospects', Bookmark], ['/app/lists', 'Lists', List]]],
  ['Outreach', [['/app/pipeline', 'Pipeline', Columns3], ['/app/pitches', 'Pitch generator', FileText]]],
  ['Records', [['/app/history', 'Search history', History], ['/app/exports', 'Exports', Download]]],
];
const ACCOUNT_NAV: NavItem[] = [['/app/usage', 'Plan & usage', Gauge], ['/app/billing', 'Subscription', CreditCard], ['/app/settings', 'Settings', Settings], ['/app/help', 'Help center', HelpCircle]];
const ALL_NAV = [...NAV_GROUPS.flatMap((g) => g[1]), ...ACCOUNT_NAV, ['/admin', 'Admin', Shield] as NavItem];

const navCls = ({ isActive }: { isActive: boolean }) => cn('group flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[13px] transition-colors',
  isActive ? 'bg-surface font-medium text-ink shadow-[0_0_0_1px_var(--color-line),0_1px_2px_rgba(17,18,20,.05)]' : 'text-muted hover:bg-ink/[.04] hover:text-ink');

function SidebarPlan({ ent }: { ent: Entitlement }) {
  if (ent.isPro) return null;
  const lim = ent.dailyLimit || 3, used = ent.usedToday;
  return <div className="mx-3 mb-3 rounded-lg border border-line bg-surface p-3 shadow-xs">
    <div className="flex items-center justify-between text-xs"><span className="font-medium">Free plan</span><span className="font-mono tabular-nums text-muted">{used}/{lim}</span></div>
    <div className="mt-2 h-1 overflow-hidden rounded-full bg-line" aria-hidden><div className={cn('h-full rounded-full', used >= lim ? 'bg-amber' : 'bg-sign')} style={{ width: `${Math.min(100, (used / lim) * 100)}%` }} /></div>
    <p className="mt-2 text-[11.5px] leading-snug text-muted">Leads unlocked today. Unlimited on Pro.</p>
    <Link to="/pricing?returnTo=%2Fapp%2Fsearch" onClick={() => trackUpgrade('sidebar')} className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-ink hover:underline">See plans<ArrowUpRight className="size-3" /></Link>
  </div>;
}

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
  const user = me.data.user;
  const logout = async () => { await api('/auth/logout', { body: {} }); qc.clear(); nav('/'); };
  const current = [...ALL_NAV].sort((a, b) => b[0].length - a[0].length).find(([to]) => loc.pathname === to || (to !== '/app' && loc.pathname.startsWith(to + '/')) || loc.pathname === to);
  const side = <div className="flex h-full flex-col">
    <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-4 pt-2" aria-label="App">
      {NAV_GROUPS.map(([g, items]) => <div key={g}>
        <p className="mb-1 px-2.5 text-[11px] font-medium text-faint">{g}</p>
        <div className="space-y-px">{items.map(([to, l, I]) => <NavLink key={to} to={to} end={to === '/app'} className={navCls}><I className="size-4 shrink-0 opacity-80" />{l}</NavLink>)}</div>
      </div>)}
      <div>
        <p className="mb-1 px-2.5 text-[11px] font-medium text-faint">Account</p>
        <div className="space-y-px">{ACCOUNT_NAV.map(([to, l, I]) => <NavLink key={to} to={to} className={navCls}><I className="size-4 shrink-0 opacity-80" />{l}</NavLink>)}
          {user.role === 'admin' && <NavLink to="/admin" className={navCls}><Shield className="size-4 shrink-0 opacity-80" />Admin</NavLink>}</div>
      </div>
    </nav>
    <SidebarPlan ent={ent} />
  </div>;
  const initial = (user.email[0] || '?').toUpperCase();
  return <div className="min-h-dvh lg:grid lg:grid-cols-[240px_1fr]">
    <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-surface focus:px-3 focus:py-2">Skip to content</a>
    <aside className="hidden border-r border-line bg-sunken/60 lg:block"><div className="sticky top-0 flex h-dvh flex-col"><div className="flex h-14 shrink-0 items-center px-5"><Logo /></div>{side}</div></aside>
    {open && <div className="fixed inset-0 z-40 lg:hidden"><div data-overlay data-state="open" className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={() => setOpen(false)} /><aside className="absolute inset-y-0 left-0 flex w-72 flex-col bg-paper shadow-pop"><div className="flex h-14 shrink-0 items-center justify-between px-5"><Logo /><Button variant="ghost" size="icon" onClick={() => setOpen(false)} aria-label="Close menu"><X /></Button></div>{side}</aside></div>}
    <div className="min-w-0">
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-line bg-paper/80 px-3 backdrop-blur-md sm:px-6">
        <div className="flex min-w-0 items-center gap-1.5">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><MenuIcon /></Button>
          <div className="hidden min-w-0 items-center gap-1.5 text-[13px] sm:flex" aria-hidden><span className="text-faint">Workspace</span><ChevronRight className="size-3.5 text-faint" /><span className="truncate font-medium">{current?.[1] || 'LeadFinder'}</span></div>
        </div>
        <div className="flex min-w-0 flex-1 items-center justify-end gap-1.5 sm:gap-2">
          <UsagePill ent={ent} />
          {!ent.isPro && <UpgradeLink source="topbar" size="sm" className="hidden sm:inline-flex">Upgrade · {ent.priceLabel.replace('/month', '/mo')}</UpgradeLink>}
          <ThemeToggle />
          <Menu><MenuTrigger asChild><button className="flex h-8 items-center gap-2 rounded-md px-1 text-[13px] text-muted transition-colors hover:bg-ink/[.05] hover:text-ink sm:px-1.5" aria-label="Account menu">
            <span className="flex size-6 items-center justify-center rounded-full bg-gradient-to-br from-violet/80 to-sign/80 text-[11px] font-semibold text-white">{initial}</span>
            <span className="hidden max-w-40 truncate xl:inline">{user.email}</span></button></MenuTrigger>
            <MenuContent><div className="px-2 py-1.5 text-xs text-muted"><div className="truncate font-medium text-ink">{user.email}</div>{ent.isPro ? (ent.tier === 'business' ? 'Business plan' : 'Pro plan') : 'Free plan'}</div><MenuSeparator />
              <MenuItem onSelect={() => nav('/app/settings')}><Settings className="size-4" />Settings</MenuItem><MenuItem onSelect={() => nav('/app/billing')}><CreditCard className="size-4" />Subscription</MenuItem>
              {user.role === 'admin' && <MenuItem onSelect={() => nav('/admin')}><BarChart3 className="size-4" />Admin</MenuItem>}<MenuSeparator /><MenuItem onSelect={logout}><LogOut className="size-4" />Log out</MenuItem></MenuContent></Menu>
        </div>
      </header>
      {!user.emailVerified && <VerifyBanner />}
      {ent.state === 'past_due' && <div className="border-b border-amber/30 bg-amber-soft px-6 py-2 text-[13px]">Your last Pro payment failed, so your account is on the free plan for now. <Link to="/app/billing" className="font-medium underline">Update billing</Link></div>}
      <main id="main" className="mx-auto max-w-[1360px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8"><Outlet /></main>
    </div>
  </div>;
}

function VerifyBanner() {
  const [sent, setSent] = useState(false);
  return <div className="flex items-center gap-2 border-b border-line bg-surface px-4 py-2 text-[13px] text-muted sm:px-6"><span className="size-1.5 shrink-0 rounded-full bg-violet" aria-hidden /><span>Please confirm your email address. {sent ? 'Verification email sent.' : <button className="font-medium text-ink underline underline-offset-2" onClick={() => api('/auth/resend-verification', { body: {} }).then(() => setSent(true))}>Resend link</button>}</span></div>;
}

export function PageHeader({ title, description, actions }: { title: string; description?: React.ReactNode; actions?: React.ReactNode }) {
  return <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-[22px] font-semibold tracking-[-0.025em]">{title}</h1>{description && <p className="mt-1 max-w-[68ch] text-[13.5px] text-muted">{description}</p>}</div>{actions && <div className="flex flex-wrap gap-2">{actions}</div>}</div>;
}
