import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './api';

export type Entitlement = {
  state: 'anonymous' | 'free_available' | 'free_exhausted' | 'pro' | 'past_due' | 'canceled' | 'admin';
  plan: 'none' | 'free' | 'pro'; tier: 'free' | 'pro' | 'business'; isPro: boolean; isBusiness: boolean; isAdmin: boolean; dailyLimit: number | null; usedToday: number; remainingToday: number | null;
  periodDate: string | null; timezone: string; resetsAt: string | null; upgradeUrl: string; priceLabel: string;
  subscription: null | { status: string; provider: string; currentPeriodEnd: string | null; cancelAtPeriodEnd: boolean };
};
export type Me = { user: null | { id: string; email: string; role: string; timezone: string; emailVerified: boolean; createdAt: string; profile: any }; entitlement: Entitlement; authProvider: string };

export function useMe() {
  return useQuery({ queryKey: ['me'], queryFn: () => api<Me>('/auth/me'), staleTime: 15_000 });
}
export function useRefreshMe() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ['me'] });
}
export type Meta = { appName: string; price: string; plans: { pro: { label: string; cents: number }; business: { label: string; cents: number } }; freeDailyLeads: number; categories: { slug: string; name: string; group_name: string }[]; coverage: { state: string; businesses: number; last_import: string | null }[];
  services: { slug: string; name: string }[]; opportunities: { code: string; label: string }[]; websiteStatuses: { code: string; label: string }[]; authProvider: string; supabase: null | { url: string; anonKey: string } };
export function useMeta() {
  return useQuery({ queryKey: ['meta'], queryFn: () => api<Meta>('/meta'), staleTime: 5 * 60_000 });
}
export function trackUpgrade(source: string) { api('/billing/upgrade-click', { body: { source } }).catch(() => {}); }

/** Honest coverage wording, derived from what has actually been imported. */
export function coverageText(meta?: Meta, short = false) {
  const n = meta?.coverage.length || 0;
  if (n >= 51) return short ? 'all 50 states + DC' : 'every US state and Washington, DC';
  if (n === 0) return short ? 'no regions yet' : 'no regions yet (data import pending)';
  if (n <= 3) return meta!.coverage.map((c) => c.state).join(', ');
  if (n >= 30) return short ? `${n} states, most of the US` : `${n} US states, covering most of the country`;
  return `${n} US states`;
}
