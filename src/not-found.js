import { applyLocale, chooseLocale, localized } from './i18n/strings.js';
import english from './i18n/en/not-found.js';
import french from './i18n/fr/not-found.js';
import { createSettings } from './settings/keys.js';

const locale = chooseLocale(createSettings().getPref('lang'), navigator.languages);
applyLocale(locale, document, localized('not-found', english, { fr: french }));
