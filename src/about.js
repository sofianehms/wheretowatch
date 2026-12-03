// Entry point of the "About and privacy" page.
import { compose } from './compose.js';
import { applyLocale, chooseLocale, resolveLocale, t } from './i18n/strings.js';
import { aboutText, renderAbout } from './render/about.js';
import { icon } from './render/dom.js';
import { renderClearDialog } from './render/settings.js';
import { applyTheme } from './theme.js';

const { settings } = compose();

let scrim = null;
function closeDialog() {
  scrim.remove();
  scrim = null;
}

// The saved language, else the browser's; drawn again when erasing the data changes it.
async function draw() {
  const preferredLocale = chooseLocale(settings.getPref('lang'), navigator.languages);
  const locale = await resolveLocale(preferredLocale);
  applyLocale(locale, document);
  document.title = `${aboutText('title')} · ${t('common.name')}`;
  const { status } = renderAbout({
    header: document.getElementById('header'),
    main: document.getElementById('main'),
    footer: document.getElementById('footer'),
  }, {
    onClear(button) {
      status.replaceChildren();
      const dialog = renderClearDialog({
        onCancel() {
          closeDialog();
          button.focus();
        },
        onConfirm() {
          settings.clearAll();
          applyTheme('dark');
          closeDialog();
          draw().then(({ status: redrawn }) => {
            redrawn.replaceChildren(icon('checkCircle', 'sm'), aboutText('stored.cleared'));
            redrawn.parentElement.querySelector('button').focus();
          });
        },
      });
      scrim = document.createElement('div');
      scrim.className = 'scrim';
      scrim.append(dialog);
      document.body.append(scrim);
      dialog.initialFocus.focus();
    },
  });
  return { status };
}
await draw();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
