import { describe, expect, it } from 'vitest';
import { PUBLIC_PAGES } from './publicPages.js';
import { llmsTxt, robotsTxt, sitemapXml, softwareApplicationJsonLd } from './siteFiles.js';

const SITE = 'https://poster-editor.example';

describe('site files', () => {
  it('lets the AI crawlers in and points them at the sitemap', () => {
    const robots = robotsTxt(SITE);
    for (const agent of ['GPTBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended']) {
      expect(robots).toContain(`User-agent: ${agent}\n`);
    }
    expect(robots).toContain('Disallow: /account\n');
    expect(robots).toContain(`Sitemap: ${SITE}/sitemap.xml`);
  });

  it('lists every public page in the sitemap and llms.txt', () => {
    const sitemap = sitemapXml(SITE);
    const llms = llmsTxt(SITE, 'https://api.example');
    for (const page of PUBLIC_PAGES) {
      expect(sitemap).toContain(`<loc>${SITE}${page.path}</loc>`);
      expect(llms).toContain(`(${SITE}${page.path})`);
    }
    expect(llms).toContain('https://api.example/mcp');
  });

  it('describes the app as free with the Pro offers', () => {
    const app = JSON.parse(softwareApplicationJsonLd(SITE)) as { offers: { price: string }[] };
    expect(app.offers.map((offer) => offer.price)).toEqual(['0', '4', '36']);
  });
});
