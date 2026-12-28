import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const appDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(appDir, 'dist');
const { renderPages, siteFiles } = await import(pathToFileURL(join(appDir, 'dist-prerender', 'entry.js')).href);

const shell = readFileSync(join(dist, 'index.html'), 'utf8');
const titleTag = /<title>[^<]*<\/title>/;
const emptyRoot = '<div id="root"></div>';
if (!titleTag.test(shell) || !shell.includes(emptyRoot)) throw new Error('dist/index.html has no <title> or empty #root to fill');

for (const page of renderPages()) {
  const file = join(dist, '_pages', page.path === '/' ? 'index.html' : `${page.path}.html`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, shell.replace(titleTag, page.head).replace(emptyRoot, `<div id="root">${page.body}</div>`));
}

for (const [name, content] of Object.entries(siteFiles())) {
  mkdirSync(dirname(join(dist, name)), { recursive: true });
  writeFileSync(join(dist, name), content);
}
