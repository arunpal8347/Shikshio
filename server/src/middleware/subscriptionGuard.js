/**
 * Subscription guard middleware.
 * Enforces school status rules after tenant resolution.
 * Must run AFTER tenantResolver.
 */
export function subscriptionGuard(req, res, next) {
  // Only guard API requests; let SPA static files load so browser displays proper status UI
  if (!req.path.startsWith('/api/')) {
    return next();
  }

  // Only applies to school tenant requests
  if (req.tenantType !== 'school' || !req.school) {
    return next();
  }

  const school = req.school;
  const { status } = school;

  // Webhook endpoints and public school-status endpoint always pass through
  if (
    req.path.startsWith('/api/v1/webhooks/') ||
    req.path === '/api/v1/auth/school-status' ||
    req.path === '/api/v1/health'
  ) {
    return next();
  }

  // Active schools pass through
  if (status === 'active') {
    return next();
  }

  // Paused / Suspended: block everything
  if (status === 'paused' || status === 'suspended') {
    return res.status(403).json({
      success: false,
      message: 'This school account is currently unavailable.',
      schoolStatus: status,
    });
  }

  // Expired: block all except school_admin login and renewal routes
  if (status === 'expired') {
    const allowedPaths = [
      '/api/v1/auth/login',
      '/api/v1/auth/admin-otp/request',
      '/api/v1/auth/admin-otp/verify',
      '/api/v1/auth/refresh',
      '/api/v1/auth/logout',
      '/api/v1/auth/change-password',
      '/api/v1/subscription/current',
      '/api/v1/subscription/payments',
      '/api/v1/subscription/renew',
      '/api/v1/subscription/renew/order',
      '/api/v1/subscription/renew/verify',
      '/api/v1/subscription/invoice',
    ];

    const isAllowedPath = allowedPaths.some((p) => req.path.startsWith(p));
    if (isAllowedPath) {
      // For login, we'll check in the auth controller that only school_admin is allowed
      req.schoolExpired = true;
      return next();
    }

    return res.status(402).json({
      success: false,
      message: 'School subscription has expired. Please renew to continue.',
      schoolStatus: 'expired',
    });
  }

  // Pending payment: block everything except webhook callbacks
  if (status === 'pending_payment') {
    return res.status(403).json({
      success: false,
      message: 'School setup is not yet complete.',
      schoolStatus: 'pending_payment',
    });
  }

  next();
}
