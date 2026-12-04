// Startup: compose the services, then show the welcome, the search or the Settings.
import { startApp } from './app.js';
import { compose } from './compose.js';
import { cleanUrl, readLaunchParams } from './core/url.js';
import { applyLocale, chooseLocale, resolveLocale } from './i18n/strings.js';
import { renderFooter } from './render/attribution.js';
import { renderInstallHint } from './render/install.js';
import { createEditGuard, watchForUpdate } from './sw-update.js';

const app = compose();
const preferredLocale = chooseLocale(app.settings.getPref('lang'), navigator.languages);
const locale = await resolveLocale(preferredLocale);
applyLocale(locale, document);
renderFooter(document.getElementById('footer'));
const { q, t } = readLaunchParams(location.search);

// The launch parameters are consumed: leave a clean address behind.
function cleanLaunchUrl() {
  const clean = cleanUrl(location);
  if (clean !== location.pathname + location.search + location.hash) history.replaceState(history.state, '', clean);
}

const edits = createEditGuard();
const installSlot = document.getElementById('install');
renderInstallHint(installSlot, { settings: app.settings });
let updating = Promise.resolve(null);
const screens = startApp(app, document, {
  launchQuery: q, launchTitle: t, onTitleLaunchComplete: cleanLaunchUrl, online: navigator.onLine !== false,
  onUnsavedChange: edits.set,
  onLanguageChange: () => {
    renderFooter(document.getElementById('footer'));
    // A dismissed hint stays dismissed.
    if (installSlot.firstChild) renderInstallHint(installSlot, { settings: app.settings });
    updating.then((redraw) => redraw?.());
  },
});
addEventListener('online', () => screens.setOnline(true));
addEventListener('offline', () => screens.setOnline(false));
if (t === null) cleanLaunchUrl();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  const registering = navigator.serviceWorker.register('sw.js');
  updating = watchForUpdate(navigator.serviceWorker, registering, document.getElementById('update'), () => location.reload(), edits)
    .catch(() => null);
}
