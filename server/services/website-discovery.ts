// Free website discovery for businesses with no website listed: tries the web addresses a
// business would most likely use (name.com, namecity.com, name.net, ...) and only accepts a
// site when its homepage shows the business's own phone number, or its name plus its city.
// Parked/for-sale domains are rejected. No paid API needed.
import dns from 'node:dns/promises';
import { isPrivateIp, safeFetch } from './website-check';

const STOP = new Set(['the', 'llc', 'inc', 'co', 'corp', 'company', 'ltd', 'of', 'a', 'an', 'at', 'in', 'on']);
const PARKED = /(domain (is )?for sale|buy this domain|this domain (may be|is) for sale|parked (free|domain)|hugedomains|sedo\.com|dan\.com|afternic|godaddy\.com\/domainsearch|domain parking|related searches|this page is under construction)/i;

export function nameTokens(name: string): string[] {
  return name.toLowerCase().replace(/\(.*?\)/g, ' ').replace(/&/g, ' and ').replace(/['’]/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter((t) => t && !STOP.has(t));
}

/** Most likely web addresses for a business, best guesses first (at most `max`). */
export function candidateDomains(name: string, city?: string | null, state?: string | null, max = 10): string[] {
  const t = nameTokens(name);
  if (!t.length) return [];
  const noAnd = t.filter((x) => x !== 'and');
  const c = (city || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  const st = (state || '').toLowerCase();
  const bases = [...new Set([
    noAnd.join(''), t.join(''), noAnd.join('-'),
    c && noAnd.join('') + c, st && noAnd.join('') + st,
    noAnd.length > 2 ? noAnd.slice(0, 2).join('') : '',
  ].filter((b) => b && b.length >= 4 && b.length <= 40))];
  const out: string[] = [];
  for (const b of bases) out.push(`${b}.com`);
  for (const b of bases.slice(0, 2)) out.push(`${b}.net`, `${b}.biz`, `${b}.us`);
  return [...new Set(out)].slice(0, max);
}

async function resolvesPublic(host: string): Promise<boolean> {
  try {
    const addrs = await Promise.race([dns.resolve4(host), new Promise<string[]>((_, r) => setTimeout(() => r(new Error('dns_timeout')), 4000))]);
    return addrs.length > 0 && addrs.every((a) => !isPrivateIp(a));
  } catch { return false; }
}

/** True when the page clearly belongs to this business. */
export function pageMatches(html: string, b: { name: string; phone?: string | null; city?: string | null }): boolean {
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').toLowerCase();
  if (PARKED.test(text) && text.length < 20000) return false;
  const digits = (b.phone || '').replace(/\D/g, '').slice(-10);
  if (digits.length === 10 && text.replace(/\D/g, '').includes(digits)) return true;
  const toks = nameTokens(b.name).filter((x) => x !== 'and' && x.length > 2);
  const flat = text.replace(/[^a-z0-9 ]+/g, ' ');
  const nameHit = toks.length > 0 && toks.every((x) => flat.includes(x));
  const cityHit = !!b.city && flat.includes(b.city.toLowerCase());
  return nameHit && cityHit;
}

export async function discoverWebsite(b: { name: string; phone?: string | null; city?: string | null; state?: string | null }):
  Promise<{ url: string | null; tried: string[] }> {
  const tried = candidateDomains(b.name, b.city, b.state);
  const live = await Promise.all(tried.map(async (d) => ((await resolvesPublic(d)) ? d : null)));
  for (const d of live.filter(Boolean) as string[]) {
    for (const proto of ['https', 'http']) {
      try {
        const page = await safeFetch(`${proto}://${d}/`);
        if (page.status < 400 && pageMatches(page.html, b)) return { url: `${proto}://${d}/`, tried };
        break;
      } catch { /* try http next */ }
    }
  }
  return { url: null, tried };
}
