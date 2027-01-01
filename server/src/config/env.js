import { z } from 'zod';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import path from 'path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const envSchema = z.object({
  // Branding & Invoice Issuer
  APP_NAME: z.string().min(1, 'APP_NAME is required'),
  APP_PARENT_COMPANY: z.string().min(1).default('Fluxian'),
  APP_PARENT_URL: z.string().url().default('https://fluxian.in'),
  APP_SUPPORT_EMAIL: z.string().email('APP_SUPPORT_EMAIL must be a valid email'),
  APP_OWNER_NAME: z.string().optional().default(''),
  APP_COMPANY_PHONE: z.string().optional().default(''),
  APP_COMPANY_ADDRESS: z.string().optional().default(''),
  APP_COMPANY_GSTIN: z.string().optional().default(''),

  // Domains
  ROOT_DOMAIN: z.string().min(1, 'ROOT_DOMAIN is required'),
  APP_ADMIN_SUBDOMAIN: z.string().min(1).default('admin'),
  APP_REGISTER_SUBDOMAIN: z.string().min(1).default('app'),
  API_SUBDOMAIN_MODE: z.enum(['same']).default('same'),
  FRONTEND_PROTOCOL: z.enum(['http', 'https']).default('https'),

  // Server
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGO_URI: z.string().min(1, 'MONGO_URI is required'),
  REDIS_URL: z.string().min(1, 'REDIS_URL is required'),

  // Auth
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
  JWT_ACCESS_EXPIRES: z.string().default('15m'),
  JWT_REFRESH_EXPIRES: z.string().default('7d'),
  ENCRYPTION_KEY: z.string().length(64, 'ENCRYPTION_KEY must be a 32-byte hex string (64 hex chars)'),

  // Security tuning
  DEFAULT_PASSWORD_VALID_DAYS: z.coerce.number().int().positive().default(30),
  MAX_LOGIN_ATTEMPTS: z.coerce.number().int().positive().default(5),
  LOGIN_LOCK_MINUTES: z.coerce.number().int().positive().default(15),

  // Owner Razorpay
  OWNER_RAZORPAY_KEY_ID: z.string().min(1, 'OWNER_RAZORPAY_KEY_ID is required'),
  OWNER_RAZORPAY_KEY_SECRET: z.string().min(1, 'OWNER_RAZORPAY_KEY_SECRET is required'),
  OWNER_RAZORPAY_WEBHOOK_SECRET: z.string().min(1, 'OWNER_RAZORPAY_WEBHOOK_SECRET is required'),

  // Seed
  SUPERADMIN_EMAIL: z.string().email('SUPERADMIN_EMAIL must be a valid email'),
  SUPERADMIN_PASSWORD: z.string().optional().default(''),

  // Email (SMTP + optional HTTPS APIs for platforms like Render Free Tier that block SMTP ports)
  SMTP_HOST: z.string().min(1, 'SMTP_HOST is required'),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_USER: z.string().min(1, 'SMTP_USER is required'),
  SMTP_PASS: z.string().min(1, 'SMTP_PASS is required'),
  EMAIL_FROM: z.string().min(1, 'EMAIL_FROM is required'),
  RESEND_API_KEY: z.string().optional().default(''),
  BREVO_API_KEY: z.string().optional().default(''),

  // Optional: Super Admin secret API prefix (randomized in production to prevent route guessing)
  SUPER_ADMIN_API_PREFIX: z.string().regex(/^[a-z0-9-]+$/).min(4).optional(),

  // Optional: Cloudinary
  CLOUDINARY_CLOUD_NAME: z.string().optional().default(''),
  CLOUDINARY_API_KEY: z.string().optional().default(''),
  CLOUDINARY_API_SECRET: z.string().optional().default(''),
});

let env;

try {
  env = envSchema.parse(process.env);
} catch (error) {
  if (error instanceof z.ZodError) {
    const missing = error.issues.map(
      (issue) => `  ✗ ${issue.path.join('.')}: ${issue.message}`
    );
    console.error('\n╔══════════════════════════════════════════════╗');
    console.error('║   Environment validation failed!              ║');
    console.error('╚══════════════════════════════════════════════╝\n');
    console.error(missing.join('\n'));
    console.error('\nCheck your .env file. See .env.example for reference.\n');
    process.exit(1);
  }
  throw error;
}

// Derived values
env.isProduction = env.NODE_ENV === 'production';
env.isTest = env.NODE_ENV === 'test';
env.isDevelopment = env.NODE_ENV === 'development';
env.SUPER_ADMIN_API_PREFIX = env.SUPER_ADMIN_API_PREFIX || (env.isTest ? 'super-admin' : 'sa-api-k7m2x9p4v3q8');

// Build base URLs
env.buildSchoolUrl = (slug) =>
  `${env.FRONTEND_PROTOCOL}://${slug}.${env.ROOT_DOMAIN}`;
env.adminUrl = `${env.FRONTEND_PROTOCOL}://${env.APP_ADMIN_SUBDOMAIN}.${env.ROOT_DOMAIN}`;
env.registerUrl = `${env.FRONTEND_PROTOCOL}://${env.APP_REGISTER_SUBDOMAIN}.${env.ROOT_DOMAIN}`;

// Reserved subdomains that schools cannot use
env.RESERVED_SUBDOMAINS = new Set([
  env.APP_ADMIN_SUBDOMAIN,
  env.APP_REGISTER_SUBDOMAIN,
  'www', 'api', 'mail', 'ftp', 'smtp', 'pop', 'imap',
  'ns1', 'ns2', 'cdn', 'static', 'assets', 'media',
  'blog', 'docs', 'help', 'support', 'status',
  'dev', 'staging', 'test', 'demo',
]);

export default env;
