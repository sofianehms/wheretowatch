// Composition root: the only module outside src/api/ that may import the source clients.
import { createCache } from './api/cache.js';
import { HttpError } from './api/http.js';
import { checkSaKey, checkTmdbKey } from './api/keycheck.js';
import { createQuota } from './api/quota.js';
import { createSources } from './api/sources.js';
import { createTmdbSource } from './api/tmdb.js';
import { SOURCE_MODE } from './config.js';
import { createSettings } from './settings/keys.js';
import { createStore } from './state.js';

function browserStorage() {
  try {
    return globalThis.localStorage ?? undefined;
  } catch {
    return undefined;
  }
}

// Used when the browser refuses storage, so the app still runs for the current visit.
function memoryStorage() {
  const entries = new Map();
  return {
    get length() {
      return entries.size;
    },
    key: (index) => [...entries.keys()][index] ?? null,
    getItem: (name) => entries.get(name) ?? null,
    setItem: (name, value) => void entries.set(name, String(value)),
    removeItem: (name) => void entries.delete(name),
  };
}

/**
 * Build the application services once, at startup.
 * @param {object} [options]
 * @param {Storage} [options.storage]
 * @param {Navigator} [options.navigatorLike]
 * @param {import('./api/sources.js').Source[]} [options.adapters] Source adapters; defaults to the built-in providers.
 * @param {() => number} [options.now]
 */
export function compose({
  storage = browserStorage(),
  navigatorLike = globalThis.navigator,
  adapters,
  now = Date.now,
} = {}) {
  // Without browser storage the services run on memory: nothing survives the visit.
  const durable = storage !== undefined;
  if (!durable) storage = memoryStorage();
  const store = createStore();
  const cache = createCache({ storage, now });
  const quota = createQuota({ storage, now });
  const settings = createSettings({ storage, navigatorLike, cache, quota });
  const tmdb = SOURCE_MODE === 'tmdb+sa'
    ? createTmdbSource({ cache, getToken: () => settings.getKey('tmdb'), now })
    : null;
  let streaming;
  const loadStreaming = () => streaming ??= import('./api/streaming.js').then(({ createStreamingSource }) =>
    createStreamingSource({ cache, quota, getKey: () => settings.getKey('sa') }));
  const sa = {
    id: 'sa',
    capabilities: { search: false, availability: true, languages: true, instantSearch: false },
    getAvailability: async (...args) => (await loadStreaming()).getAvailability(...args),
    listCoveredCountries: async (...args) => (await loadStreaming()).listCoveredCountries(...args),
  };
  const sources = createSources({
    sources: adapters ?? (tmdb ? [tmdb, sa] : [sa]),
    isEnabled: ({ id }) => Boolean(adapters) || id !== 'sa' || Boolean(settings.getKey('sa')),
    cache,
    now,
  });

  /** Test a key without saving it. Resolves to a key check result. */
  function checkKey(provider, value, deps = {}) {
    if (provider === 'sa') return checkSaKey(value, { ...deps, quota });
    return tmdb ? checkTmdbKey(value, deps) : Promise.resolve('invalid');
  }

  return {
    store,
    cache,
    quota,
    settings,
    sources,
    durable,
    checkKey,
    getTitle: tmdb?.getTitle ?? (async () => { throw new HttpError('auth'); }),
    // Poster base URL and sizes; resolves to null when unavailable, and posters then fall back to initials.
    imageConfiguration: async () => tmdb?.getImageConfiguration() ?? null,
    quotaLimit: () => quota.status().limit,
  };
}
