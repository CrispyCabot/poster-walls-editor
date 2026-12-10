import { describe, expect, it } from 'vitest';
import { apiAfterBundling } from '../lib/constructs/api.js';

describe('apiAfterBundling', () => {
  it('copies the resvg wasm package after npm install, which would prune it', () => {
    const commands = apiAfterBundling('/in', '/out');
    const install = commands.findIndex((c) => c.startsWith('npm install'));
    const copy = commands.findIndex((c) => c.includes('/out/node_modules/@resvg/resvg-wasm'));
    expect(install).toBeGreaterThanOrEqual(0);
    expect(copy).toBeGreaterThan(install);
  });
});
