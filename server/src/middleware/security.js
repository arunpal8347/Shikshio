import helmet from 'helmet';
import mongoSanitize from 'express-mongo-sanitize';
import hpp from 'hpp';
import express from 'express';

/**
 * Apply all security middleware to the Express app.
 */
export function applySecurityMiddleware(app, env = {}) {
  const enableHsts = Boolean(env.isProduction && env.FRONTEND_PROTOCOL === 'https');

  // Helmet with strict CSP
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", 'https://checkout.razorpay.com', 'https://*.razorpay.com'],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://*.razorpay.com'],
          imgSrc: ["'self'", 'data:', 'https:', 'blob:'],
          connectSrc: ["'self'", 'https://api.razorpay.com', 'https://lumberjack.razorpay.com', 'https://*.razorpay.com'],
          frameSrc: ["'self'", 'https://api.razorpay.com', 'https://checkout.razorpay.com', 'https://*.razorpay.com'],
          fontSrc: ["'self'", 'https:', 'data:'],
          objectSrc: ["'none'"],
          mediaSrc: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'", 'https://*.razorpay.com'],
          frameAncestors: ["'none'"],
        },
      },
      crossOriginEmbedderPolicy: false, // Allow Razorpay checkout iframe
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      hsts: enableHsts
        ? {
            maxAge: 31536000,
            includeSubDomains: true,
            preload: true,
          }
        : false,
    })
  );

  // Restrict browser features not used by the web ERP
  app.use((req, res, next) => {
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  // Remove X-Powered-By
  app.disable('x-powered-by');

  // Sanitize MongoDB queries — prevents NoSQL injection
  app.use(
    mongoSanitize({
      replaceWith: '_',
    })
  );

  // Prevent HTTP parameter pollution
  app.use(hpp());

  // Body size limits
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
}
