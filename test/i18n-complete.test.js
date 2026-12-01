import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import test from 'node:test';

const catalogs = (locale) => new URL(`../src/i18n/${locale}/`, import.meta.url);
const areas = (locale) => readdirSync(catalogs(locale)).filter((file) => file.endsWith('.js')).sort();

test('French has the same translation areas as English', () => {
  assert.deepEqual(areas('fr'), areas('en'));
});

for (const file of areas('en')) {
  test(`French has every English key in ${file}`, async () => {
    const { default: en } = await import(new URL(file, catalogs('en')));
    const { default: fr } = await import(new URL(file, catalogs('fr')));
    assert.deepEqual(Object.keys(fr).sort(), Object.keys(en).sort());
    for (const [key, value] of Object.entries(fr)) assert.ok(value.trim(), key);
  });
}
