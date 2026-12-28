import { SUPPORTED_PROTOCOL_VERSIONS } from '@modelcontextprotocol/sdk/types.js';
import type { Context, Hono } from 'hono';
import type { AuthedEnv } from '../auth.js';
import { McpNotConfiguredError, mcpConfig } from './config.js';

export const MCP_SERVER_NAME = 'poster-walls-editor';
export const MCP_SERVER_VERSION = '1.0.0';

const SERVER_CARD_SCHEMA = 'https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json';
const SERVER_CARD_TYPE = 'application/mcp-server-card+json';
const AI_CATALOG_TYPE = 'application/ai-catalog+json';

export const serverCardUrl = (apiOrigin: string) => `${apiOrigin}/mcp/server-card`;

/** Public, read-only metadata, so any site or agent may read it (MCP Server Cards, SEP-2127). */
function publicJson(c: Context, body: unknown, type: string): Response {
  c.header('Access-Control-Allow-Origin', '*');
  c.header('Cache-Control', 'public, max-age=3600');
  return c.body(JSON.stringify(body), 200, { 'Content-Type': type });
}

export function serverCard(apiOrigin: string, websiteUrl: string) {
  return {
    $schema: SERVER_CARD_SCHEMA,
    name: `dev.chrisbridewell.poster-editor/${MCP_SERVER_NAME}`,
    version: MCP_SERVER_VERSION,
    title: 'Poster Walls Editor',
    description: 'Plan gallery walls to scale: projects, walls, posters, placements, snapshots and printouts.',
    websiteUrl: `${websiteUrl}/help`,
    repository: { url: 'https://github.com/CrispyCabot/poster-walls-editor', source: 'github' },
    remotes: [{ type: 'streamable-http', url: `${apiOrigin}/mcp`, supportedProtocolVersions: SUPPORTED_PROTOCOL_VERSIONS }],
  };
}

export function aiCatalog(siteHost: string, cardUrl: string) {
  return {
    specVersion: '1.0',
    entries: [{ identifier: `urn:air:${siteHost}:mcp:${MCP_SERVER_NAME}`, type: SERVER_CARD_TYPE, url: cardUrl }],
  };
}

export function registerDiscoveryRoutes(app: Hono<AuthedEnv>): void {
  const configured = (c: Context) => {
    const webOrigin = process.env.WEB_ORIGIN;
    if (webOrigin === undefined) return c.json({ error: { code: 'not_configured', message: 'WEB_ORIGIN is not set' } }, 503);
    try {
      return { apiOrigin: mcpConfig().apiOrigin, webOrigin };
    } catch (err) {
      if (!(err instanceof McpNotConfiguredError)) throw err;
      return c.json({ error: { code: 'not_configured', message: err.message } }, 503);
    }
  };

  app.get('/mcp/server-card', (c) => {
    const cfg = configured(c);
    if (cfg instanceof Response) return cfg;
    return publicJson(c, serverCard(cfg.apiOrigin, cfg.webOrigin), SERVER_CARD_TYPE);
  });

  app.get('/.well-known/ai-catalog.json', (c) => {
    const cfg = configured(c);
    if (cfg instanceof Response) return cfg;
    return publicJson(c, aiCatalog(new URL(cfg.webOrigin).host, serverCardUrl(cfg.apiOrigin)), AI_CATALOG_TYPE);
  });
}
