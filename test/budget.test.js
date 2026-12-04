import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { gzipSync } from 'node:zlib';
import { diskPath, SHELL } from './shell-fixture.js';

// Keep both startup paths moving toward the 50 KB target in NFR-005.
const budgets = { en: 67_500, fr: 73_500 };
const frenchLoader = 'src/i18n/fr-shell.js';
const frenchModules = [
  frenchLoader,
  ...[...readFileSync(frenchLoader, 'utf8').matchAll(/from '\.\/(fr\/[^']+)'/g)]
    .map(([, file]) => `src/i18n/${file}`),
];
// Cached for offline use, but only loaded by the "About and privacy" page, never by the first paint.
const otherPages = new Set(['about.html', 'src/about.js', 'src/render/about.js', 'src/i18n/en/about.js', 'src/i18n/fr/about.js']);
const imageExtension = /\.(?:apng|avif|bmp|gif|ico|jpe?g|png|svgz?|tiff?|webp)$/i;

test('package.json has no runtime dependencies field', () => {
  const manifest = JSON.parse(readFileSync('package.json', 'utf8'));
  assert.ok(!Object.hasOwn(manifest, 'dependencies'), 'Remove the dependencies field from package.json.');
});

for (const [locale, budget] of Object.entries(budgets)) {
  test(`the ${locale} startup shell stays within the gzip budget`, (t) => {
    const files = new Set([...SHELL].map((entry) => diskPath(new URL(entry))));
    for (const file of frenchModules) {
      assert.ok(!files.has(file), `French module in the shared startup shell: ${file}`);
      if (locale === 'fr') files.add(file);
    }
    let bytes = 0;
    for (const file of files) {
      if (!imageExtension.test(file) && !otherPages.has(file)) bytes += gzipSync(readFileSync(file)).length;
    }
    t.diagnostic(`Shell weight (${locale}): ${bytes} / ${budget} bytes gzipped (excluding images).`);
    assert.ok(bytes <= budget, 'The gzipped shell exceeds the weight budget.');
  });
}
