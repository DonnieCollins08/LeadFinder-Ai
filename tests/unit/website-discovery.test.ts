import { describe, expect, it } from 'vitest';
import { candidateDomains, pageMatches } from '../../server/services/website-discovery';

describe('website discovery', () => {
  it('guesses likely domains from the business name and city', () => {
    const d = candidateDomains("Joe's Towing & Recovery LLC", 'Toledo', 'OH');
    expect(d[0]).toBe('joestowingrecovery.com');
    expect(d).toContain('joestowingrecoverytoledo.com');
    expect(d).toContain('joestowingrecovery.net');
    expect(d.length).toBeLessThanOrEqual(10);
  });
  it('accepts a page only when it clearly belongs to the business', () => {
    const b = { name: "Joe's Towing", phone: '+14195550123', city: 'Toledo' };
    expect(pageMatches('<p>Call us: (419) 555-0123</p>', b)).toBe(true);
    expect(pageMatches('<h1>Joes Towing</h1><p>Serving Toledo since 1990</p>', b)).toBe(true);
    expect(pageMatches('<h1>Joes Towing</h1><p>Dallas, TX</p>', b)).toBe(false);
    expect(pageMatches('<h1>This domain is for sale!</h1> joes towing toledo', b)).toBe(false);
  });
});
