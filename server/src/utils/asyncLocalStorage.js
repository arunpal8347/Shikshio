import { AsyncLocalStorage } from 'async_hooks';

// Stores the current tenant context { schoolId, school } per request
export const tenantStore = new AsyncLocalStorage();

/**
 * Get the current tenant context from AsyncLocalStorage.
 * @returns {{ schoolId: string, school: object } | undefined}
 */
export function getTenantContext() {
  return tenantStore.getStore();
}

/**
 * Run a function within a tenant context.
 * @param {{ schoolId: string, school: object }} context
 * @param {Function} fn
 */
export function runWithTenant(context, fn) {
  return tenantStore.run(context, fn);
}
