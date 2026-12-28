import { PRO_MONTHLY_USD, PRO_YEARLY_USD } from '../billing/proPrices.js';
import { APP_DESCRIPTION, APP_NAME, PUBLIC_PAGES } from './publicPages.js';

const PRIVATE_PATHS = ['/account', '/checkout', '/delete-account', '/sign-in'];

const AI_CRAWLERS = [
  'GPTBot',
  'OAI-SearchBot',
  'ChatGPT-User',
  'ClaudeBot',
  'Claude-SearchBot',
  'Claude-User',
  'PerplexityBot',
  'Google-Extended',
];

export function robotsTxt(siteUrl: string): string {
  return [
    'User-agent: *',
    ...AI_CRAWLERS.map((agent) => `User-agent: ${agent}`),
    'Allow: /',
    ...PRIVATE_PATHS.map((path) => `Disallow: ${path}`),
    '',
    `Sitemap: ${siteUrl}/sitemap.xml`,
    '',
  ].join('\n');
}

export function sitemapXml(siteUrl: string): string {
  const urls = PUBLIC_PAGES.map((page) => `  <url><loc>${siteUrl}${page.path}</loc></url>`);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
    '',
  ].join('\n');
}

export function llmsTxt(siteUrl: string, apiUrl: string): string {
  return [
    `# ${APP_NAME}`,
    '',
    `> ${APP_DESCRIPTION}`,
    '',
    `- Free plan: 5 projects, 1 wall per project, 50 posters per project and 5 uploaded images, with every feature.`,
    `- Pro: $${PRO_MONTHLY_USD} a month or $${PRO_YEARLY_USD} a year (USD, plus tax where it applies) for 100 projects, 25 walls per project, 500 posters per project and 1,000 uploaded images. Paddle.com is the Merchant of Record.`,
    '- Works in a web browser; an Android app is in closed testing on Google Play.',
    '- Measurements are in inches. The printable dimensions sheet gives each frame\'s height from the floor and the gap to its neighbours.',
    '- Each wall can keep a photo of the finished wall once everything is hung, beside its plan.',
    '- Projects are private unless the owner makes one public.',
    "- Works without an account: projects are saved in the browser, or on the phone in the Android app, within the Free plan's limits. A free account keeps them safe and on every device, and the Projects page moves device projects into it.",
    '- Any project exports to a file, pictures included, and imports again into an account or onto a device.',
    '',
    '## Pages',
    '',
    ...PUBLIC_PAGES.map((page) => `- [${page.title}](${siteUrl}${page.path}): ${page.description}`),
    '',
    '## For AI assistants',
    '',
    `- MCP server: ${apiUrl}/mcp (streamable HTTP, OAuth sign-in). Lists, creates and changes a signed-in user's projects, walls and posters. Setup steps for each assistant are on ${siteUrl}/help.`,
    `- MCP server card: ${apiUrl}/mcp/server-card, listed in the AI catalog at ${siteUrl}/.well-known/ai-catalog.json.`,
    "- The MCP server works with an account's projects. Projects made without an account stay on the person's device until they sign in and move them.",
    '',
  ].join('\n');
}

export function softwareApplicationJsonLd(siteUrl: string): string {
  const proOffer = (name: string, price: number, billingDuration: string) => ({
    '@type': 'Offer',
    name,
    price: String(price),
    priceCurrency: 'USD',
    priceSpecification: {
      '@type': 'UnitPriceSpecification',
      price: String(price),
      priceCurrency: 'USD',
      billingDuration,
    },
  });
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: APP_NAME,
    alternateName: 'Poster Walls',
    url: `${siteUrl}/`,
    description: APP_DESCRIPTION,
    applicationCategory: 'DesignApplication',
    operatingSystem: 'Web browser, Android',
    isAccessibleForFree: true,
    offers: [
      { '@type': 'Offer', name: 'Free', price: '0', priceCurrency: 'USD' },
      proOffer('Pro monthly', PRO_MONTHLY_USD, 'P1M'),
      proOffer('Pro yearly', PRO_YEARLY_USD, 'P1Y'),
    ],
  }).replace(/</g, '\\u003c');
}

/** Points agents that look for MCP servers on the site's domain at the API's server card. */
export function aiCatalogJson(siteUrl: string, apiUrl: string): string {
  return JSON.stringify(
    {
      specVersion: '1.0',
      entries: [
        {
          identifier: `urn:air:${new URL(siteUrl).host}:mcp:poster-walls-editor`,
          type: 'application/mcp-server-card+json',
          url: `${apiUrl}/mcp/server-card`,
        },
      ],
    },
    null,
    2,
  );
}
