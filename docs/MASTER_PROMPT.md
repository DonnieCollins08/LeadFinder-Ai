MASTER DEVELOPMENT PROMPT — LEADFINDER AI

Act as an entire senior software development team, including a SaaS architect, full-stack engineer, UI/UX designer, data engineer, cybersecurity specialist, QA tester and product manager.

Your objective is to independently build, test, refine and prepare for deployment a fully functional, commercially viable SaaS platform called LeadFinder AI (temporary name that must be easily configurable).

This must be a real, revenue-generating software product, not a mockup, landing page, prototype with fake functionality or demonstration.

Continue working autonomously through every development phase. Do not stop after creating the frontend. Make reasonable technical decisions independently and only request my involvement when credentials, permissions or external account configuration are absolutely necessary.

1. PRODUCT CONCEPT

Build a subscription-based business prospecting platform that allows freelancers, salespeople, marketing agencies, website developers and other service providers to discover businesses with identifiable opportunities.

The primary competitive advantage is unlimited prospect searching for an affordable monthly subscription, supported by a useful free plan that lets prospective customers experience the product before subscribing.

Instead of providing generic business contact lists, the software should help users understand what services they could potentially sell to each business.

The software identifies prospects. Customers are responsible for contacting, pitching and closing those prospects themselves.

2. BUSINESS MODEL

Implement two plans:

Free Plan — $0 per month

Includes:

* Three free prospect leads per calendar day.
* Access to the core prospect search experience.
* Basic business information for each unlocked lead.
* Basic opportunity information.
* Limited access to prospect details until the daily allowance is reached.
* Clear visibility into the remaining daily free leads.
* A prominent upgrade path to LeadFinder Pro.

A free lead is counted when a user unlocks or accesses a prospect’s lead details, not merely when a search is performed or a result appears in a search list.

The daily allowance must reset automatically at a clearly defined time, preferably midnight in the user’s configured timezone or UTC if no timezone is available.

When a free user reaches three unlocked leads in the current daily period:

* Prevent access to additional lead details until the allowance resets or the user upgrades.
* Display a clear upgrade message.
* Include a prominent button linking directly to the pricing or checkout page.
* Ensure the upgrade button hyperlinks to the buy page and works on desktop and mobile.
* Preserve the user’s search results and context when they return from the pricing or checkout page.
* Clearly explain that LeadFinder Pro provides unlimited prospect access for $19.99 per month.
* Do not count blocked attempts as additional leads.
* Do not hide the upgrade path behind a dismissible message only.
* Allow users to continue browsing search results, but lock additional lead details and premium actions until they upgrade.

The free plan must not be implemented as a deceptive trial. Clearly label it as a free plan with three daily free leads.

LeadFinder Pro — $19.99 per month

Includes:

* Unlimited business searches.
* Unlimited prospect access.
* Unlimited contact information access.
* Unlimited CSV exports.
* Unlimited saved prospect lists.
* Unlimited industry and location searches within supported coverage.
* Business opportunity analysis.
* Personalized sales pitch generation.
* Search history.
* Built-in prospect management.
* Website analysis.
* All available search filters.
* No daily lead allowance.

Do not implement credits, tokens, per-lead charges or additional paid tiers.

Unlimited means there is no monthly allowance restricting legitimate human-operated searches or prospect access for active Pro subscribers.

Implement transparent technical safeguards against automated abuse, account sharing, denial-of-service attacks and excessive concurrent requests. These must not function as hidden monthly search limits.

Provide a free interactive demonstration using clearly labeled fictional data so visitors can understand the product before subscribing.

3. FREE LEAD ACCESS AND ENTITLEMENT LOGIC

Implement free-plan access enforcement on the server, not merely in the frontend.

Create a reliable entitlement system that determines whether a user is:

* Unauthenticated visitor.
* Registered free user.
* Free user with remaining daily leads.
* Free user who has reached the daily limit.
* Active Pro subscriber.
* Past-due or canceled subscriber.
* Administrator.

For free users:

* Track daily unlocked lead usage by user ID and calendar period.
* Use an atomic server-side operation to prevent race conditions from allowing more than three leads.
* Store the lead unlock event, timestamp, user, prospect and daily period.
* Prevent duplicate counting when the same user opens the same prospect repeatedly during the same or later day, according to the selected product policy.
* Prefer counting each unique prospect once per user unless the product explicitly defines otherwise.
* Clearly document the counting policy in the UI and help center.
* Do not expose private contact information or premium analysis for locked leads.
* Return a structured entitlement response when access is denied.
* Include the pricing or checkout URL in the response where appropriate.
* Log abuse-related events without collecting unnecessary personal information.

For Pro users:

* Do not apply the three-lead daily limit.
* Continue applying reasonable abuse prevention and infrastructure safeguards.
* Ensure subscription status is verified server-side through the database and Stripe webhook state.

For unauthenticated visitors:

* Allow public browsing of marketing pages and the fictional interactive demonstration.
* Require registration or login before consuming real free leads.
* Explain that creating a free account provides three real leads per day.

4. TARGET CUSTOMERS

Design the platform to serve:

* Website development agencies.
* Freelance website designers.
* SEO agencies.
* Social media marketing agencies.
* Commercial cleaning companies.
* Business automation agencies.
* IT service providers.
* Graphic designers.
* Commercial landscaping companies.
* Recruitment agencies.
* Independent salespeople.

The platform should support additional service categories without requiring major architectural changes.

5. CORE SEARCH ENGINE

Build a genuinely functional business prospect search engine.

Users must be able to search by:

* Business industry.
* Country.
* State.
* City.
* ZIP code.
* Geographic radius.
* Type of service they sell.
* Website status.
* Available contact methods.
* Opportunity category.
* Opportunity score.
* Data freshness.

Include searchable industry categories covering restaurants, bars, barbershops, salons, towing companies, mechanics, construction companies, electricians, plumbers, roofers, dentists, gyms, retail stores, landscapers, cleaning companies and other local businesses.

Allow users to enter custom industry keywords.

Allow customers to combine multiple filters.

Example search:

Industry: Towing companies

Location: Toledo, Ohio

Radius: 50 miles

Opportunity: No website found

The engine must return real matching businesses from supported data sources, not AI-generated business names.

If there are insufficient results, offer to expand the radius, change the industry or remove restrictive filters.

Never invent additional businesses to fill empty results.

Free users may search and view result summaries, but unlocking real lead details must follow the three-leads-per-day entitlement rules described above.

6. REAL BUSINESS DATA ACQUISITION

This is the most important technical requirement.

Develop a sustainable, inexpensive, legally compliant business data acquisition pipeline.

Research current documentation and terms before integrating any data provider.

Prioritize:

* Downloadable OpenStreetMap datasets.
* Geofabrik regional extracts.
* Public government business datasets that permit commercial reuse.
* Permitted business licensing records.
* Business-owned websites.
* Commercially reusable open data.
* Properly licensed business data APIs.
* Administrator-uploaded legitimate datasets.

Build a modular data provider architecture so additional providers can be integrated without rewriting the search engine.

Do not depend on scraping Google Maps, Yelp or other restricted directories.

Do not build the production system around unrestricted use of free public geocoding or Overpass servers.

Respect source licensing, attribution, redistribution requirements, robots directives, rate limits and applicable privacy requirements.

Track the license and original source of every imported record.

Implement OpenStreetMap attribution and applicable ODbL database-sharing obligations.

Build an ingestion pipeline capable of:

1. Importing regional business datasets.
2. Normalizing industry categories.
3. Standardizing addresses and phone numbers.
4. Removing duplicates.
5. Identifying potentially outdated information.
6. Storing source information.
7. Recording verification timestamps.
8. Updating existing records.
9. Detecting conflicting information.
10. Indexing geographic coordinates for fast searches.

Build a shared searchable business database so repeated customer searches do not require repeated third-party API calls.

Initially prioritize Michigan and Ohio for development and real-world validation, then establish a scalable pathway toward nationwide United States coverage.

Do not advertise nationwide coverage until the available data supports that claim.

7. WEBSITE DISCOVERY AND VERIFICATION

Develop a website verification system that determines whether a business has an identifiable website.

Possible classifications:

* Website verified.
* No website found.
* Website appears unavailable.
* Social media presence only.
* Website status unknown.
* Conflicting website information.

Use permitted public data, official business profiles, existing dataset website fields and appropriately licensed search services when configured.

Do not assume that a missing website field means a business does not have a website.

Store supporting evidence for classifications.

For every discovered website, perform safe, lightweight public checks for:

* HTTP response status.
* Broken website links.
* HTTPS availability.
* Mobile viewport configuration.
* Page loading performance.
* Public contact information.
* Online booking links.
* Online ordering links.
* Basic SEO metadata.
* Website accessibility indicators.
* Social media links.

Only perform non-invasive checks of publicly accessible pages.

Prevent server-side request forgery, private-network access, malicious redirects, oversized responses and excessive requests.

Apply reasonable timeouts and crawling limits.

Cache completed website analyses and periodically refresh them.

8. OPPORTUNITY DETECTION ENGINE

Create an opportunity scoring system from 0–100.

The score should represent the strength of the available evidence for a potential sales opportunity, not an invented probability that a business will purchase something.

Detect opportunities including:

* No website found.
* Unavailable website.
* Poor mobile optimization.
* Missing HTTPS.
* Slow-loading website.
* Missing contact information.
* Missing online booking.
* Missing online ordering.
* Weak SEO fundamentals.
* Broken website links.
* Social media presence without an identifiable website.
* Limited digital presence.
* Recently opened businesses when reliable opening-date information exists.

Every score must have an explanation.

Example:

Opportunity score: 92/100

Detected opportunities:

* No independent website found across checked sources.
* Public business phone number available.
* Active business listing.
* Social media presence detected.

Potential service: Website development.

Recommended approach: Offer a mobile-friendly website with integrated booking and direct contact functionality.

Use deterministic scoring rules initially so opportunity analysis does not require expensive AI calls for every result.

Implement confidence levels based on evidence quality, completeness and freshness.

9. PROSPECT RESULTS

Create a professional, sortable results table.

Each result should display available information including:

* Business name.
* Industry.
* Address.
* Distance from search location.
* Public business phone number.
* Public business email address.
* Website.
* Public social media links.
* Website status.
* Detected opportunities.
* Opportunity score.
* Confidence level.
* Data source.
* Last verification date.
* Prospect contact status.
* Free lead access status where applicable.

Include individual prospect detail pages or expandable side panels.

For free users, clearly distinguish:

* Available preview information.
* Locked lead information.
* Leads already unlocked today.
* Remaining daily free leads.
* Upgrade-required actions.

Every result should have functional actions:

* Call business.
* Copy phone number.
* Copy email address.
* Visit website.
* View original source.
* Open location in maps.
* Generate sales pitch.
* Save prospect.
* Add notes.
* Mark as contacted.
* Export information.

Apply plan entitlements to these actions. Free users may access only the actions included in the free plan, while Pro users receive unlimited access to all included features.

When a free user attempts to unlock a fourth lead in the same daily period, show a clear limit state with a working hyperlink or button to the pricing or buy page.

Never fabricate contact details.

When information cannot be found, explicitly display unavailable or unverified.

Only collect relevant public business contact information, not sensitive personal information or private contact records.

10. BUILT-IN MINI CRM

Create an integrated prospect management system.

Customers should be able to organize prospects into lists and track sales progress.

Include statuses:

* New prospect.
* Not contacted.
* Contacted.
* No answer.
* Follow-up needed.
* Interested.
* Meeting scheduled.
* Proposal sent.
* Closed sale.
* Not interested.
* Do not contact.

Implement:

* Personal notes.
* Follow-up dates.
* Custom tags.
* Saved lists.
* Search history.
* Duplicate prospect warnings.
* Contact history.
* Estimated deal value.
* Conversion tracking.
* Filters by contact status.
* Sorting by follow-up date.
* A Kanban-style sales pipeline.
* Persistent do-not-contact flags.

Apply plan entitlements consistently. Free users may have limited access to CRM features if necessary, but the free plan must always provide a clear path to upgrade. Pro users receive unlimited saved prospects, lists, notes and CRM functionality.

Keep each customer’s CRM information completely isolated from other customers.

11. SALES PITCH GENERATOR

Generate personalized sales pitches based on actual detected business opportunities.

Support:

* Cold-call scripts.
* Cold-email drafts.
* Follow-up scripts.
* Voicemail scripts.
* Short direct-message drafts.
* Sales objection responses.
* Service proposals.

Allow customers to enter:

* Their business name.
* Their service.
* Their pricing.
* Their offer.
* Preferred tone.
* Additional selling points.

Generate pitches using verified business information.

Example:

A website development agency finds a towing company without an identifiable website.

Generate a pitch explaining how a mobile-friendly website could help stranded drivers find contact information and request towing services.

Do not invent promises, statistics, relationships or claims about a business.

Use structured templates and rule-based personalization by default to maintain low operating costs.

Build optional AI provider integrations for richer generation when economically feasible.

The core product must remain functional without a paid AI API.

Do not implement automatic mass emailing or automated cold calling. Customers should remain responsible for reviewing and sending their communications.

12. USER INTERFACE AND DESIGN

Use the connected Frontend Design skill, Shadcn Space and Playwright tools throughout development.

Create a premium SaaS interface that could compete visually with established software platforms.

Use inspiration from the interface quality of Linear, Apollo, Attio, Stripe and Vercel without copying their proprietary designs or branding.

Design requirements:

* Modern, sophisticated visual identity.
* Professional typography.
* Consistent spacing.
* Highly polished dashboard.
* Restrained use of accent colors.
* Light and dark modes.
* Excellent mobile responsiveness.
* Smooth micro-interactions.
* Skeleton loading states.
* High-quality empty states.
* Accessible color contrast.
* Keyboard navigation.
* Responsive data tables.
* Functional dropdowns and filters.
* Clear error messages.
* Consistent component styling.
* Visible free-plan usage indicator.
* Clear upgrade prompts when the daily free allowance is exhausted.
* Working links to the pricing and checkout pages.

Avoid generic AI-generated website aesthetics, excessive gradients, meaningless badges, oversized headings and unnecessary visual clutter.

Use real interface components from Shadcn Space wherever appropriate.

Every button, dropdown, search field, filter and navigation item must function.

13. REQUIRED WEBSITE PAGES

Build all of the following:

Public-facing:

* Homepage.
* Features page.
* Interactive demonstration.
* Pricing page.
* FAQ page.
* Contact and support page.
* Login page.
* Registration page.
* Privacy policy.
* Terms of service.
* Acceptable use policy.
* Data sources and attribution page.

Authenticated:

* Main dashboard.
* Prospect search.
* Search results.
* Prospect details.
* Saved prospects.
* Custom prospect lists.
* Sales pipeline.
* Sales pitch generator.
* Search history.
* Export center.
* Subscription management.
* Account settings.
* Help center.
* Free-plan usage and upgrade page.

Administrator:

* Admin dashboard.
* User management.
* Subscription statistics.
* Revenue statistics.
* Data provider management.
* Dataset import management.
* Data quality monitoring.
* Search performance monitoring.
* Infrastructure usage monitoring.
* Error logs.
* Abuse monitoring.
* Business record correction tools.
* Free-lead usage monitoring.
* Conversion tracking from free users to Pro subscribers.

14. CUSTOMER DASHBOARD

Create a dashboard displaying:

* Total prospects discovered.
* Saved prospects.
* Businesses contacted.
* Interested businesses.
* Follow-ups due.
* Closed deals.
* Estimated pipeline value.
* Recent searches.
* Recommended search categories.
* Prospect conversion statistics.
* Current plan.
* Number of free leads used today.
* Number of free leads remaining today.
* Time until the daily allowance resets.
* A clear upgrade call to action for free users.

Include a prominent search interface so customers can begin discovering prospects immediately after logging in.

Do not display fabricated analytics for new accounts.

Use appropriate empty states until actual customer activity exists.

15. LANDING PAGE AND MARKETING

Build a high-converting SaaS landing page.

Primary headline:

Find your next customer. Stop wasting hours looking for them.

Secondary headline:

Discover businesses that could benefit from your services. Find their contact information, uncover sales opportunities and manage your outreach in one platform.

Primary selling points:

Get 3 free leads every day. Upgrade to unlimited prospect access for $19.99/month.

Communicate:

* Free plan with three daily leads.
* No credit system.
* No per-lead charges.
* No expensive subscription tiers.
* Pro subscribers receive unlimited prospect access.
* Discover businesses with identifiable sales opportunities.
* Spend less time researching and more time selling.
* When free users reach three daily leads, they can upgrade directly from the limit message.

Include:

* Interactive product demonstration.
* Dashboard screenshots generated from the actual application.
* Product workflow explanation.
* Industry-specific use cases.
* Transparent pricing comparison between Free and Pro.
* Frequently asked questions.
* Strong calls to action.
* A working “Get 3 Free Leads” registration button.
* A working “Upgrade to Pro” button linking to the pricing or checkout page.

Do not fabricate customer testimonials, customer counts, revenue generated for customers or endorsements.

Implement proper metadata, Open Graph images, structured data, sitemap and search engine optimization.

16. AUTHENTICATION AND SUBSCRIPTIONS

Implement secure user authentication using Supabase Auth or an equivalent free-tier solution.

Support:

* Email registration.
* Email verification.
* Secure login.
* Password reset.
* Session management.
* Account deletion.

Integrate Stripe for recurring monthly subscriptions.

Subscription price: $19.99 USD per month.

Implement:

* Stripe Checkout.
* Secure server-side checkout creation.
* Subscription activation.
* Verified Stripe webhooks.
* Subscription renewal.
* Failed payment handling.
* Subscription cancellation.
* Customer billing portal.
* Subscription status synchronization.
* Payment history.
* Idempotent webhook processing.
* Free-to-Pro upgrade flow.
* Return URLs that preserve the user’s intended destination where safe.
* A working buy-page link from the three-lead limit state.

Use Stripe test mode throughout development.

Paid feature access must be enforced on the server, not merely hidden in the frontend.

Never store customer credit card information directly.

Never expose secret API keys.

Do not activate live payments without my authorization.

17. TECHNOLOGY STACK

Prioritize a modern, reliable stack capable of launching with minimal or zero upfront infrastructure expenditure.

Preferred technologies:

* React.
* TypeScript.
* Vite or a compatible modern web framework.
* Tailwind CSS.
* Shadcn UI and Shadcn Space.
* Supabase PostgreSQL.
* PostGIS or equivalent geographic indexing.
* Supabase Auth.
* Cloudflare Pages or Workers.
* Stripe Billing.
* Python for local dataset processing where appropriate.
* Playwright for end-to-end testing.
* GitHub for version control.

Verify current hosting compatibility, API capabilities, pricing and free-tier limits before selecting the final architecture.

Choose alternatives if they provide a more reliable zero-upfront-cost implementation.

Avoid unnecessary paid dependencies.

Keep the frontend, database, search engine, billing and data ingestion systems modular.

Provide database migrations and a complete environment variable template.

18. COST OPTIMIZATION

The initial development and validation budget is $0 beyond tools I already have access to.

Do not require paid subscriptions, paid business databases or paid AI APIs to make the initial product functional.

Prioritize:

* Locally processed regional datasets.
* Shared indexed business records.
* Cached website analyses.
* Deterministic opportunity scoring.
* Template-based sales pitches.
* Efficient geographic database queries.
* Pagination.
* Lazy loading.
* Background processing where supported.
* Deduplication.
* Database compression and efficient indexing where appropriate.

Searches should primarily query our own imported business database instead of generating expensive external API requests.

Build infrastructure monitoring and spending safeguards.

Never automatically enable paid infrastructure services.

Document the actual costs associated with payment processing, hosting, databases, data acquisition and optional AI usage.

Estimate operating requirements at 10, 100, 1,000 and 10,000 customers.

If nationwide coverage cannot realistically be supported on free infrastructure, launch with verified regional coverage and provide a migration plan.

Do not sacrifice the integrity of search results to maintain the zero-dollar budget.

19. DATABASE ARCHITECTURE

Design a normalized database covering:

* Users.
* Profiles.
* Subscriptions.
* Business records.
* Business locations.
* Business contact information.
* Data sources.
* Source licenses.
* Website verification results.
* Opportunity detections.
* Opportunity scores.
* Industry categories.
* Saved prospects.
* Customer notes.
* Prospect lists.
* List memberships.
* Contact history.
* Sales pipelines.
* Follow-up reminders.
* Search history.
* Generated pitches.
* Export history.
* Import jobs.
* Daily free-lead usage periods.
* Free-lead unlock events.
* Entitlement checks.
* Upgrade click events.
* Administrative audit logs.
* System errors.

Implement appropriate foreign keys, unique constraints, indexing and row-level security.

For daily free-lead usage, include fields sufficient to enforce:

* User ID.
* Usage date or period.
* Number of unique leads unlocked.
* Timezone or period definition.
* Prospect IDs unlocked during the period.
* Created and updated timestamps.

Use a unique constraint or equivalent atomic mechanism to prevent duplicate unlock records and race-condition overages.

Use efficient geospatial querying rather than unnecessarily processing every business record on each search.

20. SECURITY AND PRIVACY

Implement production-appropriate protections against:

* SQL injection.
* Cross-site scripting.
* Cross-site request forgery where applicable.
* Server-side request forgery.
* Unauthorized data access.
* Authentication bypass.
* Subscription bypass.
* API abuse.
* Malicious CSV injection.
* Unvalidated imports.
* Credential exposure.
* Account enumeration.
* Excessive concurrent requests.
* Free-lead limit bypass.
* Race conditions during lead unlocking.
* Manipulated client-side plan or usage values.
* Unauthorized access to locked prospect details.
* Open redirects from upgrade and checkout links.

Validate server-side inputs.

Protect administrative functions through explicit authorization.

Apply row-level security to customer-specific data.

Keep service-role keys and privileged database operations exclusively server-side.

Include data correction and removal request mechanisms.

Draft relevant policies but clearly identify where legal review is needed before public commercial launch.

21. TESTING AND QUALITY ASSURANCE

Use Playwright extensively to inspect, test and refine the actual application.

Do not merely write code and assume it works.

Test:

* Registration.
* Login.
* Password recovery.
* Free-plan onboarding.
* Free-plan usage display.
* Unlocking the first free lead.
* Unlocking the second free lead.
* Unlocking the third free lead.
* Attempting to unlock a fourth lead.
* Correct display of the daily limit message.
* Working hyperlink from the limit message to the pricing or buy page.
* Preservation of search context after returning from the buy page.
* Daily allowance reset behavior.
* Duplicate prospect unlock behavior.
* Concurrent unlock attempts.
* Pro upgrade from the free-plan limit state.
* Subscription checkout in test mode.
* Subscription access restrictions.
* Subscription cancellation.
* Search functionality.
* Geographic radius accuracy.
* Industry filtering.
* Website status filtering.
* Opportunity scoring.
* Contact information display.
* CSV exporting.
* Saving prospects.
* Editing notes.
* CRM functionality.
* Follow-up management.
* Sales pitch generation.
* Mobile responsiveness.
* Keyboard navigation.
* Empty search results.
* Invalid search inputs.
* Failed network requests.
* Data provider outages.
* Duplicate business records.
* Cross-account data isolation.
* Administrative access restrictions.
* Client-side manipulation of plan and usage values.
* Locked lead API access.
* Free-to-Pro entitlement synchronization after Stripe webhook processing.

Create unit tests, integration tests and end-to-end tests.

Use real imported regional business records for search validation.

Keep synthetic test fixtures separate from production data.

Inspect screenshots at desktop, tablet and mobile resolutions.

Fix discovered problems and repeat tests until the core workflows pass.

22. DEVELOPMENT PHASES

Execute development in the following order:

Phase 1: Research data sources, licensing, infrastructure and overall architecture.

Phase 2: Build the data ingestion pipeline and import an initial real regional business dataset.

Phase 3: Implement the database, geographic search engine and search API.

Phase 4: Implement website verification and opportunity scoring.

Phase 5: Build the complete frontend using Frontend Design and Shadcn Space.

Phase 6: Implement authentication, free-plan entitlements and subscription billing.

Phase 7: Implement CRM, prospect management, exports and sales pitch generation.

Phase 8: Build the administrative dashboard and operational monitoring.

Phase 9: Conduct extensive Playwright testing and security testing, including free-lead enforcement and upgrade-link behavior.

Phase 10: Refine visual design, performance, usability and mobile responsiveness.

Phase 11: Prepare deployment configurations, documentation and launch instructions.

Continue between phases without requiring repeated prompts.

Maintain a DEVELOPMENT_STATUS.md file recording completed work, remaining work, verified tests, technical decisions and genuine blockers.

If an external credential is missing, implement the integration, document the requirement and continue developing other components.

23. FINAL DELIVERABLES

Deliver:

* Complete functional source code.
* Professional public landing page.
* Working customer dashboard.
* Working real-data prospect search engine.
* Initial imported regional dataset.
* Website verification system.
* Opportunity scoring system.
* Free plan with three daily free leads.
* Server-side free-lead entitlement enforcement.
* Clear daily usage indicator.
* Working fourth-lead limit state.
* Working hyperlink from the limit state to the pricing or buy page.
* Free-to-Pro upgrade flow.
* Complete subscription integration.
* Mini CRM.
* Sales pitch generator.
* CSV exporting.
* Administrator dashboard.
* Free-lead usage and conversion analytics.
* Database migrations.
* Data ingestion scripts.
* Environment configuration template.
* Automated tests.
* Playwright test results.
* Deployment configuration.
* Security documentation.
* Data source and licensing documentation.
* Complete README.
* Beginner-friendly deployment instructions.
* Estimated operating costs.
* Exact list of external credentials required.
* List of outstanding limitations.

24. NON-NEGOTIABLE REQUIREMENTS

Do not deliver a frontend-only demonstration.

Do not fabricate business listings.

Do not fabricate emails or phone numbers.

Do not claim that unavailable data has been verified.

Do not create nonfunctional buttons.

Do not hide unfinished functionality behind loading animations.

Do not falsely report successful tests.

Do not require paid AI calls for ordinary searches.

Do not implement monthly search credits.

Do not artificially limit the number of prospects a legitimate paying Pro customer can access.

Do not allow free users to bypass the three-lead daily limit through client-side manipulation, repeated requests, duplicate tabs or race conditions.

Do not count blocked fourth-lead attempts as consumed leads.

Do not hide the upgrade path after a free user reaches three daily leads.

Do not create a dead-end limit message. The limit message must include a working hyperlink or button to the pricing or buy page.

Do not deploy live payments or incur charges without permission.

Do not stop after the application looks visually complete.

The final product must be a real, usable, maintainable and commercially viable SaaS that people could reasonably use for free with three daily leads or pay $19.99 every month for unlimited prospect access.

Begin by inspecting the available development environment and connected tools. Establish the architecture and immediately proceed into implementation.