import { renderToString } from 'react-dom/server';
import { Link, StaticRouter } from 'react-router';
import { SiteFooter } from '../components/SiteFooter.js';
import type { PublicPage } from '../seo/PublicPage.js';
import { PUBLIC_PAGES } from '../seo/publicPages.js';
import { aiCatalogJson, llmsTxt, robotsTxt, sitemapXml, softwareApplicationJsonLd } from '../seo/siteFiles.js';
import type { PrerenderedPage } from './PrerenderedPage.js';

function requiredEnv(name: string, value: string | undefined): string {
  if (value === undefined || value === '') throw new Error(`Missing ${name}; the prerender build needs it.`);
  return value.replace(/\/$/, '');
}

const siteUrl = requiredEnv('VITE_SITE_URL', import.meta.env.VITE_SITE_URL);
const apiUrl = requiredEnv('VITE_API_URL', import.meta.env.VITE_API_URL);

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function head(page: PublicPage): string {
  const url = `${siteUrl}${page.path}`;
  const tags = [
    `<title>${escapeHtml(page.title)}</title>`,
    `<meta name="description" content="${escapeHtml(page.description)}" />`,
    `<link rel="canonical" href="${url}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:title" content="${escapeHtml(page.title)}" />`,
    `<meta property="og:description" content="${escapeHtml(page.description)}" />`,
    `<meta property="og:url" content="${url}" />`,
  ];
  if (page.path === '/') {
    tags.push(`<script type="application/ld+json">${softwareApplicationJsonLd(siteUrl)}</script>`);
  }
  return tags.join('\n    ');
}

function body(page: PublicPage): string {
  return renderToString(
    <StaticRouter location={page.path}>
      <header className="masthead">
        <Link to="/">Poster Walls</Link>
        <span className="masthead__spacer" />
      </header>
      {page.element}
      <SiteFooter />
    </StaticRouter>,
  );
}

export function renderPages(): PrerenderedPage[] {
  return PUBLIC_PAGES.map((page) => ({ path: page.path, head: head(page), body: body(page) }));
}

export function siteFiles(): Record<string, string> {
  return {
    'robots.txt': robotsTxt(siteUrl),
    'sitemap.xml': sitemapXml(siteUrl),
    'llms.txt': llmsTxt(siteUrl, apiUrl),
    '.well-known/ai-catalog.json': aiCatalogJson(siteUrl, apiUrl),
  };
}
