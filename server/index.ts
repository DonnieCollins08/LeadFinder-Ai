import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import fs from 'node:fs';
import path from 'node:path';
import { assertSafeConfig, config } from './config';
import { createApp } from './app';

assertSafeConfig();
const app = createApp();
const dist = path.resolve(process.env.WEB_DIST || 'dist/web');
const PUBLIC_PATHS = ['/', '/features', '/demo', '/pricing', '/faq', '/contact', '/login', '/register', '/privacy', '/terms', '/acceptable-use', '/data-sources'];

app.get('/robots.txt', (c) => c.text(`User-agent: *\nAllow: /\nDisallow: /app\nDisallow: /admin\nDisallow: /api\nSitemap: ${config.appUrl}/sitemap.xml\n`));
app.get('/sitemap.xml', (c) => c.body(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${PUBLIC_PATHS.map((p) => `<url><loc>${config.appUrl}${p}</loc></url>`).join('')}</urlset>`, 200, { 'Content-Type': 'application/xml' }));
if (fs.existsSync(dist)) {
  app.use('/assets/*', serveStatic({ root: path.relative(process.cwd(), dist), onFound: (_p, c) => { c.header('Cache-Control', 'public, max-age=31536000, immutable'); } }));
  app.use('*', serveStatic({ root: path.relative(process.cwd(), dist) }));
  const cached = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
  // Production caches the shell; development re-reads it so rebuilds are picked up without a restart.
  const index = () => (config.nodeEnv === 'production' ? cached : fs.readFileSync(path.join(dist, 'index.html'), 'utf8'));
  app.get('*', (c) => c.html(index().replaceAll('__APP_URL__', config.appUrl)));
}
serve({ fetch: app.fetch, port: config.port }, (i) => console.log(`${config.appName} listening on http://localhost:${i.port}`));
