import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig(({ mode }) => {
  const webEnv = loadEnv(mode, process.cwd(), '');
  const rootEnv = loadEnv(mode, path.resolve(process.cwd(), '..'), '');

  const appName = webEnv.VITE_APP_NAME || rootEnv.APP_NAME || 'Shikshio';
  const appTagline = webEnv.VITE_APP_TAGLINE || 'Run your school, simply.';
  const parentCompany = webEnv.VITE_APP_PARENT_COMPANY || rootEnv.APP_PARENT_COMPANY || 'Fluxian';
  const parentUrl = webEnv.VITE_APP_PARENT_URL || rootEnv.APP_PARENT_URL || 'https://fluxian.in';
  const supportEmail = webEnv.VITE_APP_SUPPORT_EMAIL || rootEnv.APP_SUPPORT_EMAIL || 'admin@shikshio.in';
  const rootDomain = webEnv.VITE_ROOT_DOMAIN || rootEnv.ROOT_DOMAIN || 'localhost';
  const protocol = rootEnv.FRONTEND_PROTOCOL || (rootDomain === 'localhost' ? 'http' : 'https');
  const superAdminApiPrefix = webEnv.VITE_SUPER_ADMIN_API_PREFIX || rootEnv.SUPER_ADMIN_API_PREFIX || 'sa-api-k7m2x9p4v3q8';
  const superAdminPortalPath = webEnv.VITE_SUPER_ADMIN_PORTAL_PATH || rootEnv.SUPER_ADMIN_PORTAL_PATH || 'sa-portal-x9m4v7k2q8p3';
  const portSuffix = rootDomain === 'localhost' ? `:${rootEnv.PORT || 5000}` : '';
  const siteOrigin = `${protocol}://${rootDomain}${portSuffix}`;

  return {
    plugins: [
      react(),
      {
        name: 'html-seo-env-transform',
        transformIndexHtml(html) {
          return html
            .replace(/__APP_NAME__/g, appName)
            .replace(/__APP_TAGLINE__/g, appTagline)
            .replace(/__APP_PARENT_COMPANY__/g, parentCompany)
            .replace(/__APP_PARENT_URL__/g, parentUrl)
            .replace(/__SITE_ORIGIN__/g, siteOrigin);
        },
      },
    ],
    build: {
      sourcemap: false,
    },
    define: {
      'import.meta.env.VITE_APP_NAME': JSON.stringify(appName),
      'import.meta.env.VITE_APP_TAGLINE': JSON.stringify(appTagline),
      'import.meta.env.VITE_APP_PARENT_COMPANY': JSON.stringify(parentCompany),
      'import.meta.env.VITE_APP_PARENT_URL': JSON.stringify(parentUrl),
      'import.meta.env.VITE_APP_SUPPORT_EMAIL': JSON.stringify(supportEmail),
      'import.meta.env.VITE_ROOT_DOMAIN': JSON.stringify(rootDomain),
      'import.meta.env.VITE_SUPER_ADMIN_API_PREFIX': JSON.stringify(superAdminApiPrefix),
      'import.meta.env.VITE_SUPER_ADMIN_PORTAL_PATH': JSON.stringify(superAdminPortalPath),
    },
    server: {
      port: 3000,
      host: true,
      proxy: {
        '/api': {
          target: 'http://127.0.0.1:5000',
          changeOrigin: false, // Preserve exact <slug>.localhost Host header for tenant resolution
        },
      },
    },
  };
});
