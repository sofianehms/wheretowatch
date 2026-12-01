import assert from 'node:assert/strict';
import test from 'node:test';

const areas = ['common', 'search', 'settings', 'banners', 'install', 'country', 'diagnostics'];
const parameters = (text) => [...new Set(Array.from(text.matchAll(/\{(\w+)\}/g), ([, name]) => name))].sort();

for (const area of areas) {
  test(`French ${area} strings match the English dictionary`, async () => {
    const { default: english } = await import(`../src/i18n/en/${area}.js`);
    const { default: french } = await import(`../src/i18n/fr/${area}.js`);

    assert.deepEqual(Object.keys(french).sort(), Object.keys(english).sort(), 'Dictionary keys');
    for (const [key, text] of Object.entries(french)) {
      assert.equal(typeof text, 'string', key);
      assert.ok(text.trim(), `${key} must contain text`);
      assert.deepEqual(parameters(text), parameters(english[key]), `${key} interpolation parameters`);
    }
  });
}
