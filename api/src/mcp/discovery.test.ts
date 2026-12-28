import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';

beforeEach(() => {
  vi.stubEnv('API_ORIGIN', 'https://api.example.test');
  vi.stubEnv('COGNITO_DOMAIN', 'https://login.example.test');
  vi.stubEnv('MCP_CLIENT_ID', 'mcp-client');
  vi.stubEnv('WEB_ORIGIN', 'https://site.example.test');
});
afterEach(() => {
  vi.unstubAllEnvs();
});

const verify = async () => {
  throw new Error('not used');
};

describe('MCP server discovery', () => {
  it('serves a public server card naming the streamable HTTP endpoint', async () => {
    const res = await createApp({ verify }).request('/mcp/server-card', { headers: { Origin: 'https://agent.example.test' } });
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('application/mcp-server-card+json');
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
    const card = (await res.json()) as { name: string; remotes: { type: string; url: string }[]; websiteUrl: string };
    expect(card.name).toMatch(/^[a-zA-Z0-9.-]+\/[a-zA-Z0-9._-]+$/);
    expect(card.remotes).toEqual([expect.objectContaining({ type: 'streamable-http', url: 'https://api.example.test/mcp' })]);
    expect(card.websiteUrl).toBe('https://site.example.test/help');
  });

  it('lists the card in an AI catalog', async () => {
    const res = await createApp({ verify }).request('/.well-known/ai-catalog.json');
    expect(res.headers.get('Content-Type')).toBe('application/ai-catalog+json');
    expect(await res.json()).toEqual({
      specVersion: '1.0',
      entries: [
        {
          identifier: 'urn:air:site.example.test:mcp:poster-walls-editor',
          type: 'application/mcp-server-card+json',
          url: 'https://api.example.test/mcp/server-card',
        },
      ],
    });
  });
});
