import { useEffect } from 'react';
import { env } from '../config/env.js';

function setMetaTag(selector, attrName, attrVal, content) {
  let tag = document.head.querySelector(selector);
  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute(attrName, attrVal);
    document.head.appendChild(tag);
  }
  tag.setAttribute('content', content);
}

/**
 * Updates document title, meta description, canonical link, and social preview tags per route.
 */
export function Seo({ title, description, path = '/', noIndex = false }) {
  useEffect(() => {
    const fullTitle = title ? `${title} | ${env.APP_NAME}` : `${env.APP_NAME} — ${env.APP_TAGLINE}`;
    const desc =
      description ||
      `${env.APP_NAME}: ${env.APP_TAGLINE} Multi-tenant School ERP SaaS with online fees, attendance calendar, report cards, ID cards & mobile app.`;

    const origin = window.location.origin;
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    const canonicalUrl = `${origin}${cleanPath}`;

    document.title = fullTitle;
    setMetaTag('meta[name="description"]', 'name', 'description', desc);
    setMetaTag('meta[name="robots"]', 'name', 'robots', noIndex ? 'noindex, nofollow' : 'index, follow');

    setMetaTag('meta[property="og:title"]', 'property', 'og:title', fullTitle);
    setMetaTag('meta[property="og:description"]', 'property', 'og:description', desc);
    setMetaTag('meta[property="og:url"]', 'property', 'og:url', canonicalUrl);
    setMetaTag('meta[property="og:image"]', 'property', 'og:image', `${origin}${env.APP_LOGO}`);

    setMetaTag('meta[name="twitter:title"]', 'name', 'twitter:title', fullTitle);
    setMetaTag('meta[name="twitter:description"]', 'name', 'twitter:description', desc);
    setMetaTag('meta[name="twitter:image"]', 'name', 'twitter:image', `${origin}${env.APP_LOGO}`);

    let canonical = document.head.querySelector('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.setAttribute('rel', 'canonical');
      document.head.appendChild(canonical);
    }
    canonical.setAttribute('href', canonicalUrl);
  }, [title, description, path, noIndex]);

  return null;
}
