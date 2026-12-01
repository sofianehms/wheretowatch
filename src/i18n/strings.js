import common from './en/common.js';
import search from './en/search.js';
import title from './en/title.js';
import verdict from './en/verdict.js';
import settings from './en/settings.js';
import banners from './en/banners.js';
import install from './en/install.js';
import frBanners from './fr/banners.js';
import frCommon from './fr/common.js';
import frCountry from './fr/country.js';
import frDiagnostics from './fr/diagnostics.js';
import frInstall from './fr/install.js';
import frSearch from './fr/search.js';
import frSettings from './fr/settings.js';
import frTitle from './fr/title.js';
import frVerdict from './fr/verdict.js';

const defaultLocale = 'en';
const locales = {
  en: { common, search, title, verdict, settings, banners, install },
  fr: {
    common: frCommon, search: frSearch, title: frTitle, verdict: frVerdict, settings: frSettings, banners: frBanners,
    install: frInstall, country: frCountry, diagnostics: frDiagnostics,
  },
};
export const LOCALES = Object.freeze(Object.keys(locales));
const dateLocales = { en: 'en-GB', fr: 'fr-FR' };

let locale = defaultLocale;

export function setLocale(requestedLocale) {
  locale = Object.hasOwn(locales, requestedLocale) ? requestedLocale : defaultLocale;
}

export function getLocale() {
  return locale;
}

/**
 * The locale of the app: the saved preference, else the first browser language the app speaks, else English.
 * @param {string|null} [preference]
 * @param {readonly string[]} [languages] Language tags, most wanted first (`navigator.languages`).
 */
export function chooseLocale(preference, languages = []) {
  if (LOCALES.includes(preference)) return preference;
  for (const tag of languages) {
    const language = String(tag).toLowerCase().split('-')[0];
    if (LOCALES.includes(language)) return language;
  }
  return defaultLocale;
}

/** Switch the locale, declare it on the page and rewrite its static strings. */
export function applyLocale(requestedLocale, doc = document, translate = t) {
  setLocale(requestedLocale);
  doc.documentElement?.setAttribute('lang', locale);
  applyStaticStrings(doc, translate);
}

const own = (object, name) => (object && Object.hasOwn(object, name) ? object[name] : undefined);

const interpolate = (text, params) => text.replace(/\{(\w+)\}/g, (placeholder, param) =>
  Object.hasOwn(params, param) ? String(params[param]) : placeholder);

export function t(key, params = {}) {
  const separator = key.indexOf('.');
  if (separator === -1) return key;

  const area = key.slice(0, separator);
  const name = key.slice(separator + 1);
  // Key by key: what the locale lacks is read in English.
  const text = own(own(locales[locale], area), name) ?? own(own(locales[defaultLocale], area), name);
  return text === undefined ? key : interpolate(text, params);
}

/**
 * Translator of an area loaded with its screen: the caller brings the English dictionary.
 * @param {string} area
 * @param {Record<string, string>} english
 * @param {Partial<Record<string, Record<string, string>>>} [translations]
 */
export function localized(area, english, translations) {
  return (key, params = {}) => {
    const dictionary = own(translations, locale) ?? locales[locale][area];
    const text = (locale === defaultLocale ? undefined : own(dictionary, key)) ?? own(english, key);
    return text === undefined ? key : interpolate(text, params);
  };
}

/** Alphabetical order of the active language. */
export function compareText(a, b) {
  return new Intl.Collator(locale).compare(a, b);
}

export function formatDateTime(date, options) {
  return new Intl.DateTimeFormat(dateLocales[locale], options).format(date);
}

export function formatDate(date, timeZone) {
  return new Intl.DateTimeFormat(dateLocales[locale], {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone,
  }).format(date);
}

// Quota cycles start at midnight UTC: a local time zone could name the day before.
export function formatResetDate(date) {
  return formatDate(date, 'UTC');
}

export function formatNumber(value) {
  return new Intl.NumberFormat(dateLocales[locale]).format(value);
}

function displayName(code, type) {
  try {
    return new Intl.DisplayNames(locale, { type, fallback: 'none' }).of(code) ?? code;
  } catch {
    return code;
  }
}

export function countryName(code) {
  return displayName(code, 'region');
}

export function languageName(code) {
  return displayName(code, 'language');
}

export function applyStaticStrings(root, translate = t) {
  const selector = '[data-i18n]';
  const apply = (element) => {
    const value = translate(element.dataset.i18n);
    const attribute = element.dataset.i18nAttr;
    if (attribute) {
      element.setAttribute(attribute, value);
    } else {
      element.textContent = value;
    }
  };

  if (root.matches?.(selector)) apply(root);
  root.querySelectorAll(selector).forEach(apply);
}
