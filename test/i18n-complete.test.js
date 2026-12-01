import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import test from 'node:test';

const catalogs = (locale) => new URL(`../src/i18n/${locale}/`, import.meta.url);
const areas = (locale) => readdirSync(catalogs(locale)).filter((file) => file.endsWith('.js')).sort();

// Shared product names, technical notation and terms spelled the same in both languages.
const shared = {
  about: new Set(['attributions.title', 'publisher.contactUrl']),
  common: new Set(['name', 'brand', 'attribution.tmdbName', 'attribution.tmdb', 'attribution.justwatch', 'attribution.viewTmdb', 'attribution.night', 'attribution.nightLink', 'attribution.nightUrl', 'attribution.tmdbUrl']),
  diagnostics: new Set(['title']),
  search: new Set(['suggestions', 'meta.year']),
  settings: new Set(['theme.auto', 'tmdb.name', 'tmdb.url', 'sa.name', 'sa.url', 'welcome.step1', 'welcome.step1.url', 'welcome.step2.token']),
  title: new Set(['meta.year', 'home.where', 'langs.audio', 'langs.sdh', 'offer.bySource', 'quality.sd', 'quality.hd', 'quality.qhd', 'quality.uhd', 'covered.summary', 'service.label', 'service.service', 'service.services']),
  verdict: new Set(['source.tmdb', 'source.sa']),
};
const placeholders = (value) => [...new Set(value.match(/\{\w+\}/g))].sort();

test('French has the same translation areas as English', () => {
  assert.deepEqual(areas('fr'), areas('en'));
});

for (const file of areas('en')) {
  test(`French has every English key in ${file}`, async () => {
    const { default: en } = await import(new URL(file, catalogs('en')));
    const { default: fr } = await import(new URL(file, catalogs('fr')));
    assert.deepEqual(Object.keys(fr).sort(), Object.keys(en).sort());
    const area = file.slice(0, -3);
    for (const [key, value] of Object.entries(fr)) {
      const label = `${area}.${key}`;
      assert.ok(value.trim(), label);
      assert.deepEqual(placeholders(value), placeholders(en[key]), `${label} placeholders`);
      if (!shared[area]?.has(key)) assert.notEqual(value.trim(), en[key].trim(), label);
    }
  });
}
