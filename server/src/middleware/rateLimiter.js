import rateLimit, { MemoryStore } from 'express-rate-limit';

const activeStores = [];

function createTrackedLimiter(options) {
  const store = new MemoryStore();
  activeStores.push(store);
  return rateLimit({
    standardHeaders: true,
    legacyHeaders: false,
    store,
    ...options,
  });
}

export function resetAllRateLimiters() {
  for (const store of activeStores) {
    if (typeof store.resetAll === 'function') {
      store.resetAll();
    }
  }
}

function getLimit(prodMax, testMax = 100000) {
  return () => {
    if (process.env.FORCE_RATE_LIMIT === 'true') {
      return prodMax;
    }
    return process.env.NODE_ENV === 'test' ? testMax : prodMax;
  };
}

/**
 * Global API rate limiter — protects all /api endpoints against abuse.
 */
export const globalLimiter = createTrackedLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: getLimit(1000),
  message: {
    success: false,
    message: 'Too many requests, please try again later.',
  },
});

/**
 * Login rate limiter — strict per IP.
 */
export const loginLimiter = createTrackedLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: getLimit(20),
  message: {
    success: false,
    message: 'Too many login attempts, please try again later.',
  },
});

/**
 * Email OTP request limiter — prevents inbox spam and brute-force setup.
 */
export const otpRequestLimiter = createTrackedLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: getLimit(5),
  message: {
    success: false,
    message: 'Too many OTP requests, please try again later.',
  },
});

/**
 * Token refresh rate limiter.
 */
export const refreshLimiter = createTrackedLimiter({
  windowMs: 15 * 60 * 1000,
  limit: getLimit(60),
  message: {
    success: false,
    message: 'Too many token refresh attempts, please try again later.',
  },
});

/**
 * Password change / forgot / reset rate limiter.
 */
export const passwordChangeLimiter = createTrackedLimiter({
  windowMs: 15 * 60 * 1000,
  limit: getLimit(10),
  message: {
    success: false,
    message: 'Too many password change attempts, please try again later.',
  },
});

/**
 * Public registration / slug-check rate limiter.
 */
export const registerLimiter = createTrackedLimiter({
  windowMs: 15 * 60 * 1000,
  limit: getLimit(30),
  message: {
    success: false,
    message: 'Too many registration requests, please try again later.',
  },
});

/**
 * Bulk upload rate limiter.
 */
export const bulkUploadLimiter = createTrackedLimiter({
  windowMs: 60 * 60 * 1000, // 1 hour
  limit: getLimit(10),
  message: {
    success: false,
    message: 'Too many bulk upload attempts, please try again later.',
  },
});

/**
 * Payment order creation rate limiter.
 */
export const paymentOrderLimiter = createTrackedLimiter({
  windowMs: 15 * 60 * 1000,
  limit: getLimit(20),
  message: {
    success: false,
    message: 'Too many payment requests, please try again later.',
  },
});

/**
 * Payment verification rate limiter.
 */
export const paymentVerifyLimiter = createTrackedLimiter({
  windowMs: 15 * 60 * 1000,
  limit: getLimit(30),
  message: {
    success: false,
    message: 'Too many payment verification requests, please try again later.',
  },
});

/**
 * General mutating API route rate limiter (POST/PUT/PATCH/DELETE).
 */
export const apiWriteLimiter = createTrackedLimiter({
  windowMs: 15 * 60 * 1000,
  limit: getLimit(300),
  message: {
    success: false,
    message: 'Too many write requests, please slow down.',
  },
});

/**
 * Webhook rate limiter — generous for Razorpay retries.
 */
export const webhookLimiter = createTrackedLimiter({
  windowMs: 1 * 60 * 1000, // 1 minute
  limit: getLimit(100),
  message: {
    success: false,
    message: 'Too many webhook calls.',
  },
});
