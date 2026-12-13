export const STATUS_LABELS: Record<string, string> = {
  new: 'New prospect', not_contacted: 'Not contacted', contacted: 'Contacted', no_answer: 'No answer', follow_up: 'Follow-up needed',
  interested: 'Interested', meeting: 'Meeting scheduled', proposal: 'Proposal sent', closed_won: 'Closed sale', not_interested: 'Not interested', do_not_contact: 'Do not contact',
};
export const STATUSES = Object.keys(STATUS_LABELS);
export const WEBSITE_LABELS: Record<string, string> = {
  verified: 'Website verified', no_website_found: 'No website found', unavailable: 'Website unavailable', social_only: 'Social media only', unknown: 'Status unknown', conflicting: 'Conflicting info',
};
export const money = (cents: number | null | undefined) => cents == null ? '—' : (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: cents % 100 ? 2 : 0 });
export const date = (d: string | Date | null | undefined) => d ? new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—';
export const dateTime = (d: string | Date | null | undefined) => d ? new Date(d).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—';
export function relative(d: string | Date | null | undefined) {
  if (!d) return 'Unverified';
  const days = Math.round((Date.now() - new Date(d).getTime()) / 864e5);
  if (days < 1) return 'Today'; if (days < 30) return `${days}d ago`; if (days < 365) return `${Math.round(days / 30)}mo ago`; return `${Math.round(days / 365)}y ago`;
}
export function untilText(iso: string | null) {
  if (!iso) return '';
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return 'now';
  const h = Math.floor(ms / 3.6e6), m = Math.floor((ms % 3.6e6) / 6e4);
  return h ? `${h}h ${m}m` : `${m}m`;
}
import { twMerge } from 'tailwind-merge';
export const cn = (...c: (string | false | null | undefined)[]) => twMerge(c.filter(Boolean).join(' '));
export function mapsUrl(b: { lat?: number; lon?: number; name: string; address?: any }) {
  const q = b.lat != null ? `${b.lat},${b.lon}` : encodeURIComponent(b.name);
  return `https://www.openstreetmap.org/?mlat=${b.lat}&mlon=${b.lon}#map=18/${b.lat}/${b.lon}`.replace(/mlat=undefined.*/, `search?query=${q}`);
}
