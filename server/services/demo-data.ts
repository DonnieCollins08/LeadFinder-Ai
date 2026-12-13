// FICTIONAL demo records for the public interactive demonstration. These businesses do not
// exist. Phone numbers use the reserved 555-01xx fictional range; domains use .example.
export type DemoBusiness = {
  id: string; name: string; category: string; categoryName: string; city: string; state: string; distanceMi: number;
  score: number; confidence: 'low' | 'medium' | 'high'; websiteStatus: string; phone: string | null; email: string | null; website: string | null;
  opportunities: { code: string; label: string; detail: string }[]; suggestion: string; fictional: true;
};
const o = (code: string, label: string, detail: string) => ({ code, label, detail });
export const DEMO_BUSINESSES: DemoBusiness[] = [
  { id: 'demo-1', name: 'Harbor Light Towing (Demo)', category: 'towing', categoryName: 'Towing companies', city: 'Sampleton', state: 'OH', distanceMi: 3.2, score: 92, confidence: 'high', websiteStatus: 'no_website_found', phone: '(555) 010-0101', email: null, website: null,
    opportunities: [o('no_website_found', 'No website found', 'No independent website found across checked sources.'), o('limited_digital_presence', 'Limited digital presence', 'Only a phone listing was found.')], suggestion: 'Website development: a mobile-friendly site with tap-to-call.', fictional: true },
  { id: 'demo-2', name: 'Maple & Main Diner (Demo)', category: 'restaurant', categoryName: 'Restaurants', city: 'Mocktown', state: 'TX', distanceMi: 1.1, score: 58, confidence: 'high', websiteStatus: 'verified', phone: '(555) 010-0102', email: 'hello@maplemain.example', website: 'https://maplemain.example',
    opportunities: [o('no_online_ordering', 'No online ordering found', 'No online ordering link on the homepage.'), o('poor_mobile', 'Not mobile-optimized', 'No mobile viewport configuration found.')], suggestion: 'Online ordering integration and a mobile-friendly menu.', fictional: true },
  { id: 'demo-3', name: 'Fern Street Barbers (Demo)', category: 'barbershop', categoryName: 'Barbershops', city: 'Exampleville', state: 'CA', distanceMi: 7.8, score: 71, confidence: 'medium', websiteStatus: 'social_only', phone: '(555) 010-0103', email: null, website: null,
    opportunities: [o('social_only', 'Social media only, no website', 'Only an Instagram profile was found.'), o('no_online_booking', 'No online booking found', 'No booking link found.')], suggestion: 'Simple website with online booking.', fictional: true },
  { id: 'demo-4', name: 'Brightwater Plumbing (Demo)', category: 'plumber', categoryName: 'Plumbers & HVAC', city: 'Testburg', state: 'FL', distanceMi: 12.4, score: 49, confidence: 'high', websiteStatus: 'verified', phone: '(555) 010-0104', email: null, website: 'http://brightwater.example',
    opportunities: [o('no_https', 'No HTTPS', 'Site does not load over HTTPS.'), o('slow_site', 'Slow-loading website', 'Homepage took 6.1s to load.'), o('weak_seo', 'Weak SEO basics', 'Missing meta description.')], suggestion: 'Website modernization: HTTPS, speed and SEO basics.', fictional: true },
  { id: 'demo-5', name: 'Northfield Dental Studio (Demo)', category: 'dentist', categoryName: 'Dentists', city: 'Demo Springs', state: 'AZ', distanceMi: 5.0, score: 33, confidence: 'high', websiteStatus: 'verified', phone: '(555) 010-0105', email: 'front@northfield.example', website: 'https://northfield.example',
    opportunities: [o('no_online_booking', 'No online booking found', 'No appointment request link found on the homepage.')], suggestion: 'Online appointment requests.', fictional: true },
  { id: 'demo-6', name: 'Cedar Ridge Roofing (Demo)', category: 'roofer', categoryName: 'Roofers', city: 'Placeholder Falls', state: 'NY', distanceMi: 18.9, score: 83, confidence: 'medium', websiteStatus: 'unavailable', phone: '(555) 010-0106', email: null, website: 'https://cedarridge.example',
    opportunities: [o('website_unavailable', 'Website appears unavailable', 'Listed website returned HTTP 503.')], suggestion: 'Restore or rebuild their website.', fictional: true },
];

export const DEMO_PLACES = [['OH', 'Sampleton, OH'], ['TX', 'Mocktown, TX'], ['CA', 'Exampleville, CA'], ['FL', 'Testburg, FL'], ['AZ', 'Demo Springs, AZ'], ['NY', 'Placeholder Falls, NY']] as const;
