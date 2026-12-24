import Constants from 'expo-constants';

const extra = Constants.expoConfig?.extra || {};

export const config = {
  APP_NAME: extra.appName || 'Shikshio',
  APP_TAGLINE: extra.appTagline || 'Run your school, simply.',
  ROOT_DOMAIN: extra.rootDomain || 'localhost:5000',
  APP_PARENT_COMPANY: extra.parentCompany || 'Fluxian',
  APP_PARENT_URL: extra.parentUrl || 'https://fluxian.in',
  DEFAULT_PROTOCOL: extra.rootDomain?.includes('localhost') ? 'http' : 'https',
};
