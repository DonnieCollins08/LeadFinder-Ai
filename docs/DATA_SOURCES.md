# Data sources and licensing

- **OpenStreetMap** via Geofabrik US state extracts. License: ODbL 1.0, © OpenStreetMap contributors. Attribution is shown in the footer, on every lead and in CSV exports. ODbL share-alike: the derived database must be offered under ODbL to anyone who asks once the product is public. This is documented on the in-app Data sources page.
- Every record stores its source (`data_sources`), source reference and URL (`osm:node:123` → openstreetmap.org link), source version and timestamp, and first-seen, last-imported and last-verified dates.
- **Not used:** Google Maps, Yelp or any directory whose terms prohibit scraping; public Overpass or geocoding servers in production.
- **Admin uploads:** CSV with a required license, attribution and a commercial-use confirmation.
- **Website checks:** public pages only, `LeadFinderBot` user agent, robots.txt respected.
- **Corrections and removals:** public request form → admin queue. Corrected fields are locked against future imports.
- **Cold-call filter:** only businesses with a public business phone and no website listed are imported. "No website listed" is shown as unverified unless a licensed search provider confirms it.
