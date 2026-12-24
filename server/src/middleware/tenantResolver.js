import School from '../models/School.js';
import { runWithTenant } from '../utils/asyncLocalStorage.js';
import logger from '../config/logger.js';

/**
 * Tenant resolver middleware.
 * Derives the school from the Host header.
 * Sets req.school, req.schoolId, and runs the rest of the
 * request inside AsyncLocalStorage tenant context.
 *
 * Reserved subdomains (admin, app) skip tenant resolution.
 */
export function createTenantResolver(env) {
  const rootDomain = env.ROOT_DOMAIN;
  const adminSub = env.APP_ADMIN_SUBDOMAIN;
  const registerSub = env.APP_REGISTER_SUBDOMAIN;
  const reserved = env.RESERVED_SUBDOMAINS;

  return async (req, res, next) => {
    const host = req.hostname || req.headers.host?.split(':')[0];

    if (!host) {
      return res.status(400).json({ success: false, message: 'Missing Host header' });
    }

    // Extract subdomain
    let slug = null;

    if (host === rootDomain || host === `www.${rootDomain}`) {
      // Root domain or www — no tenant
      req.tenantType = 'root';
      return next();
    }

    // Check if host ends with .rootDomain
    const suffix = `.${rootDomain}`;
    if (host.endsWith(suffix)) {
      slug = host.slice(0, host.length - suffix.length).toLowerCase();
    } else if (host.includes('.localhost') || host === 'localhost') {
      // Local dev: slug.localhost or just localhost
      const parts = host.split('.');
      if (parts.length > 1 && parts[parts.length - 1] === 'localhost') {
        slug = parts.slice(0, -1).join('.').toLowerCase();
      } else {
        req.tenantType = 'root';
        return next();
      }
    } else {
      // Could not determine subdomain
      req.tenantType = 'unknown';
      return next();
    }

    // Check reserved subdomains
    if (slug === adminSub) {
      req.tenantType = 'admin';
      return next();
    }

    if (slug === registerSub) {
      req.tenantType = 'register';
      return next();
    }

    if (reserved.has(slug)) {
      if (req.path.startsWith('/api')) {
        return res.status(404).json({ success: false, message: 'Not found' });
      }
      req.tenantType = 'invalid_school';
      return next();
    }

    // Look up the school by slug
    try {
      const school = await School.findOne({ slug });

      if (!school) {
        if (req.path.startsWith('/api')) {
          return res.status(404).json({
            success: false,
            message: 'School not found',
          });
        }
        req.tenantType = 'invalid_school';
        return next();
      }

      req.school = school;
      req.schoolId = school._id;
      req.tenantType = 'school';

      // Run the rest of the middleware/handlers inside tenant context
      runWithTenant({ schoolId: school._id, school }, () => {
        next();
      });
    } catch (err) {
      logger.error({ err, host, slug }, 'Tenant resolution error');
      return res.status(500).json({ success: false, message: 'Internal server error' });
    }
  };
}
