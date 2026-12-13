import { StrictMode, Suspense, lazy, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes, useLocation, Link } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import './index.css';
import { AppLayout, PublicLayout } from '@/components/shell';
import { Home, PricingPage, FaqPage, FeaturesPage, DemoPage, ContactPage } from '@/pages/public/Marketing';
import { LoginPage, RegisterPage, ForgotPage, ResetPage, VerifyPage, TestCheckoutPage, BillingSuccessPage } from '@/pages/public/Auth';
import { PrivacyPage, TermsPage, AcceptableUsePage, DataSourcesPage } from '@/pages/public/Legal';
import Dashboard from '@/pages/app/Dashboard';
import SearchPage from '@/pages/app/Search';
import { SavedPage, ProspectPage, ListsPage, PipelinePage } from '@/pages/app/Crm';
import { LeadPage, PitchesPage, HistoryPage, ExportsPage, BillingPage, UsagePage, SettingsPage, HelpPage } from '@/pages/app/Other';
import { Skeleton } from '@/components/ui';

const AdminPage = lazy(() => import('@/pages/admin/Admin'));
const qc = new QueryClient({ defaultOptions: { queries: { retry: (n, e: any) => n < 2 && (!e?.status || e.status >= 500), refetchOnWindowFocus: false } } });

const TITLES: Record<string, string> = { '/': 'Find local businesses that need what you sell', '/pricing': 'Pricing', '/features': 'Features', '/demo': 'Interactive demo', '/faq': 'FAQ', '/contact': 'Contact & support', '/login': 'Log in', '/register': 'Get 3 free leads', '/app': 'Dashboard', '/app/search': 'Find prospects' };
function TitleSync() {
  const { pathname } = useLocation();
  useEffect(() => { document.title = `${TITLES[pathname] || pathname.split('/').pop()?.replace(/-/g, ' ').replace(/^\w/, (c) => c.toUpperCase()) || 'LeadFinder AI'} · LeadFinder AI`; window.scrollTo(0, 0); }, [pathname]);
  return null;
}
function NotFound() { return <div className="mx-auto max-w-xl px-5 py-20"><h1 className="text-3xl font-bold">Page not found</h1><p className="mt-2 text-muted">That link doesn't go anywhere.</p><Link to="/" className="mt-6 inline-block text-sign underline">Go to the homepage</Link></div>; }

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={qc}>
      <BrowserRouter>
        <TitleSync />
        <Suspense fallback={<div className="p-8"><Skeleton className="h-8 w-48" /></div>}>
          <Routes>
            <Route element={<PublicLayout />}>
              <Route index element={<Home />} /><Route path="features" element={<FeaturesPage />} /><Route path="demo" element={<DemoPage />} /><Route path="pricing" element={<PricingPage />} />
              <Route path="faq" element={<FaqPage />} /><Route path="contact" element={<ContactPage />} /><Route path="login" element={<LoginPage />} /><Route path="register" element={<RegisterPage />} />
              <Route path="forgot-password" element={<ForgotPage />} /><Route path="reset-password" element={<ResetPage />} /><Route path="verify-email" element={<VerifyPage />} />
              <Route path="privacy" element={<PrivacyPage />} /><Route path="terms" element={<TermsPage />} /><Route path="acceptable-use" element={<AcceptableUsePage />} /><Route path="data-sources" element={<DataSourcesPage />} />
              <Route path="checkout/test/:id" element={<TestCheckoutPage />} /><Route path="billing/success" element={<BillingSuccessPage />} />
              <Route path="*" element={<NotFound />} />
            </Route>
            <Route path="app" element={<AppLayout />}>
              <Route index element={<Dashboard />} /><Route path="search" element={<SearchPage />} /><Route path="leads/:id" element={<LeadPage />} />
              <Route path="saved" element={<SavedPage />} /><Route path="saved/:id" element={<ProspectPage />} /><Route path="lists" element={<ListsPage />} /><Route path="pipeline" element={<PipelinePage />} />
              <Route path="pitches" element={<PitchesPage />} /><Route path="history" element={<HistoryPage />} /><Route path="exports" element={<ExportsPage />} />
              <Route path="billing" element={<BillingPage />} /><Route path="usage" element={<UsagePage />} /><Route path="settings" element={<SettingsPage />} /><Route path="help" element={<HelpPage />} />
              <Route path="*" element={<NotFound />} />
            </Route>
            <Route path="admin" element={<AppLayout />}><Route index element={<AdminPage />} /></Route>
          </Routes>
        </Suspense>
        <Toaster position="bottom-right" richColors closeButton visibleToasts={2} duration={3000} />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
