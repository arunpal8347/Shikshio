/**
 * RBAC middleware factory.
 * Restricts access to specific roles.
 *
 * Usage:
 *   router.get('/admin-only', authenticate(env), requireRole('school_admin'), handler);
 *   router.get('/multi-role', authenticate(env), requireRole('school_admin', 'accountant'), handler);
 */
export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Access denied: insufficient permissions',
      });
    }

    next();
  };
}

/**
 * Require that the request is for a specific tenant type.
 */
export function requireTenantType(...types) {
  return (req, res, next) => {
    if (!types.includes(req.tenantType)) {
      return res.status(403).json({
        success: false,
        message: 'Access denied',
      });
    }
    next();
  };
}
