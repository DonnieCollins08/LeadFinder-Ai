import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './api';

export type Entitlement = {
  state: 'anonymous' | 'free_available' | 'free_exhausted' | 'pro' | 'past_due' | 'canceled' | 'admin';
  plan: 'none' | 'free' | 'pro'; isPro: boolean; isAdmin: boolean; dailyLimit: number | null; usedToday: number; remainingToday: number | null;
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
export type Meta = { appName: string; price: string; freeDailyLeads: number; categories: { slug: string; name: string; group_name: string }[]; coverage: { state: string; businesses: number; last_import: string | null }[];
  services: { slug: string; name: string }[]; opportunities: { code: string; label: string }[]; websiteStatuses: { code: string; label: string }[]; authProvider: string; supabase: null | { url: string; anonKey: string } };
export function useMeta() {
  return useQuery({ queryKey: ['meta'], queryFn: () => api<Meta>('/meta'), staleTime: 5 * 60_000 });
}
export function trackUpgrade(source: string) { api('/billing/upgrade-click', { body: { source } }).catch(() => {}); }
