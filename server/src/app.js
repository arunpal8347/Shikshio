import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { applySecurityMiddleware } from './middleware/security.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import { createTenantResolver } from './middleware/tenantResolver.js';
import { subscriptionGuard } from './middleware/subscriptionGuard.js';
import { createCorsMiddleware } from './middleware/cors.js';
import { globalLimiter } from './middleware/rateLimiter.js';
import { errorHandler } from './middleware/errorHandler.js';
import { createRouter } from './routes/v1/index.js';
import logger from './config/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const webDistPath = path.resolve(__dirname, '../../web/dist');

export function createApp(env) {
  const app = express();

  // Trust proxy for rate limiting behind reverse proxy
  app.set('trust proxy', 1);

  // Request ID
  app.use(requestIdMiddleware);

  // Request logging (skip noise in tests)
  if (!env.isTest) {
    app.use((req, res, next) => {
      const start = Date.now();
      res.on('finish', () => {
        const duration = Date.now() - start;
        logger.info({
          method: req.method,
          url: req.originalUrl,
          statusCode: res.statusCode,
          duration: `${duration}ms`,
          host: req.hostname,
          requestId: req.id,
        });
      });
      next();
    });
  }

  // CORS
  app.use(createCorsMiddleware(env));

  // Webhook routes need raw body for signature verification
  // Must be BEFORE json parser
  app.use('/api/v1/webhooks', express.raw({ type: 'application/json', limit: '1mb' }));

  // Security middleware (helmet, sanitize, hpp, body parsers)
  applySecurityMiddleware(app, env);

  // Global rate limiter on API routes
  app.use('/api', globalLimiter);

  // Tenant resolver
  app.use(createTenantResolver(env));

  // Subscription guard
  app.use(subscriptionGuard);

  // Prevent search engines from ever indexing Super Admin realm
  app.use((req, res, next) => {
    if (req.tenantType === 'admin') {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
    }
    next();
  });

  // Dynamic realm-aware SEO endpoints
  app.get('/robots.txt', (req, res) => {
    res.type('text/plain');
    if (req.tenantType === 'admin') {
      return res.send('User-agent: *\nDisallow: /\n');
    }
    if (req.tenantType === 'school') {
      return res.send(
        'User-agent: *\nAllow: /login/\nDisallow: /api/\nDisallow: /settings\nDisallow: /students\nDisallow: /teachers\nDisallow: /fees\nDisallow: /salary\n'
      );
    }
    const base = `${env.FRONTEND_PROTOCOL}://${env.ROOT_DOMAIN}`;
    return res.send(
      `User-agent: *\nAllow: /\nAllow: /features\nAllow: /pricing\nAllow: /security\nAllow: /contact\nAllow: /register\nDisallow: /api/\nDisallow: /super-admin\nDisallow: /login\nDisallow: /success\nSitemap: ${base}/sitemap.xml\n`
    );
  });

  app.get('/sitemap.xml', (req, res) => {
    if (req.tenantType !== 'root' && req.tenantType !== 'register') {
      return res.status(404).send('Not found');
    }
    const base =
      req.tenantType === 'register'
        ? env.registerUrl
        : `${env.FRONTEND_PROTOCOL}://${env.ROOT_DOMAIN}`;
    const paths = req.tenantType === 'register'
      ? ['/']
      : ['/', '/features', '/pricing', '/security', '/contact', '/register'];
    const urls = paths
      .map(
        (p) =>
          `  <url><loc>${base}${p}</loc><changefreq>weekly</changefreq><priority>${p === '/' ? '1.0' : '0.8'}</priority></url>`
      )
      .join('\n');
    res.type('application/xml');
    return res.send(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`
    );
  });

  // API routes
  app.use('/api/v1', createRouter(env));

  // Serve compiled React frontend if web/dist exists (strictly ignore dotfiles)
  if (fs.existsSync(webDistPath)) {
    app.use(
      express.static(webDistPath, {
        dotfiles: 'ignore',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
          }
        },
      })
    );
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      return res.sendFile(path.join(webDistPath, 'index.html'));
    });
  }

  // 404 handler for unmatched API routes
  app.use((req, res) => {
    res.status(404).json({ success: false, message: 'Route not found' });
  });

  // Error handler
  app.use(errorHandler);

  return app;
}
