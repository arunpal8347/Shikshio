export const env = {
  APP_NAME: import.meta.env.VITE_APP_NAME || 'Shikshio',
  APP_TAGLINE: import.meta.env.VITE_APP_TAGLINE || 'Run your school, simply.',
  APP_LOGO: '/shikshio-logo.jpg',
  APP_PARENT_COMPANY: import.meta.env.VITE_APP_PARENT_COMPANY || 'Fluxian',
  APP_PARENT_URL: import.meta.env.VITE_APP_PARENT_URL || 'https://fluxian.in',
  ROOT_DOMAIN: import.meta.env.VITE_ROOT_DOMAIN || 'localhost',
  ADMIN_SUBDOMAIN: import.meta.env.VITE_APP_ADMIN_SUBDOMAIN || 'admin',
  REGISTER_SUBDOMAIN: import.meta.env.VITE_APP_REGISTER_SUBDOMAIN || 'app',
  SUPER_ADMIN_API_PREFIX: import.meta.env.VITE_SUPER_ADMIN_API_PREFIX || 'sa-api-k7m2x9p4v3q8',
  SUPER_ADMIN_PORTAL_PATH: import.meta.env.VITE_SUPER_ADMIN_PORTAL_PATH || 'sa-portal-x9m4v7k2q8p3',
  API_BASE_URL: import.meta.env.VITE_API_URL || '/api/v1',
  API_URL: import.meta.env.VITE_API_URL || '/api/v1',
};
