import { Hono } from 'hono';
import { getCookie } from 'hono/cookie';
import { secureHeaders } from 'hono/secure-headers';
import { config } from './config';
import { q } from './db';
import type { AppEnv } from './env';
import { ApiError } from './lib/http';
import { sha256 } from './lib/crypto';
import { concurrency } from './lib/guards';
import { SESSION_COOKIE, sessionUser } from './services/auth';
import { authRoutes } from './routes/auth';
import { leadRoutes } from './routes/leads';
import { crmRoutes } from './routes/crm';
import { billingRoutes } from './routes/billing';
import { adminRoutes } from './routes/admin';
import { publicRoutes } from './routes/public';

export function createApp() {
  const app = new Hono<AppEnv>();

  app.use('*', secureHeaders({
    contentSecurityPolicy: {
      defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"], imgSrc: ["'self'", 'data:', 'https://tile.openstreetmap.org'],
      connectSrc: ["'self'", ...(config.supabaseUrl ? [config.supabaseUrl] : [])], fontSrc: ["'self'", 'data:'], frameAncestors: ["'none'"], formAction: ["'self'", 'https://checkout.stripe.com'],
      baseUri: ["'self'"], objectSrc: ["'none'"],
    },
    referrerPolicy: 'strict-origin-when-cross-origin',
    crossOriginEmbedderPolicy: false,
  }));

  app.use('/api/*', async (c, next) => {
    const t0 = Date.now();
    const ip = (c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for')?.split(',')[0] || (c.env as any)?.incoming?.socket?.remoteAddress || '0.0.0.0').trim();
    c.set('ip', ip);
    c.set('ipHash', sha256(`${config.sessionSecret}:${ip}`).slice(0, 24));
    // CSRF: cookie auth + state-changing request must come from our own origin (JSON + custom header).
    if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method) && c.req.path !== '/api/billing/webhook') {
      const origin = c.req.header('origin');
      const okOrigin = !origin || origin === config.appUrl || (config.nodeEnv !== 'production' && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin));
      if (!okOrigin || c.req.header('x-requested-with') !== 'leadfinder') throw new ApiError(403, 'csrf', 'Request blocked by cross-site request protection.');
    }
    c.set('user', await sessionUser(getCookie(c, SESSION_COOKIE)));
    await next();
    c.header('Cache-Control', 'no-store');
    const ms = Date.now() - t0;
    if (Math.random() < 0.25 || ms > 1000 || c.res.status >= 500) q(`insert into request_metrics (route, status, duration_ms) values ($1,$2,$3)`, [c.req.path.replace(/\/[0-9a-f-]{6,}/g, '/:id').replace(/\/\d+/g, '/:id'), c.res.status, ms]).catch(() => {});
  });
  app.use('/api/*', concurrency);

  app.route('/api/auth', authRoutes);
  app.route('/api', leadRoutes);
  app.route('/api', crmRoutes);
  app.route('/api/billing', billingRoutes);
  app.route('/api/admin', adminRoutes);
  app.route('/api', publicRoutes);
  app.all('/api/*', (c) => c.json({ error: 'not_found', message: 'Unknown API route.' }, 404));

  app.onError((err, c) => {
    if (err instanceof ApiError) return c.json({ error: err.code, message: err.message, ...err.extra }, err.status as any);
    console.error(err);
    q(`insert into system_errors (route, message, stack) values ($1,$2,$3)`, [c.req.path, String(err.message).slice(0, 2000), String(err.stack || '').slice(0, 8000)]).catch(() => {});
    return c.json({ error: 'server_error', message: 'Something went wrong on our side. It has been logged.' }, 500);
  });
  return app;
}
