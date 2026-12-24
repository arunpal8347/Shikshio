export const env = {
  APP_NAME: import.meta.env.VITE_APP_NAME || 'Shikshio',
  APP_TAGLINE: import.meta.env.VITE_APP_TAGLINE || 'Run your school, simply.',
  APP_LOGO: '/shikshio-logo.jpg',
  APP_PARENT_COMPANY: import.meta.env.VITE_APP_PARENT_COMPANY || 'Fluxian',
  APP_PARENT_URL: import.meta.env.VITE_APP_PARENT_URL || 'https://fluxian.in',
  ROOT_DOMAIN: import.meta.env.VITE_ROOT_DOMAIN || 'localhost',
  ADMIN_SUBDOMAIN: import.meta.env.VITE_APP_ADMIN_SUBDOMAIN || 'admin',
  REGISTER_SUBDOMAIN: import.meta.env.VITE_APP_REGISTER_SUBDOMAIN || 'app',
  API_BASE_URL: import.meta.env.VITE_API_URL || '/api/v1',
  API_URL: import.meta.env.VITE_API_URL || '/api/v1',
};
