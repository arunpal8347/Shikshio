import { z } from 'zod';

// Reserved subdomains
let reservedSlugs = new Set([
  'admin', 'app', 'www', 'api', 'mail', 'ftp', 'smtp', 'pop', 'imap',
  'ns1', 'ns2', 'cdn', 'static', 'assets', 'media',
  'blog', 'docs', 'help', 'support', 'status',
  'dev', 'staging', 'test', 'demo',
]);

export function setReservedSlugs(slugs) {
  reservedSlugs = slugs instanceof Set ? slugs : new Set(slugs);
}

export const slugSchema = z
  .string()
  .min(3, 'Slug must be at least 3 characters')
  .max(30, 'Slug must be at most 30 characters')
  .regex(
    /^[a-z0-9][a-z0-9-]*[a-z0-9]$/,
    'Slug must be lowercase letters, digits and hyphens, start and end with a letter or digit'
  )
  .regex(
    /^(?!.*--)/,
    'Slug cannot contain consecutive hyphens'
  )
  .refine(
    (slug) => !reservedSlugs.has(slug),
    { message: 'This subdomain is reserved and cannot be used' }
  );

export function isValidSlug(slug) {
  const result = slugSchema.safeParse(slug);
  return { valid: result.success, error: result.error?.issues?.[0]?.message };
}
