import assert from 'node:assert/strict';
import { register } from 'node:module';
import test from 'node:test';

test('sa-only startup skips TMDB and exposes availability and languages without search', async () => {
  // Override the configuration in this test process without editing the production switch.
  const hooks = `
    export async function load(url, context, nextLoad) {
      if (url === ${JSON.stringify(new URL('../src/config.js', import.meta.url).href)}) {
        return { format: 'module', shortCircuit: true, source: "export const SOURCE_MODE = 'sa-only';" };
      }
      if (url === ${JSON.stringify(new URL('../src/api/tmdb.js', import.meta.url).href)}) {
        return { format: 'module', shortCircuit: true, source:
          "export function createTmdbSource() { throw new Error('TMDB must not be instantiated'); }" };
      }
      return nextLoad(url, context);
    }
  `;
  register('data:text/javascript,' + encodeURIComponent(hooks));
  const { compose } = await import('../src/compose.js');
  const app = compose();
  app.settings.setKey('tmdb', 'fixture');
  app.settings.setKey('sa', 'fixture');

  assert.deepEqual(app.sources.activeSources.map(({ id, capabilities }) => ({ id, capabilities })), [{
    id: 'sa',
    capabilities: { search: false, availability: true, languages: true, instantSearch: false },
  }]);
  assert.equal(app.sources.searchSource, null);
  const { titles, error } = await app.sources.searchTitles('Harbour Lights');
  assert.deepEqual(titles, []);
  assert.equal(error.type, 'auth');
  assert.equal(await app.imageConfiguration(), null);
  await assert.rejects(app.getTitle('movie/123'), { type: 'auth' });
  assert.equal(await app.checkKey('tmdb', 'fixture', { fetchImpl: assert.fail }), 'invalid');
});
