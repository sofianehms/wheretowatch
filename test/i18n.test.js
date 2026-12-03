import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'acorn';

import {
  applyLocale, applyStaticStrings, chooseLocale, compareText, createDictionaryLoader, countryName, formatDate, getLocale, languageName, localized, loadLocale, setLocale, t,
} from '../src/i18n/strings.js';
import frAbout from '../src/i18n/fr/about.js';
import frCommon from '../src/i18n/fr/common.js';
import { createSettings } from '../src/settings/keys.js';

await loadLocale('fr');

test('a failed dictionary download can be retried with a fresh request', async () => {
  const attempts = [];
  const stored = [];
  let online = false;
  const load = createDictionaryLoader((attempt) => {
    attempts.push(attempt);
    return online ? Promise.resolve({ default: { ok: true } }) : Promise.reject(new TypeError('offline'));
  }, (dictionary) => stored.push(dictionary));

  const first = load();
  assert.equal(load(), first, 'a pending download is shared');
  await assert.rejects(first, /offline/);
  online = true;
  await load();
  assert.deepEqual(attempts, [0, 1], 'the retry is a distinct attempt');
  assert.deepEqual(stored, [{ ok: true }]);
});

test('translations interpolate named parameters and preserve missing placeholders', () => {
  assert.equal(t('search.none.title', { q: '$& {other}' }), 'No movie or series matches “$& {other}”.');
  assert.equal(t('search.none.title', { q: 0 }), 'No movie or series matches “0”.');
  assert.equal(t('search.none.title'), 'No movie or series matches “{q}”.');
});

test('unknown translations fall back to their keys', () => {
  for (const key of ['search.missing', 'unknown.label', 'missing', 'search.toString', 'constructor.name']) {
    assert.equal(t(key), key);
  }
});

test('unsupported locales fall back to English', () => {
  assert.equal(getLocale(), 'en');
  setLocale('de');
  assert.equal(getLocale(), 'en');
  assert.equal(t('search.label'), 'Search');
  setLocale('en');
  assert.equal(getLocale(), 'en');
});

test('dates use a day, abbreviated month and year', () => {
  assert.equal(formatDate(new Date(2026, 10, 21)), '21 Nov 2026');
  assert.equal(formatDate(new Date(2026, 0, 5)), '5 Jan 2026');
});

test('the saved preference wins, then the first browser language the app speaks, then English', () => {
  assert.equal(chooseLocale(null, ['fr-FR', 'en-US']), 'fr');
  assert.equal(chooseLocale(null, ['FR']), 'fr');
  assert.equal(chooseLocale(null, ['fr-CA']), 'fr');
  assert.equal(chooseLocale(null, ['en-US', 'fr-FR']), 'en');
  assert.equal(chooseLocale(null, ['de-DE', 'fr-FR']), 'fr');
  assert.equal(chooseLocale(null, ['de-DE']), 'en');
  assert.equal(chooseLocale(null, []), 'en');
  assert.equal(chooseLocale(null), 'en');
  assert.equal(chooseLocale('en', ['fr-FR']), 'en');
  assert.equal(chooseLocale('fr', ['en-US']), 'fr');
  assert.equal(chooseLocale('de', ['fr-FR']), 'fr');
});

test('a browser set to fr-FR with no preference gets French dates and country names', (context) => {
  context.after(() => setLocale('en'));
  const settings = createSettings({ storage: { getItem: () => null }, navigatorLike: { language: 'fr-FR' } });
  setLocale(chooseLocale(settings.getPref('lang'), ['fr-FR']));
  assert.equal(formatDate(new Date(2026, 10, 21)), '21 nov. 2026');
  assert.equal(formatDate(new Date(2026, 0, 5)), '5 janv. 2026');
  assert.equal(countryName('DE'), 'Allemagne');
  assert.equal(countryName('US'), 'États-Unis');
  assert.equal(languageName('ja'), 'japonais');
  assert.deepEqual(['Zambie', 'Égypte', 'France'].sort(compareText), ['Égypte', 'France', 'Zambie']);
});

test('French falls back to English key by key', (context) => {
  const originalName = frCommon.name;
  const originalAbout = frAbout.title;
  const originalBack = frAbout.back;
  context.after(() => {
    frCommon.name = originalName;
    frAbout.title = originalAbout;
    frAbout.back = originalBack;
    setLocale('en');
  });
  frCommon.name = 'nom';
  frAbout.title = 'À propos';
  delete frAbout.back;
  const about = localized('about', { title: 'About', back: 'Back {n}' }, { fr: frAbout });
  setLocale('fr');
  assert.equal(t('common.name'), 'nom');
  assert.equal(t('common.brand'), 'wheretowatch');
  assert.equal(t('search.label'), 'Rechercher');
  assert.equal(t('title.loading'), 'Vérification de la disponibilité…');
  assert.equal(t('search.missing'), 'search.missing');
  assert.equal(about('title'), 'À propos');
  assert.equal(about('back', { n: 1 }), 'Back 1');
  assert.equal(about('constructor'), 'constructor');
  setLocale('en');
  assert.equal(t('common.name'), 'wheretowatch');
  assert.equal(about('title'), 'About');
});

test('applying a locale declares it on the page and rewrites the static strings', (context) => {
  context.after(() => {
    frCommon.name = 'wheretowatch';
    setLocale('en');
  });
  frCommon.name = 'nom';
  const attributes = {};
  const heading = { dataset: { i18n: 'common.name' }, textContent: '' };
  const doc = {
    documentElement: { setAttribute: (name, value) => { attributes[name] = value; } },
    querySelectorAll: () => [heading],
  };
  applyLocale('fr', doc);
  assert.equal(attributes.lang, 'fr');
  assert.equal(heading.textContent, 'nom');
  applyLocale('de', doc);
  assert.equal(attributes.lang, 'en');
  assert.equal(heading.textContent, 'wheretowatch');
});

test('every English area has a French file', () => {
  assert.deepEqual(readdirSync('src/i18n/fr').sort(), readdirSync('src/i18n/en').sort());
});

test('country and language names fall back to the original code', () => {
  assert.equal(countryName('FR'), 'France');
  assert.equal(languageName('en'), 'English');
  assert.equal(countryName('XX'), 'XX');
  assert.equal(languageName('qaa'), 'qaa');
  assert.equal(countryName('invalid_region'), 'invalid_region');
  assert.equal(languageName('invalid_language'), 'invalid_language');
});

test('static translations replace existing root text and descendant attributes', () => {
  const attributes = new Map([['placeholder', 'Old placeholder']]);
  const input = {
    dataset: { i18n: 'search.placeholder', i18nAttr: 'placeholder' },
    textContent: 'Existing text',
    setAttribute(name, value) {
      attributes.set(name, value);
    },
  };
  const root = {
    dataset: { i18n: 'common.name' },
    textContent: 'Old heading',
    matches: (selector) => selector === '[data-i18n]',
    querySelectorAll: (selector) => selector === '[data-i18n]' ? [input] : [],
  };

  applyStaticStrings(root);

  assert.equal(root.textContent, 'wheretowatch');
  assert.equal(attributes.get('placeholder'), 'Search');
  assert.equal(input.textContent, 'Existing text');
});

const textProperty = /^(?:textContent|placeholder|title|alt|ariaLabel|aria-label)$/;
const ariaAttribute = /^aria-[\w-]+$/;

function stringLiteral(node) {
  if (node?.type === 'Literal' && typeof node.value === 'string') return node.value;
  if (node?.type === 'TemplateLiteral' && node.expressions.length === 0) {
    return node.quasis[0].value.cooked;
  }
}

function memberName(node) {
  if (node.type !== 'MemberExpression') return;
  return node.computed ? stringLiteral(node.property) : node.property.name;
}

function findLiteralText(source) {
  const pending = [parse(source, { ecmaVersion: 'latest', sourceType: 'module', locations: true })];
  while (pending.length > 0) {
    const node = pending.pop();
    if (node.type === 'AssignmentExpression' && textProperty.test(memberName(node.left)) &&
        typeof stringLiteral(node.right) === 'string') {
      return node;
    }
    if (node.type === 'CallExpression') {
      const name = node.callee.type === 'Identifier' ? node.callee.name : memberName(node.callee);
      const [first, second] = node.arguments;
      if ((name === 'createTextNode' && typeof stringLiteral(first) === 'string') ||
          (name === 'setAttribute' && ariaAttribute.test(stringLiteral(first)) &&
           typeof stringLiteral(second) === 'string')) {
        return node;
      }
    }
    for (const child of Object.values(node).flat()) {
      if (child?.type) pending.push(child);
    }
  }
}

test('render rule detects literal text and accepts translated values', () => {
  const literals = [
    "el.ariaLabel = 'Search'",
    "el.textContent = /* copy */ 'Search'",
    'el.placeholder = // copy\n ("Search")',
    'el.title ||= `Search`',
    "el.alt = 'Search'",
    "el['aria-label'] = 'Search'",
    "el.setAttribute('aria-label', /* copy */ 'Search')",
    "el['setAttribute']('aria-label', 'Search')",
    "document.createTextNode(/* copy */ 'Search')",
    "document.createTextNode?.('Search')",
    '`${document?.["createTextNode"](`Search`)}`',
  ];
  const allowed = [
    "el.ariaLabel = t('search.label')",
    "el.textContent = /* copy */ t('search.label')",
    "el['aria-label'] = label",
    "el.setAttribute('aria-label', t('search.label'))",
    "el.setAttribute('data-state', 'loading')",
    "document.createTextNode(t('search.label'))",
    'el.title = `${label}`',
    "// el.textContent = 'Search'",
    "/* document.createTextNode?.('Search') */",
    'const example = "el.textContent = \'Search\'";',
    'const example = /el.textContent = \'Search\'/;',
    "el[setAttribute]('aria-label', 'Search')",
  ];

  for (const source of literals) {
    assert.ok(findLiteralText(source), source);
  }
  for (const source of allowed) {
    assert.equal(findLiteralText(source), undefined, source);
  }
});

test('render modules do not assign literal interface text', () => {
  const renderDir = 'src/render';
  const files = readdirSync(renderDir, { recursive: true }).filter((file) => /\.[cm]?js$/.test(file));
  assert.ok(files.length > 0, 'no render module was checked');
  for (const entry of files) {
    const file = join(renderDir, entry);
    const source = readFileSync(file, 'utf8');
    const match = findLiteralText(source);
    if (match) {
      assert.fail(`${file}:${match.loc.start.line}: ${source.slice(match.start, match.end)}`);
    }
  }
});
