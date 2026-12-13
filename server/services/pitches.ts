// Rule-based pitch generation. Uses only verified facts about the prospect; never
// invents statistics, promises, relationships or claims. Optional AI rewrite is opt-in.
import { z } from 'zod';
import { config } from '../config';

export const PITCH_KINDS = ['cold_call', 'cold_email', 'follow_up', 'voicemail', 'direct_message', 'objections', 'proposal'] as const;
export const pitchInputSchema = z.object({
  kind: z.enum(PITCH_KINDS),
  tone: z.enum(['friendly', 'professional', 'direct']).default('friendly'),
  senderName: z.string().trim().max(80).optional().default(''),
  senderBusiness: z.string().trim().max(120).optional().default(''),
  service: z.string().trim().max(120).optional().default(''),
  pricing: z.string().trim().max(120).optional().default(''),
  offer: z.string().trim().max(240).optional().default(''),
  sellingPoints: z.string().trim().max(600).optional().default(''),
  useAi: z.boolean().optional().default(false),
});
export type PitchInput = z.infer<typeof pitchInputSchema>;

type Prospect = { name: string; categoryName: string | null; category: string | null; city: string | null; state: string | null;
  opportunityDetails: { code: string; label: string; detail?: string; kind: string }[]; suggestion: { service: string; approach?: string } | null };

const WHY: Record<string, (p: Prospect) => string> = {
  no_website_found: (p) => `customers looking up ${p.name} online may not find a site with your hours, services and phone number`,
  no_website_listed: (p) => `I couldn't find a website listed for ${p.name}, which can make it harder for new customers to find your details online`,
  social_only: () => `you have a social media presence but I couldn't find a standalone website, which some customers expect when comparing options`,
  website_unavailable: () => `the website listed for your business didn't load when I checked it`,
  poor_mobile: () => `your website doesn't appear to be set up for phone screens, and many people search on their phones`,
  no_https: () => `your website doesn't load securely over HTTPS, so some browsers show a "Not secure" warning`,
  slow_site: () => `your homepage took a while to load when I checked it`,
  missing_contact_on_site: () => `I couldn't spot a phone number or email on your homepage`,
  no_online_booking: () => `I didn't see a way to book an appointment online from your homepage`,
  no_online_ordering: () => `I didn't see a way to order online from your homepage`,
  weak_seo: () => `your homepage is missing a few basics search engines use, like a page description`,
  broken_links: () => `a few links on your site appear to be broken`,
  limited_digital_presence: () => `I couldn't find much about your business online beyond basic listing details`,
  recently_opened: () => `it looks like you opened recently, which is usually when getting found matters most`,
  no_social_found: () => `I couldn't find social media profiles linked from your website`,
};

const CATEGORY_CONTEXT: Record<string, string> = {
  towing: 'Drivers who need a tow are usually searching on a phone, often in a hurry, so being able to find a number and tap to call quickly matters.',
  restaurant: 'Diners often check a menu and hours online before choosing where to eat.',
  cafe: 'People often check hours and location online before stopping in.',
  fast_food: 'Customers often look for hours and ordering options online.',
  bar: 'People often check hours, events and menus online before going out.',
  salon: 'Many clients like to see services and book without calling.',
  barbershop: 'Many clients like to check availability and book without calling.',
  dentist: 'New patients often compare practices online and look for easy ways to request an appointment.',
  medical: 'New patients often look up services and contact details online.',
  auto_repair: 'Drivers often search for a nearby shop and want to call or request service quickly.',
  plumber: 'People with an urgent plumbing problem usually search on a phone and call the first business that looks reliable.',
  electrician: 'Homeowners and businesses often search online and compare a few electricians before calling.',
  roofer: 'Homeowners often research roofers online before requesting an estimate.',
  construction: 'Clients often look at past projects online before reaching out.',
  landscaping: 'Property owners often compare landscapers online before asking for a quote.',
  gym: 'Prospective members usually check classes, hours and pricing online first.',
};

function gaps(p: Prospect) { return p.opportunityDetails.filter((o) => o.kind === 'gap'); }
function reason(p: Prospect) {
  const g = gaps(p).map((o) => WHY[o.code]?.(p)).filter(Boolean);
  return g.length ? g.slice(0, 2).join(', and ') : `there may be room to strengthen how ${p.name} shows up online`;
}
function greet(tone: string) { return tone === 'professional' ? 'Hello' : tone === 'direct' ? 'Hi' : 'Hi there'; }
function svc(i: PitchInput, p: Prospect) { return i.service || p.suggestion?.service || 'my services'; }
function me(i: PitchInput) { return [i.senderName, i.senderBusiness && `with ${i.senderBusiness}`].filter(Boolean).join(' ') || '[your name]'; }
function offerLine(i: PitchInput) {
  const parts = [i.offer, i.pricing && `Pricing: ${i.pricing}.`].filter(Boolean);
  return parts.length ? parts.join(' ') : '';
}
function points(i: PitchInput) { return i.sellingPoints ? i.sellingPoints.split(/\n|;/).map((s) => s.trim()).filter(Boolean) : []; }

export function generatePitch(p: Prospect, i: PitchInput): string {
  const ctx = (p.category && CATEGORY_CONTEXT[p.category]) || '';
  const where = [p.city, p.state].filter(Boolean).join(', ');
  const s = svc(i, p);
  const pts = points(i);
  switch (i.kind) {
    case 'cold_call':
      return [
        `OPENER`, `${greet(i.tone)}, is this ${p.name}? This is ${me(i)}. I'll be brief. Do you have 30 seconds?`, '',
        `REASON FOR CALLING`, `I help local businesses${where ? ` around ${where}` : ''} with ${s}. I was looking at ${p.name} and noticed ${reason(p)}.`,
        ctx && `${ctx}`, '',
        `OFFER`, offerLine(i) || `I'd like to show you what that could look like for ${p.name}. No obligation.`, ...pts.map((x) => `• ${x}`), '',
        `ASK`, `Would you be open to a quick 10-minute conversation this week to see if it's a fit?`, '',
        `IF NOT NOW`, `No problem. Is there a better time, or someone else who handles this?`,
      ].filter((x) => x !== '' || true).filter((x, idx, arr) => !(x === '' && arr[idx - 1] === '')).join('\n');
    case 'cold_email':
      return [
        `Subject: Quick idea for ${p.name}`, '',
        `${greet(i.tone)},`, '',
        `I'm ${me(i)}. I help businesses${where ? ` in ${where}` : ''} with ${s}.`, '',
        `While looking at ${p.name}, I noticed ${reason(p)}.${ctx ? ' ' + ctx : ''}`, '',
        offerLine(i) || `I'd be glad to put together a short, no-obligation suggestion for ${p.name}.`,
        ...(pts.length ? ['', ...pts.map((x) => `• ${x}`)] : []), '',
        `Would a quick call this week make sense?`, '',
        `Thanks,`, i.senderName || '[your name]', i.senderBusiness || '',
        '', `If you'd prefer not to hear from me again, just reply and let me know.`,
      ].join('\n').replace(/\n{3,}/g, '\n\n');
    case 'follow_up':
      return [`${greet(i.tone)}, it's ${me(i)} following up on my earlier note about ${s} for ${p.name}.`, '',
        `To recap: I noticed ${reason(p)}. ${offerLine(i)}`.trim(), '', `Is this worth a short conversation, or should I close the loop for now?`].join('\n');
    case 'voicemail':
      return `${greet(i.tone)}, this message is for ${p.name}. This is ${me(i)}. I help local businesses with ${s}, and I noticed ${reason(p)}. ${offerLine(i) || "I'd love to share a quick idea."} You can reach me at [your phone number]. Again, that's ${i.senderName || '[your name]'} at [your phone number]. Thanks!`;
    case 'direct_message':
      return `${greet(i.tone)}! I'm ${me(i)}. I noticed ${reason(p)}. I help businesses with ${s}. ${offerLine(i)} Open to a quick chat?`.replace(/\s+/g, ' ').trim();
    case 'objections':
      return [
        `"We're not interested."`, `Understood. Can I ask whether that's because ${s} isn't a priority right now, or because you already have someone handling it? If timing is the issue, I'm happy to follow up later.`, '',
        `"We get enough business already."`, `That's great to hear. Many owners I talk to want to keep the leads they already get and make it easier for them to reach out. I noticed ${reason(p)}. Would it help to keep that from costing you any calls?`, '',
        `"How much does it cost?"`, i.pricing ? `My pricing is ${i.pricing}. I'd want to understand what you need first so I'm not quoting something you don't need.` : `It depends on what you need. I'd rather understand your situation before quoting a number.`, '',
        `"Send me some information."`, `Happy to. So I send something relevant: what matters most to you right now, more calls, fewer no-shows, or something else?`, '',
        `"We tried this before and it didn't work."`, `That's fair. What didn't work last time? I'd want to avoid repeating it.`,
      ].join('\n');
    case 'proposal':
      return [
        `PROPOSAL: ${s} for ${p.name}`, `Prepared by: ${me(i)}`, '',
        `1. What we observed`, ...gaps(p).map((g) => `• ${g.label}${g.detail ? `: ${g.detail}` : ''}`), gaps(p).length ? '' : '• (No specific gaps detected; discuss goals with the owner.)', '',
        `2. Recommended approach`, p.suggestion?.approach || `Discuss goals and current challenges, then agree on scope.`, '',
        `3. Scope`, i.offer || '[Describe deliverables]', ...pts.map((x) => `• ${x}`), '',
        `4. Investment`, i.pricing || '[Your pricing]', '',
        `5. Next steps`, `• Short call to confirm goals and scope`, `• Written quote and timeline`, `• Kick-off`, '',
        `Observations are based on public information collected on the date of this proposal and should be confirmed with the business owner.`,
      ].join('\n');
  }
}

/** Optional AI rewrite. The template output is always the factual source; the AI only rephrases. */
export async function aiRewrite(text: string, tone: string): Promise<string | null> {
  if (!config.aiApiKey || !config.aiProvider) return null;
  const instruction = `Rewrite this sales outreach draft in a ${tone} tone. Keep every factual statement exactly as stated. Do not add statistics, guarantees, results, testimonials, relationships or any new claims about the business. Keep placeholders in [brackets]. Return only the rewritten text.\n\n${text}`;
  if (config.aiProvider === 'anthropic') {
    const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': config.aiApiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: config.aiModel || 'claude-haiku-5-5', max_tokens: 1200, messages: [{ role: 'user', content: instruction }] }) });
    if (!r.ok) return null;
    const j: any = await r.json(); return j?.content?.[0]?.text || null;
  }
  const base = process.env.AI_BASE_URL || 'https://api.openai.com/v1';
  const r = await fetch(`${base}/chat/completions`, { method: 'POST', headers: { Authorization: `Bearer ${config.aiApiKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({ model: config.aiModel, messages: [{ role: 'user', content: instruction }] }) });
  if (!r.ok) return null;
  const j: any = await r.json(); return j?.choices?.[0]?.message?.content || null;
}
