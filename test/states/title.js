import { compareText, countryName, formatDate, languageName, t } from '../../src/i18n/strings.js';
// Title page states, built from the reconcile datasets (#16) run through reconcile() and computeVerdict().
import { HttpError } from '../../src/api/http.js';
import { SHOW_SERVICE_LOGOS } from '../../src/data/services.js';
import { reconcile } from '../../src/core/reconcile.js';
import { computeVerdict } from '../../src/core/verdict.js';
import { servicesState } from '../../src/render/service-picker.js';
import { renderTitle } from '../../src/render/title.js';
import { createTitlePage } from '../../src/title-page.js';
import {
  disagreement, divergingTypes, outsideSaCoverage, saAbsent, saNotRecognized,
} from '../fixtures/reconcile/scenarios.js';
import { resolveToken } from './kit.js';

const movie = {
  mediaType: 'movie', tmdbId: 11, imdbId: null, title: 'Harbour Lights', year: 2023, posterPath: null, ref: 'movie/11',
};
const series = { ...movie, mediaType: 'tv', tmdbId: 13, title: 'Paper Moons', year: 2021, ref: 'tv/13' };
const longTitle = {
  ...movie,
  title: 'The Extraordinarily Long and Winding Chronicle of the Harbour Lights Keeper and the Seventeen Lighthouses',
};

// A wide dataset: both sources cover many countries, so the "Show more" control and the badges appear.
const wide = (() => {
  const codes = ['fr', 'ca', 'de', 'us', 'gb', 'jp', 'it', 'es', 'nl', 'se', 'no', 'dk', 'fi', 'pl', 'pt', 'ie', 'au', 'nz', 'br', 'mx', 'ar', 'cl'];
  // Covered by both sources but without a Netflix offer: the reference country that is not found.
  const withoutOffer = 'cl';
  const offer = (source, country, offerType = 'subscription', link = null) => ({
    source, country, serviceKey: 'netflix', serviceName: 'Netflix', serviceLogoPath: null, offerType, link,
    quality: null, expiresOn: null, languages: [],
  });
  const snapshot = (source, offers) => ({
    source, status: 'offers', fetchedAt: source === 'tmdb' ? '2026-11-21T12:00:00Z' : '2026-11-22T12:00:00Z',
    coveredCountries: null, offers, error: null,
  });
  return {
    coverage: { tmdb: { status: 'fresh', countries: codes }, sa: { status: 'fresh', countries: codes.filter((code) => code !== 'ar') } },
    snapshots: [
      snapshot('tmdb', [...codes.filter((code) => code !== withoutOffer).map((code) => offer('tmdb', code, 'subscription', 'https://www.themoviedb.org/movie/11/watch?locale=' + code.toUpperCase())), offer('tmdb', 'fr', 'rent'), offer('tmdb', 'de', 'free')]),
      snapshot('sa', [
        ...codes.slice(0, 15).map((code) => offer('sa', code, 'subscription', code === 'fr' ? 'https://www.netflix.com/title/80000001' : null)),
        offer('sa', 'jp', 'rent'),
      ]),
    ],
  };
})();

// Only TMDB answers, with a rental on another service: the watch-provider page still comes from its response.
const tmdbOnlyRental = {
  coverage: { tmdb: { status: 'fresh', countries: ['fr', 'us'] } },
  snapshots: [{
    source: 'tmdb', status: 'offers', fetchedAt: '2026-11-21T12:00:00Z', coveredCountries: null, error: null,
    offers: [{
      source: 'tmdb', country: 'fr', serviceKey: 'tmdb:2', serviceName: 'Apple TV', serviceId: 2, serviceLogoPath: null, offerType: 'rent',
      link: 'https://www.themoviedb.org/movie/11/watch?locale=FR', quality: null, expiresOn: null, languages: [],
    }],
  }],
};

function compute(input, { serviceKey = 'netflix', homeCountry = 'FR', mediaType = 'movie' } = {}) {
  const reconciled = reconcile({ ...input, serviceKey });
  const verdict = computeVerdict({ reconciled, snapshots: input.snapshots, serviceKey, aliases: input.aliases, homeCountry, mediaType });
  return { reconciled, verdict };
}

function failing(input, type) {
  return { ...input, snapshots: input.snapshots.map((snapshot) => ({ ...snapshot, status: 'unavailable', offers: [], error: new HttpError(type) })) };
}

const handlers = (log) => ({ onRetry: () => log.push('retry'), onCheckKeys: () => log.push('keys') });
// Nothing may stick out of the container; the hero fade is a decorative pseudo-element and is not measured.
function checkFits(container) {
  const edge = container.getBoundingClientRect().right;
  const wide = [...container.querySelectorAll('*')].find((node) => node.getBoundingClientRect().right > edge + 1);
  return wide ? [`<${wide.localName} class="${wide.getAttribute('class') ?? ''}"> sticks out of its container`] : [];
}
const text = (container, selector) => container.querySelector(selector)?.textContent ?? '';
const hasCountryCount = (value) => /\b\d[\d,]* (?:covered )?(?:country|countries|pays)\b/.test(value);
const datePattern = /\b\d{1,2} [A-Z][a-z]{2} 2026/;

// The verdict is announced through a polite status region that holds the verdict card.
function checkLive(container) {
  const live = container.querySelector('[role="status"][aria-live="polite"]');
  if (!live) return ['no polite status region'];
  return live.querySelector('.verdict') ? [] : ['the verdict is not inside the polite status region'];
}

const dateOf = (iso) => formatDate(new Date(iso), 'UTC');
const countryCount = (count, covered = false) => t(`verdict.${covered ? 'covered.' : ''}${count === 1 ? 'country' : 'countries'}`, { count });
const SOURCE_NAMES = { tmdb: 'JustWatch via TMDB', sa: 'Movie of the Night' };

// Each verdict names its source(s), each with its own retrieval date from the fixture, and the exact
// number of countries whenever the count is known.
function checkVerdictContent(container, verdict) {
  const card = container.querySelector('.verdict');
  const shown = card.textContent;
  const full = `${shown} ${text(container, '.data-note')}`;
  const problems = [];
  const responding = verdict.perSourceNotes.filter(({ status }) => status !== 'unavailable');
  const known = responding.filter(({ status }) => status === 'offers' || status === 'empty');
  const named = verdict.kind === 'insufficient' || known.length === 0 ? responding : known;
  if (named.length === 0) problems.push('the fixture has no responding source');
  for (const { source, fetchedAt } of named) {
    const name = SOURCE_NAMES[source];
    const date = dateOf(fetchedAt);
    const pair = verdict.kind === 'insufficient'
      ? [...card.querySelectorAll('li')].some((item) => item.textContent.includes(name) && item.textContent.includes(date))
      : shown.includes(t('title.detail.dated', { source: name, date }));
    if (!pair) problems.push(`the verdict does not show ${name} with its date ${date}`);
  }
  for (const { source } of verdict.perSourceNotes.filter((note) => !named.includes(note))) {
    if (verdict.kind !== 'insufficient' && new RegExp(`${SOURCE_NAMES[source]}, \\d`).test(shown)) problems.push(`${SOURCE_NAMES[source]} is dated as a reporting source`);
  }
  const counted = verdict.kind === 'insufficient' ? shown : text(container, '.verdict__headline');
  if (verdict.count !== null) {
    if (!counted.includes(countryCount(verdict.count, verdict.kind === 'notFound'))) problems.push(`the verdict does not show the ${verdict.count} countries`);
  } else if (hasCountryCount(counted)) problems.push('the verdict shows a count despite unknown coverage');
  // Each answering source carries its contractual notice, and only that source.
  const noteText = text(container, '.data-note');
  const night = container.querySelector('.data-note a[href="https://www.movieofthenight.com/about/api"]');
  for (const [id, shownNotice] of [['tmdb', noteText.includes(t('common.attribution.justwatch'))], ['sa', Boolean(night)]]) {
    const answered = responding.some(({ source }) => source === id);
    if (answered !== shownNotice) problems.push(`the ${id} attribution notice is ${shownNotice ? 'shown without' : 'missing for'} its data`);
  }
  if (night && !noteText.includes(t('common.attribution.night'))) problems.push('the Movie of the Night notice wording differs');
  if (/\b(nowhere|never)\b/i.test(full)) problems.push('forbidden wording');
  return problems;
}

const iconOf = (node) => node.querySelector('svg path')?.getAttribute('d');

function scenario(name, state, { handlersLog = false, verify = () => [], expected = {}, skipContent = false } = {}) {
  return {
    name,
    render(container) {
      container.log = [];
      renderTitle(container, state, handlersLog ? handlers(container.log) : {});
    },
    check(container) {
      const problems = [...checkLive(container), ...checkFits(container), ...verify(container)];
      if (!skipContent) {
        problems.push(...checkVerdictContent(container, state.verdict));
        // The fixture totals are restated literally, so a wrong computation cannot pass unnoticed.
        if ('count' in expected && state.verdict.count !== expected.count) problems.push(`expected ${expected.count} countries, computed ${state.verdict.count}`);
      }
      return problems;
    },
  };
}

const result = (input, options, title = movie) => ({ status: 'result', title, ...compute(input, options) });

const has = (container, selector, label) => (container.querySelector(selector) ? [] : [`${label} is missing`]);

// "Confirmed" and "diverging" must differ by label and by icon, so grayscale is enough to tell them apart.
function checkBadges(container) {
  const confirmed = container.querySelector('.badge--confirmed');
  const disagree = container.querySelector('.badge--disagree');
  if (!confirmed || !disagree) return ['a confirmed and a diverging badge are both expected'];
  const problems = [];
  if (confirmed.textContent === disagree.textContent) problems.push('the two badges share the same label');
  if (iconOf(confirmed) === iconOf(disagree)) problems.push('the two badges share the same icon');
  for (const badge of [confirmed, disagree]) {
    if (!badge.textContent.trim() || !badge.querySelector('svg')) problems.push('a badge lacks its label or icon');
  }
  return problems;
}


// Languages: one country per case, all from the second source.
const track = (kind, language, closedCaptions = false, region = null) => ({ kind, language, region, closedCaptions });
const withLanguages = (country, languages) => ({
  source: 'sa', country, serviceKey: 'netflix', serviceName: 'Netflix', serviceLogoPath: null, offerType: 'subscription', link: null,
  quality: null, expiresOn: null, languages,
});
const tmdbOffer = (country) => ({ ...withLanguages(country, []), source: 'tmdb' });
const dated = (source, offers) => ({
  source, status: 'offers', fetchedAt: source === 'tmdb' ? '2026-11-21T12:00:00Z' : '2026-11-22T12:00:00Z', coveredCountries: null, offers, error: null,
});
const manySubtitles = ['eng', 'fra', 'deu', 'spa', 'ita', 'por', 'jpn', 'kor', 'zho', 'tha', 'ind', 'nld'];
const languagesInput = {
  coverage: { tmdb: { status: 'fresh', countries: ['jp', 'ca', 'de', 'fr', 'us', 'br'] }, sa: { status: 'fresh', countries: ['jp', 'ca', 'de', 'fr', 'br'] } },
  snapshots: [
    dated('tmdb', ['jp', 'ca', 'de', 'fr', 'us', 'br'].map(tmdbOffer)),
    dated('sa', [
      withLanguages('jp', [track('audio', 'jpn'), track('audio', 'eng'), track('audio', 'fra'),
        ...manySubtitles.flatMap((code) => [track('subtitle', code)]), track('subtitle', 'jpn', true), track('subtitle', 'eng', true)]),
      withLanguages('ca', [track('subtitle', 'fra'), track('subtitle', 'eng')]),
      withLanguages('de', []),
      withLanguages('fr', [track('audio', 'fra')]),
      withLanguages('br', [track('audio', 'por', false, 'BR')]),
    ]),
  ],
};
// Eight countries, the first with twelve subtitles: the "Show more" cutoff must only count country rows.
const manyCountries = (() => {
  const codes = ['au', 'at', 'be', 'br', 'ca', 'de', 'fr', 'jp'];
  return {
    coverage: { tmdb: { status: 'fresh', countries: codes }, sa: { status: 'fresh', countries: codes } },
    snapshots: [
      dated('tmdb', codes.map(tmdbOffer)),
      dated('sa', codes.map((code, index) => withLanguages(code, index === 0 ? manySubtitles.map((language) => track('subtitle', language)) : [track('audio', 'eng')]))),
    ],
  };
})();
// The second source answers with no offer and its fresh list leaves out the United States.
const uncoveredInput = {
  coverage: { tmdb: { status: 'fresh', countries: ['us', 'fr'] }, sa: { status: 'fresh', countries: ['fr'] } },
  snapshots: [
    dated('tmdb', ['us', 'fr'].map(tmdbOffer)),
    { source: 'sa', status: 'empty', fetchedAt: '2026-11-22T12:00:00Z', coveredCountries: null, offers: [], error: null },
  ],
};
const rowOf = (container, name) => [...container.querySelectorAll('.country')].find((node) => node.querySelector('.country__name')?.firstChild.textContent === name);

function openLanguages(container, code) {
  const name = countryName(code.toUpperCase());
  const row = rowOf(container, name);
  if (!row) return { problems: [`${name} is missing`] };
  const toggle = row.querySelector('.country__toggle');
  const panel = row.querySelector('.langs');
  const problems = [];
  if (toggle.getAttribute('aria-expanded') !== 'false' || !panel.hidden) problems.push(`${name} is not collapsed at first`);
  if (toggle.getAttribute('aria-controls') !== panel.id) problems.push(`${name}: the toggle does not control its panel`);
  toggle.click();
  if (toggle.getAttribute('aria-expanded') !== 'true' || panel.hidden) problems.push(`${name} does not open`);
  return { problems, toggle, panel };
}

const closeLanguages = ({ toggle, panel }, name) => {
  toggle.click();
  return toggle.getAttribute('aria-expanded') === 'false' && panel.hidden ? [] : [`${name} does not close`];
};

// Offer details: quality and leaving date from the second source. The date is far ahead so it stays upcoming,
// at local noon so the displayed day is the same in every time zone.
const saOffer = (country, quality, expiresOn, offerType = 'subscription') => ({ ...withLanguages(country, [track('audio', 'eng')]), offerType, quality, expiresOn });
const offersInput = {
  coverage: { tmdb: { status: 'fresh', countries: ['jp', 'ca', 'de'] }, sa: { status: 'fresh', countries: ['jp', 'ca', 'de'] } },
  snapshots: [
    dated('tmdb', ['jp', 'ca', 'de'].map(tmdbOffer)),
    dated('sa', [
      saOffer('jp', 'hd', new Date(2099, 11, 31, 12).toISOString()),
      saOffer('jp', 'sd', null, 'rent'),
      saOffer('jp', 'uhd', null, 'rent'),
      saOffer('ca', 'uhd', null),
      saOffer('de', null, null),
    ]),
  ],
};
function offerScenario(name, country, expected) {
  return scenario(name, result(offersInput), {
    verify(container) {
      const { problems, panel } = openLanguages(container, country);
      if (!panel) return problems;
      const lines = [...panel.querySelectorAll('.langs__offers p')].map((node) => node.textContent);
      if (lines.join('|') !== expected().join('|')) problems.push(`wrong offer lines: "${lines.join('|')}"`);
      if (/undefined|null|Invalid/.test(panel.textContent)) problems.push('missing data is printed');
      return [...problems, ...checkFits(container)];
    },
  });
}

// ---- Service picker and "All services" view ----
const svcOffer = (source, country, serviceName, offerType = 'subscription', serviceId = null) => ({
  source, country, serviceKey: source === 'tmdb' ? `tmdb:${serviceId}` : `sa:${serviceName}`, serviceName, serviceId: source === 'tmdb' ? serviceId : serviceName,
  serviceLogoPath: null, offerType, link: null, quality: null, expiresOn: null, languages: [],
});
const svcSnapshot = (source, offers) => ({
  source, status: 'offers', fetchedAt: source === 'tmdb' ? '2026-11-21T12:00:00Z' : '2026-11-22T12:00:00Z', coveredCountries: null, offers, error: null,
});
function catalogue(entries, countries = ['fr', 'us']) {
  const tmdbOffers = entries.map(([name, country, type, id]) => svcOffer('tmdb', country, name, type, id));
  const saOffers = entries.filter((entry, index) => index % 2 === 0).map(([name, country, type, id]) => svcOffer('sa', country, name, type, id));
  return {
    coverage: { tmdb: { status: 'fresh', countries }, sa: { status: 'fresh', countries } },
    snapshots: [svcSnapshot('tmdb', tmdbOffers), svcSnapshot('sa', saOffers)],
  };
}
// Netflix has no offer here, other services do (some only in another country).
const withoutNetflix = catalogue([
  ['Canal+', 'fr', 'subscription', 381], ['Apple TV', 'fr', 'rent', 2], ['Prime Video', 'fr', 'rent', 119],
  ['Prime Video', 'fr', 'buy', 119], ['Disney Plus', 'us', 'subscription', 337],
]);
const fifteen = catalogue(Array.from({ length: 15 }, (_, index) => [`Streaming Service Number ${index + 1}`, 'fr', 'subscription', 1000 + index]));

// Renders the page for one service choice, and again whenever the picker changes (the data never changes).
function serviceScenario(name, input, { choice = null, home = 'fr', verify = () => [] } = {}) {
  return {
    name,
    render(container) {
      let current = choice;
      const draw = () => {
        const services = servicesState(input, current, home);
        const key = services.all ? 'netflix' : services.selected;
        renderTitle(container, { status: 'result', title: movie, ...compute({ ...input, aliases: services.aliases }, { serviceKey: key, homeCountry: home }), services }, {
          onServiceChange(next) { current = next; draw(); container.querySelector('.service-pick select').focus(); },
        });
      };
      draw();
    },
    check(container) {
      return [...checkLive(container), ...checkFits(container), ...verify(container)];
    },
  };
}
const select = (container) => container.querySelector('.service-pick select');
const choose = (container, value) => {
  select(container).value = value;
  select(container).dispatchEvent(new Event('change', { bubbles: true }));
};
function checkPicker(container) {
  const field = select(container);
  if (!field) return ['the service picker is missing'];
  const problems = [];
  const label = container.querySelector(`label[for="${field.id}"]`);
  if (label?.textContent !== t('title.service.label')) problems.push('the picker has no visible "Service" label');
  const names = [...field.options].map((option) => option.textContent);
  if (names[0] !== 'Netflix') problems.push(`Netflix is not first (${names[0]})`);
  if (names.at(-1) !== t('title.service.all')) problems.push('"All services" is not the last entry');
  const [labelBox, fieldBox] = [label, field].map((node) => node?.getBoundingClientRect());
  if (labelBox && !(labelBox.right <= fieldBox.left && labelBox.top < fieldBox.bottom && labelBox.bottom > fieldBox.top)) {
    problems.push('the "Service" label is not on the left of the select, on the same row');
  }
  return problems;
}

// Each row of the "All services" view as "type / service / source".
const allRows = (container) => [...container.querySelectorAll('section.group')].flatMap((group) => [...group.querySelectorAll('.country')]
  .map((row) => `${group.querySelector('.group__title').textContent} / ${text(row, '.country__name')} / ${text(row, '.badge')}`));
const checkRows = (container, expected) => (allRows(container).join('; ') === expected.join('; ') ? [] : [`wrong rows: ${allRows(container).join('; ')}`]);
const tmdbOnly = () => t('title.badge.only', { source: SOURCE_NAMES.tmdb });
const serviceRow = (type, service, badge) => `${t(`title.group.${type}`)} / ${service} / ${badge}`;
const homeRows = (confirmed = t('title.badge.confirmed')) => [
  serviceRow('subscription', 'Canal+', confirmed), serviceRow('rent', 'Apple TV', tmdbOnly()),
  serviceRow('rent', 'Prime Video', confirmed), serviceRow('buy', 'Prime Video', tmdbOnly()),
];

// The coverage endpoint of one or both sources failed: the offers they listed are still known.
const unknownCoverage = (input, ...sources) => ({
  ...input, coverage: { ...input.coverage, ...Object.fromEntries(sources.map((id) => [id, { status: 'unknown' }])) },
});
const singleSource = {
  coverage: { tmdb: withoutNetflix.coverage.tmdb },
  snapshots: withoutNetflix.snapshots.filter(({ source }) => source === 'tmdb'),
};

// The same catalogue with a logo path on every TMDB offer: images appear only when the build setting allows them.
const withLogos = (input) => ({
  ...input,
  snapshots: input.snapshots.map((snapshot) => (snapshot.source !== 'tmdb' ? snapshot : {
    ...snapshot, offers: snapshot.offers.map((entry) => ({ ...entry, serviceLogoPath: `/logo-${entry.serviceId}.png` })),
  })),
});
const logoCatalogue = withLogos(catalogue([
  ['Canal+', 'fr', 'subscription', 381], ['Streaming Service With A Very Long Name', 'fr', 'rent', 2],
]));

// Logos sit beside the names, in their reserved box; a logo that fails to load leaves the name alone.
async function checkLogos(container, names) {
  const logos = [...container.querySelectorAll('img.service-logo')];
  const expected = SHOW_SERVICE_LOGOS ? names : [];
  const problems = [];
  const shown = logos.map((logo) => logo.alt).join(', ');
  if (shown !== expected.join(', ')) problems.push(`wrong logos: "${shown}" instead of "${expected.join(', ')}"`);
  const size = parseFloat(resolveToken('--logo-size', 'width'));
  for (const logo of logos) {
    const box = logo.getBoundingClientRect();
    if (box.width !== size || box.height !== size) problems.push(`the ${logo.alt} logo box is ${box.width} × ${box.height} px`);
    logo.loading = 'eager';
    await logo.decode().catch(() => problems.push(`the ${logo.alt} logo did not load`));
  }
  return problems;
}

function logoScenario(name, choice, names, verify = () => []) {
  const scenario = serviceScenario(name, logoCatalogue, { choice });
  const { check } = scenario;
  return { ...scenario, async check(container) { return [...check(container), ...await checkLogos(container, names), ...verify(container)]; } };
}

const logoScenarios = [
  logoScenario('Title · service logos, all services', 'all', ['Canal+', 'Streaming Service With A Very Long Name']),
  logoScenario('Title · service logo of the selected service', 'tmdb:381', ['Canal+'], checkPicker),
  logoScenario('Title · service logo that fails to load', 'all', ['Canal+', 'Streaming Service With A Very Long Name'], (container) => {
    for (const logo of container.querySelectorAll('img.service-logo')) logo.dispatchEvent(new Event('error'));
    const problems = container.querySelector('img.service-logo') ? ['a failed logo stays in the page'] : [];
    if (!/Canal\+/.test(text(container, '.groups'))) problems.push('the service name is gone with its logo');
    return problems;
  }),
];

const serviceScenarios = [
  serviceScenario('Title · all services, coverage of one source unknown', unknownCoverage(withoutNetflix, 'tmdb'), {
    choice: 'all',
    verify(container) {
      const problems = checkRows(container, homeRows());
      if (!(text(container, '.verdict__headline')).includes(t('title.service.ways', { count: 4, country: 'France' }))) problems.push(`wrong headline: ${text(container, '.verdict__headline')}`);
      if (!(text(container, '.verdict')).includes(t('title.banner.coverageUnknown.allText', { source: SOURCE_NAMES.tmdb }))) problems.push('the unknown coverage is not reported');
      return problems;
    },
  }),
  serviceScenario('Title · all services, coverage of both sources unknown', unknownCoverage(withoutNetflix, 'tmdb', 'sa'), {
    choice: 'all',
    verify(container) {
      const problems = checkRows(container, homeRows());
      if (container.querySelectorAll('.verdict .banner').length !== 2) problems.push('both unknown coverages are not reported');
      return problems;
    },
  }),
  serviceScenario('Title · all services, unknown coverage and no listed offer at home', unknownCoverage(withoutNetflix, 'tmdb', 'sa'), {
    choice: 'all', home: 'jp',
    verify: (container) => (text(container, '.verdict__headline')).includes(t('title.insufficient.headline')) && container.querySelector('.verdict .banner')
      ? [] : [`an absence is claimed despite unknown coverage: ${text(container, '.verdict__headline')}`],
  }),
  serviceScenario('Title · all services, single source', singleSource, {
    choice: 'all',
    verify: (container) => checkRows(container, homeRows(tmdbOnly())),
  }),

  serviceScenario('Title · picker, Netflix absent while other services are present', withoutNetflix, {
    verify(container) {
      const problems = checkPicker(container);
      const names = [...select(container).options].map((option) => option.textContent);
      if (names.join('|') !== `Netflix|Apple TV|Canal+|Disney Plus|Prime Video|${t('title.service.all')}`) problems.push(`unexpected entries: ${names.join('|')}`);
      if (!(text(container, '.verdict__headline')).includes(t('verdict.notFound', { service: 'Netflix', countries: countryCount(2, true) }))) problems.push('Netflix is not reported as absent');
      choose(container, 'tmdb:119');
      if (select(container).value !== 'tmdb:119' || !(text(container, '.verdict__headline')).includes(t('verdict.available', { service: 'Prime Video', countries: countryCount(1) }))) problems.push(`choosing Prime Video does not recompute the verdict: ${text(container, '.verdict__headline')}`);
      if (document.activeElement !== select(container)) problems.push('the picker lost the keyboard focus after a change');
      return problems;
    },
  }),
  {
    ...serviceScenario('Title · picker, headings after a service change', withoutNetflix),
    // A redraw after a service change must keep the page at a single h1, with the other headings nested under the scenario.
    async check(container) {
      const other = [...select(container).options].find((option) => option.value !== select(container).value);
      if (!other) return ['the picker offers no second service'];
      choose(container, other.value);
      await Promise.resolve();
      const problems = [];
      const count = document.querySelectorAll('h1').length;
      if (count !== 1) problems.push(`the page has ${count} h1 after a service change`);
      if (container.querySelector('h1, h2')) problems.push('a redraw left an h1 or h2 under the scenario heading');
      return problems;
    },
  },
  serviceScenario('Title · picker, service without an offer in the reference country', withoutNetflix, {
    choice: 'tmdb:337',
    verify(container) {
      return (text(container, '.home')).includes(t('title.home.notFound', { service: 'Disney Plus' })) ? [] : [`the reference country line is wrong: ${text(container, '.home')}`];
    },
  }),
  serviceScenario('Title · all services, reference country', withoutNetflix, {
    choice: 'all',
    verify(container) {
      const problems = checkPicker(container);
      if (select(container).value !== 'all') problems.push('"All services" is not selected');
      if (!(text(container, '.verdict__headline')).includes(t('title.service.ways', { count: 4, country: 'France' }))) problems.push(`wrong headline: ${text(container, '.verdict__headline')}`);
      const groups = [...container.querySelectorAll('section.group')].map((node) => node.querySelector('.group__title').textContent);
      if (groups.join() !== ['subscription', 'rent', 'buy'].map((type) => t(`title.group.${type}`)).join()) problems.push(`wrong groups: ${groups}`);
      problems.push(...checkRows(container, homeRows()));
      if (container.querySelector('.home')) problems.push('the single-service country line is still shown');
      choose(container, 'netflix');
      if (!(text(container, '.verdict__headline')).includes(t('verdict.notFound', { service: 'Netflix', countries: countryCount(2, true) }))) problems.push('going back to a service does not restore its verdict');
      return problems;
    },
  }),
  serviceScenario('Title · all services, no offer in the reference country', catalogue([['Canal+', 'fr', 'subscription', 381]], ['fr', 'jp']), {
    choice: 'all', home: 'jp',
    verify: (container) => (text(container, '.verdict__headline')).includes(t('title.service.none', { country: countryName('JP') })) ? [] : ['the empty all-services state is missing'],
  }),
  serviceScenario('Title · all services, reference country covered by no source', withoutNetflix, {
    choice: 'all', home: 'jp',
    verify: (container) => (text(container, '.verdict__headline')).includes(t('title.insufficient.headline')) ? [] : ['an uncovered country is reported as without offer'],
  }),
  serviceScenario('Title · all services, no reference country', withoutNetflix, {
    choice: 'all', home: null,
    verify: (container) => (text(container, '.verdict')).includes(t('title.service.noCountry')) ? [] : ['the missing country is not explained'],
  }),
  serviceScenario('Title · picker, fifteen services (390 px, no horizontal scroll)', fifteen, {
    choice: 'all',
    verify(container) {
      const problems = checkPicker(container);
      if (select(container).options.length !== 17) problems.push(`expected 17 entries, saw ${select(container).options.length}`);
      if (!(text(container, '.verdict__headline')).includes(t('title.service.ways', { count: 15, country: 'France' }))) problems.push('the fifteen services are not all counted');
      if (document.documentElement.scrollWidth > document.documentElement.clientWidth) problems.push('the page scrolls horizontally');
      return problems;
    },
  }),
  {
    // Changing the service must not call the sources again: the page recomputes from the data it holds.
    name: 'Title · picker, changing the service sends no request',
    async render(container) {
      const calls = { availability: 0 };
      const prefs = new Map();
      const app = {
        settings: { getPref: (name) => prefs.get(name) ?? (name === 'country' ? 'fr' : null), setPref: (name, value) => prefs.set(name, value) },
        sources: { async loadAvailability() { calls.availability += 1; return withoutNetflix; } },
      };
      const page = createTitlePage({ app, slot: container, root: document, imageConfiguration: () => null, onCheckKeys() {} });
      await page.show(movie);
      container.calls = calls;
      container.prefs = prefs;
    },
    check(container) {
      const problems = [];
      if (container.calls.availability !== 1) problems.push(`expected 1 request to load the title, saw ${container.calls.availability}`);
      choose(container, 'tmdb:119');
      choose(container, 'all');
      choose(container, 'netflix');
      if (container.calls.availability !== 1) problems.push(`changing the service sent ${container.calls.availability - 1} request(s)`);
      if (container.prefs.get('service') !== 'netflix') problems.push('the choice is not stored with setPref("service")');
      if (document.activeElement !== select(container)) problems.push('the picker lost the keyboard focus');
      return problems;
    },
  },
];

// Rental and purchase offers in several countries: the Buy group is drawn and its extra countries sit behind the disclosure.
const buyInput = (() => {
  const codes = ['fr', 'de', 'it', 'es', 'nl', 'se', 'no', 'dk'];
  const buy = (country) => ({ ...tmdbOffer(country), offerType: 'buy' });
  return {
    coverage: { tmdb: { status: 'fresh', countries: codes }, sa: { status: 'fresh', countries: codes } },
    snapshots: [dated('tmdb', [...codes.map(tmdbOffer), ...codes.map(buy)]), dated('sa', codes.map(tmdbOffer).map((offer) => ({ ...offer, source: 'sa' })))],
  };
})();
// A series known by both sources that cover a country where the service has nothing: the covered-country disclosure appears.
const coveredSeries = {
  coverage: { tmdb: { status: 'fresh', countries: ['fr', 'us', 'de', 'it'] }, sa: { status: 'fresh', countries: ['fr', 'us', 'de', 'it'] } },
  snapshots: [dated('tmdb', ['fr'].map(tmdbOffer)), dated('sa', ['fr'].map((code) => ({ ...tmdbOffer(code), source: 'sa' })))],
};

const scenarios = [
  scenario('Title · loading', { status: 'loading', title: movie }, {
    skipContent: true,
    verify(container) {
      const problems = [];
      const live = container.querySelector('[role="status"][aria-live="polite"]');
      if (!live?.textContent.includes(t('title.loading'))) problems.push('the loading text is not announced');
      if (live?.querySelector('[aria-busy="true"]') === null) problems.push('the loading card is not marked busy');
      return problems;
    },
  }),
  scenario('Title · available, both sources, reference country first', result(wide), {
    verify(container) {
      const problems = [...checkBadges(container)];
      if (!container.querySelector('.home')) problems.push('the reference country line is missing');
      else if (!/France/.test(text(container, '.home')) || !(text(container, '.home')).includes(t('title.home.available', { service: 'Netflix' }))) problems.push('the reference country verdict is wrong');
      if (container.querySelector('.verdict').firstElementChild !== container.querySelector('.home')) problems.push('the reference country is not the first line of the verdict');
      const titles = [...container.querySelectorAll('.group__title')].map((node) => node.textContent);
      for (const expected of ['subscription', 'free', 'rent'].map((type) => t(`title.group.${type}`))) if (!titles.includes(expected)) problems.push(`the ${expected} group is missing`);
      if (!text(container, '.more').includes(t('title.more.show', { count: container.querySelectorAll('.countries li[hidden]').length }))) problems.push('the show-more control is missing');
      const more = container.querySelector('.more');
      const hiddenBefore = container.querySelectorAll('.countries li[hidden]').length;
      more.click();
      if (more.getAttribute('aria-expanded') !== 'true' || container.querySelectorAll('.countries li[hidden]').length >= hiddenBefore) problems.push('the show-more control does not reveal the countries');
      more.click();
      if (container.querySelectorAll('.countries li[hidden]').length !== hiddenBefore) problems.push('the show-fewer control does not collapse the list');
      const names = [...container.querySelectorAll('.group:first-of-type .country__name')].map((node) => node.firstChild.textContent);
      if (names.join('|') !== [...names].sort((a, b) => compareText(a, b)).join('|')) problems.push('the countries are not listed A to Z');
      problems.push(...has(container, '.data-note a[href^="https://www.themoviedb.org/movie/11/watch?locale="]', 'the TMDB watch-provider link'));
      problems.push(...has(container, '.data-note a[href^="https://www.netflix.com/"]', 'the direct service link'));
      problems.push(...has(container, '.covered', 'the list of covered countries'));
      return problems;
    },
  }),
  scenario('Title · available, reference country not found', result(wide, { homeCountry: 'CL' }), {
    verify: (container) => (text(container, '.home')).includes(t('title.home.notFound', { service: 'Netflix' })) ? [] : ['the reference country is not reported as absent'],
  }),
  scenario('Title · sources disagree', result(disagreement), {
    verify(container) {
      const problems = [];
      if (!container.querySelector('.badge--disagree')) problems.push('the diverging badge is missing');
      if (!(text(container, '.country:has(.badge--disagree)')).includes(t('title.offer.bySource', { types: t('title.offer.subscription'), source: SOURCE_NAMES.tmdb }))) problems.push('the reporting source is not named');
      return problems;
    },
  }),
  scenario('Title · both sources, different offer types', result(divergingTypes), {
    verify: (container) => (text(container, '.country')).includes(t('title.offer.bySource', { types: t('title.offer.subscription'), source: SOURCE_NAMES.tmdb })) && (text(container, '.country')).includes(t('title.offer.bySource', { types: t('title.offer.rent'), source: SOURCE_NAMES.sa })) ? [] : ['the offer types are not listed per source'],
  }),
  scenario('Title · only one source reports the country', result(outsideSaCoverage), {
    verify: (container) => ([...container.querySelectorAll('.badge')].some((badge) => badge.textContent === tmdbOnly())) ? [] : ['the single-source badge is missing'],
  }),
  scenario('Title · not found on the service', result(disagreement, { serviceKey: 'Hulu' }), {
    verify(container) {
      const problems = [];
      if (!(text(container, '.verdict__headline')).includes(t('verdict.notFound', { service: 'Hulu', countries: countryCount(3, true) }))) problems.push('the not-found headline is wrong');
      if (!(text(container, '.verdict')).includes(t('verdict.limit', { service: 'Hulu' }))) problems.push('the coverage limit is not stated');
      return problems;
    },
  }),
  scenario('Title · not recognized by the second source', result(saNotRecognized), {
    verify: (container) => (text(container, '.banner')).includes(t('title.banner.notRecognized.title')) ? [] : ['the not-recognized notice is missing'],
  }),
  scenario('Title · insufficient data', result({
    ...saNotRecognized, snapshots: [{ ...saNotRecognized.snapshots[0], status: 'empty', offers: [] }, saNotRecognized.snapshots[1]],
  }), {
    verify(container) {
      const problems = [];
      if (!(text(container, '.verdict__headline')).includes(t('title.insufficient.headline'))) problems.push('the insufficient headline is wrong');
      problems.push(...has(container, '.verdict a[href^="https://www.themoviedb.org/"]', 'the TMDB check link'));
      return problems;
    },
    expected: { count: 2 },
  }),
  scenario('Title · coverage from an old (dated) list', result({
    ...disagreement, snapshots: [disagreement.snapshots[0], { ...disagreement.snapshots[1], stale: true }],
  }), {
    verify(container) {
      const notice = text(container, '.banner');
      return notice.includes(t('title.banner.coverageStale.title')) && notice.includes(dateOf('2026-11-18T12:00:00Z')) ? [] : ['the dated coverage notice is missing'];
    },
  }),
  scenario('Title · coverage of an unknown source', result({
    ...disagreement, coverage: { ...disagreement.coverage, sa: { status: 'unknown' } },
  }), {
    expected: { count: null },
    verify(container) {
      const problems = [];
      if (!(text(container, '.banner')).includes(t('title.banner.coverageUnknown.title'))) problems.push('the unknown coverage notice is missing');
      if (hasCountryCount(text(container, '.verdict__headline'))) problems.push('a country count is shown');
      return problems;
    },
  }),
  scenario('Title · TMDB only, another service rents it', result(tmdbOnlyRental), {
    verify(container) {
      const problems = [];
      const tmdbWatch = 'https://www.themoviedb.org/movie/11/watch?locale=FR';
      const link = [...container.querySelectorAll('.data-note a')].find((node) => node.textContent.includes(t('common.attribution.tmdbName')));
      if (link?.getAttribute('href') !== tmdbWatch) problems.push(`the TMDB link goes to ${link?.getAttribute('href') ?? 'nowhere'}, not ${tmdbWatch}`);
      if (!text(container, '.data-note').includes(t('common.attribution.justwatch'))) problems.push('the JustWatch notice is missing');
      if (container.querySelector('.data-note a[href="https://www.movieofthenight.com/about/api"]')) problems.push('the Movie of the Night notice is shown without its data');
      return problems;
    },
  }),
  scenario('Title · series, one source', result(saAbsent, { mediaType: 'tv' }, series), {
    verify: (container) => (text(container, '.title-head__meta')).includes(t('title.meta.series')) ? [] : ['the series scope is not stated'],
  }),
  scenario('Title · Buy offer group', result(buyInput), {
    verify(container) {
      const problems = [];
      const titles = [...container.querySelectorAll('.group__title')].map((node) => node.textContent);
      if (!titles.includes(t('title.group.buy'))) problems.push('the Buy group is missing');
      const group = [...container.querySelectorAll('section.group')].find((node) => node.querySelector('.group__title')?.textContent === t('title.group.buy'));
      if (!group) return [...problems, 'the Buy heading is not inside a section.group'];
      if (group.querySelectorAll('.country').length !== 8) problems.push('the Buy group does not list its 8 countries');
      if (group.querySelectorAll('.country:not([hidden])').length !== 6) problems.push('the Buy group does not show 6 countries first');
      const more = group.querySelector('.more');
      more?.click();
      if (group.querySelectorAll('.country:not([hidden])').length !== 8) problems.push('"Show more" does not reveal the Buy countries');
      return problems;
    },
  }),
  scenario('Title · series, covered countries disclosure opened', result(coveredSeries, { mediaType: 'tv' }, series), {
    verify(container) {
      const details = container.querySelector('details.covered');
      if (!details) return ['the covered-country disclosure is missing'];
      const problems = [];
      if (details.open) problems.push('the disclosure starts open');
      details.querySelector('summary').click();
      const names = [...details.querySelectorAll('li')].map((node) => node.textContent);
      if (names.length < 1) problems.push('the opened disclosure lists no country');
      if (!details.open) problems.push('the disclosure does not open');
      return problems;
    },
  }),
  scenario('Title · long title', result(wide, {}, longTitle)),
  scenario('Title · languages, complete and about ten subtitles (overflow)', result(languagesInput), {
    verify(container) {
      const opened = openLanguages(container, 'jp');
      const problems = [...opened.problems];
      const lists = [...opened.panel.querySelectorAll('dt')].map((node) => node.textContent);
      if (lists.join() !== [t('title.langs.audio'), t('title.langs.subtitle')].join()) problems.push('the Audio and Subtitles lists are missing');
      const audio = [...opened.panel.querySelectorAll('.langs__list > div:nth-child(1) li')].map((node) => node.textContent);
      if (audio.join() !== ['en', 'fr', 'ja'].map(languageName).sort(compareText).join()) problems.push(`audio languages are wrong: ${audio}`);
      const subtitles = [...opened.panel.querySelectorAll('.langs__list > div:nth-child(2) li')].map((node) => node.textContent);
      if (subtitles.length !== 14 || !subtitles.includes(t('title.langs.sdh', { language: languageName('ja') })) || subtitles.indexOf(languageName('ja')) + 1 !== subtitles.indexOf(t('title.langs.sdh', { language: languageName('ja') }))) problems.push('subtitles or their SDH variants are wrong');
      if (!(opened.panel.textContent).includes(t('title.langs.sdhNote'))) problems.push('the SDH note is missing');
      const brazil = openLanguages(container, 'br');
      if (!(brazil.panel?.textContent ?? '').includes(languageName('pt-BR'))) problems.push('the regional variant is not named');
      problems.push(...closeLanguages(brazil, 'Brazil'));
      // Left open for the screenshots: the longest list is the one that must not overflow.
      return problems;
    },
  }),
  offerScenario('Title · offer details, upcoming expiry', 'jp', () => [
    `${t('title.offer.subscription')} · HD · ${t('title.offer.leaves', { date: dateOf('2099-12-31T12:00:00Z') })}`,
    `${t('title.offer.rent')} · UHD`, `${t('title.offer.rent')} · SD`,
  ]),
  offerScenario('Title · offer details, UHD quality', 'ca', () => [`${t('title.offer.subscription')} · UHD`]),
  offerScenario('Title · offer details, missing data', 'de', () => []),
  scenario('Title · languages, subtitles only', result(languagesInput), {
    verify(container) {
      const opened = openLanguages(container, 'ca');
      const text = opened.panel?.textContent ?? '';
      const problems = [...opened.problems];
      const lists = new Map([...opened.panel?.querySelectorAll('.langs__list > div') ?? []].map((group) => [
        group.querySelector('dt').textContent, [...group.querySelectorAll('dd li')].map((node) => node.textContent),
      ]));
      if (lists.get(t('title.langs.audio'))?.join() !== t('title.langs.none')) problems.push('the audio list should be empty');
      if (lists.get(t('title.langs.subtitle'))?.join() !== ['en', 'fr'].map(languageName).sort(compareText).join()) {
        problems.push('the subtitle list should contain English and French');
      }
      if (text.includes(t('title.langs.sdhNote'))) problems.push('an SDH note shows without SDH subtitles');
      problems.push(...closeLanguages(opened, 'Canada'));
      return problems;
    },
  }),
  scenario('Title · languages missing', result(languagesInput), {
    verify(container) {
      const opened = openLanguages(container, 'de');
      const problems = [...opened.problems];
      if (!(opened.panel?.textContent ?? '').includes(t('title.langs.missing'))) problems.push('the missing-languages note is absent');
      return problems;
    },
  }),
  scenario('Title · languages, country outside second-source coverage', result(languagesInput), {
    verify(container) {
      const opened = openLanguages(container, 'us');
      const problems = [...opened.problems];
      if (!(opened.panel?.textContent ?? '').includes(t('title.langs.notCovered'))) problems.push('the uncovered-country note is absent');
      if (opened.panel?.querySelector('dl')) problems.push('languages are shown for an uncovered country');
      return problems;
    },
  }),
  scenario('Title · languages, show fewer keeps the language entries', result(manyCountries), {
    verify(container) {
      const problems = [];
      const opened = openLanguages(container, 'au');
      problems.push(...opened.problems);
      const entries = () => container.querySelectorAll('.langs li:not([hidden])').length;
      const rows = () => [...more.closest('.group').querySelectorAll('.countries > li')].filter((node) => !node.hidden).length;
      const more = container.querySelector('.more');
      const before = entries();
      more.click();
      if (rows() !== 8) problems.push(`expected 8 country rows once expanded, saw ${rows()}`);
      more.click();
      if (rows() !== 6) problems.push(`expected 6 country rows once collapsed, saw ${rows()}`);
      if (entries() !== before) problems.push(`language entries changed from ${before} to ${entries()} after show more and show fewer`);
      if (opened.panel.hidden) problems.push('the open language panel closed');
      return problems;
    },
  }),
  scenario('Title · languages, known uncovered country with an empty second-source answer', result(uncoveredInput), {
    verify(container) {
      const opened = openLanguages(container, 'us');
      const note = opened.panel?.textContent ?? '';
      return [...opened.problems, ...((note).includes(t('title.langs.notCovered')) ? [] : [`wrong note: ${note}`])];
    },
  }),
  scenario('Title · languages, keyboard', result(languagesInput), {
    verify(container) {
      const toggle = rowOf(container, countryName('FR'))?.querySelector('button');
      if (!toggle || toggle.localName !== 'button') return ['the country toggle is not a native button'];
      if (toggle.tabIndex < 0) return ['the toggle is not focusable'];
      toggle.focus();
      // A native button turns Enter and Space into a click; the click is what opens and closes the panel.
      const problems = [];
      if (document.activeElement !== toggle) problems.push('the toggle does not take the focus');
      const panel = document.getElementById(toggle.getAttribute('aria-controls'));
      toggle.click();
      if (toggle.getAttribute('aria-expanded') !== 'true' || panel.hidden) problems.push('activation does not open the panel');
      toggle.click();
      if (toggle.getAttribute('aria-expanded') !== 'false' || !panel.hidden) problems.push('a second activation does not close the panel');
      return problems;
    },
  }),
  scenario('Title · error, keys refused', { status: 'result', title: movie, ...compute(failing(disagreement, 'auth')) }, {
    handlersLog: true,
    skipContent: true,
    verify(container) {
      const problems = [];
      const buttons = [...container.querySelectorAll('.verdict .btn')];
      if (!(buttons[0]?.textContent === t('title.error.checkKeys')) || !buttons[0].classList.contains('btn--primary')) problems.push('"Check my keys" is not the primary action');
      buttons[0]?.click();
      buttons[1]?.click();
      if (container.log.join() !== 'keys,retry') problems.push('the error actions do not call their handlers');
      if (!(text(container, '.verdict')).includes(t('verdict.noRetrieval'))) problems.push('the missing retrieval is not explained');
      return problems;
    },
  }),
  scenario('Title · error, network', { status: 'result', title: movie, ...compute(failing(disagreement, 'network')) }, {
    handlersLog: true,
    skipContent: true,
    verify(container) {
      const buttons = [...container.querySelectorAll('.verdict .btn')];
      container.querySelector('.btn')?.click();
      return buttons.length === 1 && container.log.join() === 'retry' ? [] : ['"Try again" is not the single action'];
    },
  }),
  ...serviceScenarios,
  ...logoScenarios,
];

export default scenarios;
