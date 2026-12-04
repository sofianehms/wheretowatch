import assert from 'node:assert/strict';
import test from 'node:test';

import { verdictText } from '../src/core/verdict.js';
import enAbout from '../src/i18n/en/about.js';
import enTitle from '../src/i18n/en/title.js';
import enVerdict from '../src/i18n/en/verdict.js';
import frAbout from '../src/i18n/fr/about.js';
import frTitle from '../src/i18n/fr/title.js';
import frVerdict from '../src/i18n/fr/verdict.js';
import { loadLocale, setLocale, t } from '../src/i18n/strings.js';

const parameters = (text) => [...text.matchAll(/\{(\w+)\}/g)].map(([, name]) => name).sort();
const absoluteWording = /(?<!\p{L})(?:nulle[\s-]+part|jamais|où\s+que\s+ce\s+soit)\b|\baucune?\s+(?:pays|endroit|région)\b(?!\s+couverte?\b)|\b(?:introuvables?|(?:non|pas)[\s-]+trouvée?s?)\s+partout\b/iu;

await loadLocale('fr');

test('the absolute wording check recognizes unqualified French claims', () => {
  for (const text of [
    'Ce titre n’est disponible nulle part.',
    'Ce titre ne sera jamais disponible.',
    'Ce titre n’a été trouvé dans aucun pays.',
    'Ce titre est introuvable où que ce soit.',
    "Aucune offre n'a été trouvée dans aucune région.",
    'Ce titre n’est disponible dans aucun endroit.',
    'Ce titre est introuvable partout.',
  ]) {
    assert.match(text, absoluteWording);
  }
  for (const text of ['Non trouvé dans 2 pays couverts.', 'Non trouvé dans aucun pays couvert.']) {
    assert.doesNotMatch(text, absoluteWording);
  }
});

for (const [area, en, fr] of [
  ['title', enTitle, frTitle],
  ['verdict', enVerdict, frVerdict],
  ['about', enAbout, frAbout],
]) {
  test(`French ${area} matches the English keys and parameters`, () => {
    assert.deepEqual(Object.keys(fr).sort(), Object.keys(en).sort());
    for (const [key, value] of Object.entries(fr)) {
      assert.ok(value.trim(), key);
      assert.deepEqual(parameters(value), parameters(en[key]), key);
    }
  });
}

test('French verdicts avoid absolute claims', () => {
  for (const [area, messages] of [['verdict', frVerdict], ['title', frTitle]]) {
    for (const [key, value] of Object.entries(messages)) {
      assert.doesNotMatch(value, absoluteWording, `${area}.${key}`);
    }
  }
});

const fetchedAt = '2026-11-21T12:00:00Z';
const perSourceNotes = [{ source: 'tmdb', status: 'offers', fetchedAt }];
const baseVerdict = { service: 'Netflix', count: 2, confirmedCount: 0, fetchedAt, perSourceNotes };

test('each French verdict shows the country count and retrieval date when known', (context) => {
  setLocale('fr');
  context.after(() => setLocale('en'));
  for (const [kind, count, wording] of [
    ['available', 2, /Disponible sur Netflix dans 2 pays\./],
    ['notFound', 1, /Non trouvé sur Netflix dans 1 pays couvert\./],
    ['notFound', 2, /Non trouvé sur Netflix dans 2 pays couverts\./],
    ['insufficient', 0, /Couverture des données : 0 pays\./],
  ]) {
    const notes = kind === 'insufficient' ? [{ ...perSourceNotes[0], status: 'empty' }] : perSourceNotes;
    const text = verdictText({ ...baseVerdict, kind, count, perSourceNotes: notes }, t);
    assert.match(text, wording);
    assert.match(text, /JustWatch via TMDB : données récupérées le 21 nov\. 2026/);
    assert.doesNotMatch(text, absoluteWording);
  }
});

test('French verdicts report missing coverage or retrieval data without inventing them', (context) => {
  setLocale('fr');
  context.after(() => setLocale('en'));
  for (const kind of ['available', 'notFound', 'insufficient']) {
    const text = verdictText({
      ...baseVerdict, kind, count: null, perSourceNotes: [{ ...perSourceNotes[0], coverage: 'unknown' }],
    }, t);
    assert.match(text, /couverture inconnue/);
    assert.match(text, /données récupérées le 21 nov\. 2026/);
    assert.doesNotMatch(text, /\d+ pays/);
  }
  const text = verdictText({ ...baseVerdict, kind: 'insufficient', count: 0, fetchedAt: null, perSourceNotes: [] }, t);
  assert.match(text, /0 pays/);
  assert.match(text, /Aucune donnée de disponibilité n’a été récupérée/);
  assert.doesNotMatch(text, /récupérées le/);
});
