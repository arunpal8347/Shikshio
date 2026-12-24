/**
 * Load the Razorpay Checkout SDK dynamically if not already attached to window.
 */
export function ensureRazorpayLoaded() {
  if (typeof window !== 'undefined' && window.Razorpay) {
    return Promise.resolve(window.Razorpay);
  }

  return new Promise((resolve, reject) => {
    const existing = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
    if (existing) {
      if (window.Razorpay) return resolve(window.Razorpay);
      existing.addEventListener('load', () => resolve(window.Razorpay), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Razorpay Checkout SDK')), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => {
      if (window.Razorpay) resolve(window.Razorpay);
      else reject(new Error('Razorpay SDK loaded but window.Razorpay is unavailable'));
    };
    script.onerror = () => reject(new Error('Unable to load Razorpay Checkout SDK. Check your internet connection or ad-blocker.'));
    document.head.appendChild(script);
  });
}
