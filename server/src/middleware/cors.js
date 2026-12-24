import cors from 'cors';
import { AppError } from './errorHandler.js';

/**
 * Create dynamic CORS middleware based on the resolved tenant and root domain.
 */
export function createCorsMiddleware(env) {
  const protocol = env.FRONTEND_PROTOCOL;
  const rootDomain = env.ROOT_DOMAIN;
  const rootOrigin = `${protocol}://${rootDomain}`;
  const wwwOrigin = `${protocol}://www.${rootDomain}`;
  const adminOrigin = `${protocol}://${env.APP_ADMIN_SUBDOMAIN}.${rootDomain}`;
  const registerOrigin = `${protocol}://${env.APP_REGISTER_SUBDOMAIN}.${rootDomain}`;

  return cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (mobile apps, server-to-server, curl)
      if (!origin) {
        return callback(null, true);
      }

      // Allow root domain, www, admin, and register subdomains
      if (
        origin === rootOrigin ||
        origin === wwwOrigin ||
        origin === adminOrigin ||
        origin === registerOrigin
      ) {
        return callback(null, true);
      }

      // Allow school subdomains: <slug>.<rootDomain> matching protocol
      try {
        const url = new URL(origin);
        const host = url.hostname.toLowerCase();
        const suffix = `.${rootDomain.toLowerCase()}`;
        if (host.endsWith(suffix) && url.protocol === `${protocol}:`) {
          return callback(null, true);
        }
        if ((env.isDevelopment || env.isTest) && (host === 'localhost' || host === '127.0.0.1' || host.endsWith('.localhost'))) {
          return callback(null, true);
        }
      } catch {
        // Invalid origin
      }

      return callback(new AppError('Not allowed by CORS', 403));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id', 'X-CSRF-Token'],
    exposedHeaders: ['X-Request-Id'],
    maxAge: 600,
  });
}
