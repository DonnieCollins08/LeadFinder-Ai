import { Link } from 'react-router';
import { useMeta } from '@/lib/session';

function Doc({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return <article className="prose-legal mx-auto max-w-3xl px-5 py-14">
    <h1 className="text-4xl font-bold tracking-tight">{title}</h1>
    <p className="mt-2 text-sm text-muted">Last updated {updated}</p>
    {children}
  </article>;
}

export function PrivacyPage() {
  return <Doc title="Privacy policy" updated="December 13, 2026">
    <h2>What we collect about you</h2><ul><li>Account data: email address, password hash (never the password itself), timezone, optional name and business name.</li><li>Usage data: searches you run, leads you unlock, prospects you save, notes and pitches you create. This is stored to provide the service and is visible only to you.</li><li>Billing data: handled by Stripe. We store your Stripe customer ID, subscription status and invoice amounts. We never receive or store card numbers.</li><li>Security data: a one-way hash of your IP address for abuse prevention, and failed-login events.</li></ul>
    <h2>Business data in the product</h2><p>Business listings come from openly licensed sources (mainly OpenStreetMap) and public business websites. We collect public business contact information only (business phone, business email, website, address), not personal or private contact records. Business owners can request correction or removal at any time through our <Link to="/contact">contact page</Link>.</p>
    <h2>How we use data</h2><p>To run the service, enforce plan limits, process payments, prevent abuse and improve the product. We do not sell personal information. We do not use your CRM notes to train AI models.</p>
    <h2>Processors</h2><p>Hosting and database providers, Stripe (payments), an email delivery provider, and, only if enabled by the operator, an AI provider that receives pitch drafts (never your account details).</p>
    <h2>Retention and deletion</h2><p>Delete your account anytime from Settings. CRM data, notes and history are deleted immediately; billing records are kept as required by tax law, in anonymized form.</p>
    <h2>Your rights</h2><p>Depending on where you live (for example California under the CCPA/CPRA), you may request access, correction, deletion or a copy of your data. Use the <Link to="/contact">contact page</Link> with topic "Privacy request".</p>
    <h2>Cookies</h2><p>We use one essential, httpOnly session cookie to keep you signed in, and local storage for your light/dark theme preference. No advertising trackers.</p>
  </Doc>;
}

export function TermsPage() {
  return <Doc title="Terms of service" updated="December 13, 2026">
    <h2>Acceptance of these terms</h2><p>By accessing or using LeadFinder AI in any way, including browsing the site, creating an account or using any lead, you agree to these Terms, our <Link to="/acceptable-use">Acceptable Use Policy</Link> and our <Link to="/privacy">Privacy Policy</Link>. If you do not agree, do not use the service. Continued use after we update these Terms means you accept the updated Terms.</p>
    <h2>The service</h2><p>LeadFinder AI helps you find businesses that may benefit from your services. It identifies prospects; you are responsible for contacting, pitching and closing them, and for doing so lawfully.</p>
    <h2>Plans and billing</h2><ul><li>Free plan: 3 lead unlocks per calendar day in your account timezone. It is not a trial and never converts to a paid plan automatically.</li><li>Pro: $19.99 USD per month, billed in advance through Stripe, renewing monthly until canceled. Unlimited prospect access for normal, human use, subject to the <Link to="/acceptable-use">Acceptable Use Policy</Link>.</li><li>Business: $29.99 USD per month. Everything in Pro plus hourly website re-checks and priority support with a 1-business-day reply target (a goal, not a guarantee).</li><li>Plan changes made through Stripe are prorated by Stripe.</li><li>Cancel anytime; access continues until the end of the paid period. Fees are non-refundable except where required by law.</li><li>Failed payments may move your account to the free plan until resolved.</li></ul>
    <h2>Data accuracy</h2><p>Business data comes from third-party and community sources and may be incomplete or out of date. We show sources and verification dates but do not guarantee accuracy. Opportunity scores describe available evidence, not a likelihood that a business will buy.</p>
    <h2>No guarantee of sales or results</h2><p>We do not guarantee that you will make any sales, win any clients, earn any income or get any particular response from the businesses you contact. Results depend on you, your offer and factors outside our control.</p>
    <h2>Website reports are not guaranteed</h2><p>Statements such as "no website found", "social media only", "website unavailable" or any other website check result reflect only what our automated checks could find at the time of the check. A business may still have a website, social profile or online presence we did not find, or may have created one since. We do not guarantee the accuracy, completeness or timeliness of any website report, score or lead information.</p>
    <h2>Your obligations</h2><p>Comply with applicable laws including CAN-SPAM, the TCPA, the Telemarketing Sales Rule and the National Do Not Call Registry, and state equivalents. Honor opt-out requests. Don't resell or republish the database.</p>
    <h2>Data licensing</h2><p>Portions of the data are © OpenStreetMap contributors and available under the Open Database License (ODbL). See <Link to="/data-sources">Data sources</Link>.</p>
    <h2>Liability</h2><p>The service is provided "as is". To the extent permitted by law, our total liability is limited to the fees you paid in the 3 months before the claim.</p>
    <h2>Changes</h2><p>We'll give at least 30 days' notice of price changes for existing subscribers.</p>
  </Doc>;
}

export function AcceptableUsePage() {
  return <Doc title="Acceptable use policy" updated="December 13, 2026">
    <p>Pro has no monthly search or lead limits. To keep the service fast and fair for everyone, we apply the safeguards below. They only affect automated or abusive traffic.</p>
    <h2>Fair-use safeguards (published, not hidden limits)</h2><ul><li>Bursts above roughly 40 searches, 150 lead views or 30 unlocks per minute are briefly slowed down with a clear message.</li><li>At most 6 requests at once per account.</li><li>At most 5 signed-in devices per account.</li></ul>
    <h2>Not allowed</h2><ul><li>Scraping, bots or automated bulk extraction of the database.</li><li>Sharing one account between multiple people or reselling access.</li><li>Sending spam, robocalls or unsolicited texts in violation of law, or contacting businesses that have opted out.</li><li>Harassment, discrimination or collecting personal data about individuals.</li><li>Attempting to bypass plan limits or security controls.</li></ul>
    <h2>Enforcement</h2><p>We may slow, suspend or terminate accounts that violate this policy. We log abuse signals with minimal data (hashed IP, account, event type).</p>
  </Doc>;
}

export function DataSourcesPage() {
  const meta = useMeta();
  return <Doc title="Data sources & attribution" updated="December 13, 2026">
    <h2>OpenStreetMap</h2><p>Business listings are derived from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> data, © OpenStreetMap contributors, made available under the <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noreferrer">Open Database License (ODbL) 1.0</a>. We obtain regional extracts from Geofabrik's download service and process them ourselves. We don't depend on public Overpass or geocoding servers for production searches.</p>
    <p>As required by the ODbL, the derived business database (the OpenStreetMap-based records, normalized) is available on request under the ODbL. Contact us to receive a copy.</p>
    <h2>Website checks</h2><p>For businesses with a listed website, our crawler (user agent "LeadFinderBot") fetches the public homepage and a handful of links, respects robots.txt, uses timeouts and size limits, and never logs in or submits forms.</p>
    <h2>What we don't use</h2><p>We don't scrape Google Maps, Yelp or other directories whose terms prohibit it. We never generate or guess businesses, phone numbers or email addresses.</p>
    <h2>Current coverage</h2>{meta.data?.coverage.length ? <ul>{meta.data.coverage.map((c) => <li key={c.state}>{c.state}: {c.businesses.toLocaleString()} businesses{c.last_import ? `, last imported ${new Date(c.last_import).toLocaleDateString()}` : ''}</li>)}</ul> : <p>No regions imported yet.</p>}
    <h2>Corrections and removal</h2><p>Business owners can request a correction or removal through the <Link to="/contact">contact page</Link>. Corrected fields are locked so future imports don't overwrite them.</p>
    <h2>Crawler opt-out</h2><p>Add <code>User-agent: LeadFinderBot</code> / <code>Disallow: /</code> to your robots.txt.</p>
  </Doc>;
}
