import cors from 'cors';

/**
 * Create dynamic CORS middleware based on the resolved tenant.
 */
export function createCorsMiddleware(env) {
  const protocol = env.FRONTEND_PROTOCOL;
  const rootDomain = env.ROOT_DOMAIN;
  const adminOrigin = `${protocol}://${env.APP_ADMIN_SUBDOMAIN}.${rootDomain}`;
  const registerOrigin = `${protocol}://${env.APP_REGISTER_SUBDOMAIN}.${rootDomain}`;

  return cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (mobile apps, server-to-server, curl)
      if (!origin) {
        return callback(null, true);
      }

      // Allow admin and register subdomains
      if (origin === adminOrigin || origin === registerOrigin) {
        return callback(null, true);
      }

      // Allow school subdomains: <slug>.<rootDomain> (and .localhost only in dev/test)
      try {
        const url = new URL(origin);
        const host = url.hostname;
        const suffix = `.${rootDomain}`;
        if (host.endsWith(suffix) || ((env.isDevelopment || env.isTest) && host.endsWith('.localhost'))) {
          return callback(null, true);
        }
      } catch {
        // Invalid origin
      }

      // Dev: allow localhost origins
      if (env.isDevelopment || env.isTest) {
        try {
          const url = new URL(origin);
          if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') {
            return callback(null, true);
          }
        } catch {
          // Invalid
        }
      }

      callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id', 'X-CSRF-Token'],
    exposedHeaders: ['X-Request-Id'],
    maxAge: 600,
  });
}
