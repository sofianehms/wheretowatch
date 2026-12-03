import { clearErrors } from '../api/diagnostics.js';
import { DEFAULT_QUOTA_CONFIG } from '../api/quota.js';
import { formatNumber, formatResetDate, getLocale, loadLocale, LOCALES, t } from '../i18n/strings.js';
import { applyTheme, THEMES } from '../theme.js';
import { el, externalLink, icon, richText, uniqueId } from './dom.js';

// Theme choice applied but not saved, kept so reopening Settings stays in sync with the page.
let unsavedTheme = null;
// Same for a language that is applied but not saved.
let unsavedLanguage = false;

// Look and icon of each key status (a text label and an icon, never color alone).

const statusLook = {
  saved: ['ok', 'checkCircle'],
  valid: ['ok', 'checkCircle'],
  unverified: ['edit', 'info'],
  removed: ['edit', 'info'],
  edit: ['edit', 'info'],
  testing: ['busy', 'refresh'],
  invalid: ['bad', 'alert'],
  network: ['bad', 'alert'],
  timeout: ['bad', 'alert'],
  quota: ['bad', 'alert'],
  failed: ['bad', 'alert'],
};
const providerSpecific = new Set(['invalid', 'quota']);

function statusText(status, provider, durable) {
  let key = providerSpecific.has(status) ? `settings.status.${status}.${provider}` : `settings.status.${status}`;
  if (!durable && (status === 'saved' || status === 'unverified')) key += '.session';
  return t(key, { provider: t(`settings.${provider}.name`) });
}

function keyField({ provider, settings, checkKey, quotaLimit, durable, onChange, onUpdate = () => {} }) {
  const id = uniqueId(`key-${provider}`);
  const stateId = `${id}-state`;
  const helpId = `${id}-help`;
  let saved = settings.getKey(provider) ?? '';
  // A saved key whose last check failed keeps that status until it is tested again.
  const savedStatus = () => (settings.isUnverified(provider) ? 'unverified' : 'saved');
  let status = saved ? savedStatus() : 'empty';
  let controller = null;
  let busy = false;
  // The last value that was tested and its result, so a tested key is not checked again on Save.
  let tested = null;

  const field = el('div', 'field');
  const label = el('label', 'field__label', t(`settings.${provider}.label`), { for: id });
  label.append(' ', el('small', '', t(`settings.${provider}.badge`)));

  const row = el('div', 'input-row');
  const input = el('input', '', '', {
    id,
    name: id,
    type: 'password',
    value: saved,
    placeholder: t(`settings.${provider}.placeholder`),
    autocomplete: 'off',
    autocapitalize: 'none',
    autocorrect: 'off',
    spellcheck: 'false',
  });
  const toggle = el('button', 'btn btn--ghost', t('settings.key.show'), { type: 'button', 'aria-pressed': 'false' });
  row.append(input, toggle);

  const state = el('p', 'key-state', '', { id: stateId, role: 'status' });
  const buttons = el('div', 'btn-row');
  const test = el('button', 'btn btn--secondary', t('settings.key.test'), { type: 'button' });
  const save = el('button', 'btn btn--secondary', t('settings.key.save'), { type: 'button' });
  buttons.append(test, save);

  const describedBy = [stateId];
  field.append(label, row, state);
  if (provider === 'sa') {
    const limit = formatNumber(quotaLimit?.() ?? DEFAULT_QUOTA_CONFIG.limit);
    field.append(el('p', 'field__help', t('settings.sa.help', { limit }), { id: helpId }));
    describedBy.push(helpId);
  }
  input.setAttribute('aria-describedby', describedBy.join(' '));
  field.append(buttons);

  const value = () => input.value.trim();

  function idleStatus() {
    if (value() === saved) return saved ? savedStatus() : 'empty';
    return 'edit';
  }

  function update() {
    state.replaceChildren();
    state.hidden = status === 'empty';
    state.className = 'key-state';
    if (status !== 'empty') {
      const [tone, iconName] = statusLook[status];
      state.classList.add(`key-state--${tone}`);
      state.append(icon(iconName, 'sm'), statusText(status, provider, durable));
    }
    // aria-disabled keeps the buttons focusable, so keyboard focus is never dropped.
    test.setAttribute('aria-disabled', String(busy || !value()));
    save.setAttribute('aria-disabled', String(busy || value() === saved));
    field.setAttribute('aria-busy', String(busy));
    onUpdate();
  }

  async function runCheck() {
    controller?.abort();
    controller = new AbortController();
    const { signal } = controller;
    busy = true;
    status = 'testing';
    update();
    const checked = value();
    const result = await checkKey(provider, checked, { signal });
    if (signal.aborted) return null;
    tested = { value: checked, result };
    busy = false;
    update();
    return result;
  }

  toggle.addEventListener('click', () => {
    const shown = input.type === 'password';
    input.type = shown ? 'text' : 'password';
    toggle.setAttribute('aria-pressed', String(shown));
    toggle.textContent = t(shown ? 'settings.key.hide' : 'settings.key.show');
  });

  input.addEventListener('input', () => {
    controller?.abort();
    busy = false;
    status = idleStatus();
    update();
  });

  test.addEventListener('click', async () => {
    if (test.getAttribute('aria-disabled') === 'true') return;
    const result = await runCheck();
    if (!result) return;
    const verifiedSaved = result === 'valid' && value() === saved;
    if (verifiedSaved) {
      try {
        settings.setKey(provider, saved);
      } catch {
        // The key stays saved; only the unchecked mark could not be cleared.
      }
    }
    status = verifiedSaved ? 'saved' : result;
    update();
    // A saved key that is now verified ends the first run.
    if (status === 'saved') onChange(provider, status);
  });

  save.addEventListener('click', async () => {
    if (save.getAttribute('aria-disabled') === 'true') return;
    const entered = value();
    let note = null;
    if (entered) {
      // Both keys are checked before they are kept (the optional one costs one call of its
      // monthly quota); a value just tested is not checked again. A network failure still saves it.
      // Only a definitive result is reused; a network failure is checked again now.
      const reusable = tested?.value === entered && (tested.result === 'valid' || tested.result === 'invalid');
      const result = reusable ? tested.result : await runCheck();
      if (!result) return;
      if (result === 'invalid') {
        status = result;
        update();
        return;
      }
      if (result !== 'valid') note = 'unverified';
    }
    try {
      if (entered) settings.setKey(provider, entered, { verified: note === null });
      else settings.removeKey(provider);
    } catch {
      status = 'failed';
      update();
      return;
    }
    saved = entered;
    status = note ?? (entered ? 'saved' : 'removed');
    update();
    onChange(provider, status);
  });

  update();
  return {
    field,
    save,
    dirty: () => value() !== saved,
    busy: () => busy,
    draft: () => (value() === saved ? null : input.value),
    restore(draft) {
      input.value = draft;
      status = idleStatus();
      update();
    },
    abort() {
      controller?.abort();
    },
  };
}

// State of the monthly calls: a text and an icon say it, the bar is decorative.
function usageCard(quotaStatus) {
  const box = el('div', 'usage');
  const meter = el('div', 'meter');
  const line = el('p');
  const bar = el('div', 'meter__bar', '', { 'aria-hidden': 'true' });
  const fill = el('div', 'meter__fill');
  bar.append(fill);
  meter.append(line, bar);
  const help = el('p', 'field__help');
  box.append(el('h3', '', t('settings.usage.title')), meter, help);

  function refresh() {
    const { used, limit, warn, blocked, nextReset } = quotaStatus();
    const state = blocked ? 'blocked' : warn ? 'warning' : 'normal';
    const params = { used: formatNumber(used), limit: formatNumber(limit), date: formatResetDate(nextReset) };
    meter.className = state === 'normal' ? 'meter' : `meter meter--${blocked ? 'danger' : 'caution'}`;
    line.replaceChildren(
      ...(state === 'normal' ? [] : [icon(blocked ? 'alert' : 'gauge', 'sm'), ' ']),
      el('strong', '', t('settings.usage.count', params)), ' ',
      el('span', 'muted', t(`settings.usage.${state}`, params)),
    );
    // Set through the CSSOM: the content security policy refuses inline style attributes.
    fill.style.width = `${blocked ? 100 : Math.min(100, (used / limit) * 100)}%`;
    help.textContent = t('settings.usage.help', params);
  }

  refresh();
  return { box, refresh };
}

/**
 * Confirmation dialog for clearing every stored value. `onConfirm` may throw; the dialog then
 * shows an error and stays open. Focus starts on Cancel and stays inside the dialog.
 * @param {{onCancel: () => void, onConfirm: () => void}} options
 */
export function renderClearDialog({ onCancel, onConfirm }) {
  const titleId = uniqueId('clear-title');
  const bodyId = uniqueId('clear-body');
  const dialog = el('div', 'dialog', '', {
    role: 'alertdialog',
    'aria-modal': 'true',
    'aria-labelledby': titleId,
    'aria-describedby': bodyId,
  });
  const error = el('p', 'key-state key-state--bad', '', { role: 'alert' });
  error.hidden = true;
  const row = el('div', 'btn-row');
  const cancel = el('button', 'btn btn--secondary', t('settings.clear.cancel'), { type: 'button' });
  const confirm = el('button', 'btn btn--primary', t('settings.clear.confirm'), { type: 'button' });
  row.append(cancel, confirm);
  dialog.append(
    el('h2', '', t('settings.clear.title'), { id: titleId }),
    el('p', 'muted', t('settings.clear.body'), { id: bodyId }),
    error,
    row,
  );

  cancel.addEventListener('click', onCancel);
  confirm.addEventListener('click', () => {
    try {
      onConfirm();
    } catch {
      error.replaceChildren(icon('alert', 'sm'), t('settings.clear.error'));
      error.hidden = false;
    }
  });
  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onCancel();
    } else if (event.key === 'Tab') {
      const order = [cancel, confirm];
      const index = order.indexOf(document.activeElement);
      event.preventDefault();
      order[(index + (event.shiftKey ? -1 : 1) + order.length) % order.length].focus();
    }
  });
  dialog.initialFocus = cancel;
  return dialog;
}

/**
 * Settings screen: keys, country (`sources`, `onCountryChange`), theme, data.
 * @param {object} options
 * @param {ReturnType<typeof import('../settings/keys.js').createSettings>} options.settings
 * @param {(provider: 'tmdb'|'sa', value: string, deps: {signal: AbortSignal}) => Promise<string>} options.checkKey
 * @param {() => number} [options.quotaLimit] Monthly call limit of the optional source.
 * @param {ReturnType<typeof import('../api/quota.js').createQuota>['status']} [options.quotaStatus] Shows the usage counter.
 * @param {() => {entries: number, bytes: number}} [options.cacheStats] Shows the diagnostics panel.
 * @param {boolean} [options.durable] False when keys last only for this visit.
 * @param {(provider: 'tmdb'|'sa', outcome: string) => void} [options.onChange] After a key is saved, removed or verified.
 * @param {() => void} [options.onCleared] Called after all data has been cleared.
 * @param {(unsaved: boolean) => void} [options.onUnsavedChange] Whether a key field differs from its saved value.
 * @param {(locale: string) => void} [options.onLanguageChange] After a language is chosen; the owner redraws the screen.
 * @param {{tmdb?: string|null, sa?: string|null}} [options.drafts] Unsaved key values to put back after a redraw.
 * @returns {HTMLElement} The screen, with `pending()`, `confirming()`, `drafts()`, `abort()`, `dispose()`.
 */
export function renderSettings({ settings, checkKey, quotaLimit, quotaStatus, cacheStats, sources, onCountryChange, durable = true, onChange = () => {}, onCleared = () => {}, onUnsavedChange = () => {}, onLanguageChange = () => {}, drafts = {} }) {
  const root = el('div', 'settings');
  let countrySection;
  let diagnostics;
  // A key change alters the active sources, hence the countries.
  const notifyChange = (...args) => (countrySection?.refresh(), diagnostics?.refresh(), onChange(...args));

  const keysId = uniqueId('settings-keys');
  const dataId = uniqueId('settings-data');
  const keys = el('section', '', '', { 'aria-labelledby': keysId });
  const heading = el('h2', '', t('settings.keys.title'), { id: keysId });
  // Only the first field with a pending change has the primary Save.
  let tmdb;
  let sa;
  let languageGroup;
  // Nothing is reported while the fields are built: a redraw must not announce "no draft" in between.
  let ready = false;
  const usage = quotaStatus ? usageCard(quotaStatus) : null;
  const markPrimary = () => {
    // A key test spends a call, so the counter follows every field update.
    usage?.refresh();
    diagnostics?.refresh();
    const first = [tmdb, sa].find((field) => field?.dirty());
    if (ready) onUnsavedChange(Boolean(first));
    // A redraw would cancel a running check and the save that follows it.
    if (languageGroup) languageGroup.disabled = Boolean(tmdb?.busy() || sa?.busy());
    for (const field of [tmdb, sa]) {
      if (field) field.save.className = field === first ? 'btn btn--primary' : 'btn btn--secondary';
    }
  };
  tmdb = keyField({ provider: 'tmdb', settings, checkKey, quotaLimit, durable, onChange: notifyChange, onUpdate: markPrimary });
  sa = keyField({ provider: 'sa', settings, checkKey, quotaLimit, durable, onChange: notifyChange, onUpdate: markPrimary });
  if (drafts.tmdb != null) tmdb.restore(drafts.tmdb);
  if (drafts.sa != null) sa.restore(drafts.sa);
  ready = true;
  markPrimary();
  keys.append(
    heading,
    tmdb.field,
    externalLink(t('settings.tmdb.url'), t('settings.tmdb.create')),
    sa.field,
    externalLink(t('settings.sa.url'), t('settings.sa.create')),
    ...(usage ? [usage.box] : []),
    el('p', 'field__help', t('settings.keys.terms')),
  );
  if (!durable) keys.insertBefore(el('p', 'key-state key-state--edit', t('settings.keys.session'), { role: 'status' }), tmdb.field);

  const data = el('section', '', '', { 'aria-labelledby': dataId });
  const prose = el('div', 'prose');
  const retention = el('p');
  richText(retention, t('settings.data.retention'), { webApp: el('strong', '', t('settings.data.webApp')) });
  prose.append(el('p', '', t('settings.data.privacy')), retention);
  const clear = el('button', 'btn btn--danger', t('settings.data.clear'), { type: 'button' });
  const clearRow = el('div');
  clearRow.append(clear);
  data.append(el('h2', '', t('settings.data.title'), { id: dataId }), prose, clearRow);

  const themeId = uniqueId('settings-theme');
  const helpId = `${themeId}-help`;
  const theme = el('section', '', '', { 'aria-labelledby': themeId });
  const group = el('fieldset', 'segmented', '', { 'aria-describedby': helpId });
  group.append(el('legend', 'visually-hidden', t('settings.theme.title')));
  const themeName = uniqueId('theme');
  const themeNote = el('p', 'key-state key-state--bad', '', { role: 'status' });
  themeNote.hidden = true;
  // An unsaved choice stays selected, with its warning, when Settings reopens.
  const shown = unsavedTheme ?? settings.getPref('theme');
  const showSaveError = () => {
    themeNote.replaceChildren(icon('alert', 'sm'), t('settings.theme.error'));
    themeNote.hidden = false;
  };
  if (unsavedTheme) showSaveError();
  for (const value of THEMES) {
    const label = el('label');
    const radio = el('input', '', '', { type: 'radio', name: themeName, value });
    radio.checked = shown === value;
    radio.addEventListener('change', () => {
      applyTheme(value, root.ownerDocument);
      try {
        settings.setPref('theme', value);
        unsavedTheme = null;
        themeNote.hidden = true;
      } catch {
        unsavedTheme = value;
        showSaveError();
      }
    });
    label.append(radio, t(`settings.theme.${value}`));
    group.append(label);
  }
  theme.append(
    el('h2', '', t('settings.theme.title'), { id: themeId }),
    group,
    el('p', 'field__help', t('settings.theme.help'), { id: helpId }),
    themeNote,
  );

  const languageId = uniqueId('settings-language');
  const language = el('section', '', '', { 'aria-labelledby': languageId });
  languageGroup = el('fieldset', 'segmented');
  languageGroup.append(el('legend', 'visually-hidden', t('settings.language.title')));
  const languageName = uniqueId('language');
  const languageNote = el('p', 'key-state key-state--bad', '', { role: 'status' });
  const showLanguageNote = () => {
    languageNote.replaceChildren(...(unsavedLanguage ? [icon('alert', 'sm'), t('settings.theme.error')] : []));
    languageNote.hidden = !unsavedLanguage;
  };
  showLanguageNote();
  for (const value of LOCALES) {
    const label = el('label');
    const radio = el('input', '', '', { type: 'radio', name: languageName, value });
    radio.checked = getLocale() === value;
    radio.addEventListener('change', async () => {
      const loading = loadLocale(value);
      if (loading) {
        try {
          await loading;
        } catch {
          if (radio.isConnected && radio.checked) {
            languageGroup.querySelector(`input[value="${getLocale()}"]`).checked = true;
            languageNote.replaceChildren(icon('alert', 'sm'), t('settings.language.loadError'));
            languageNote.hidden = false;
          }
          return;
        }
        // The user may leave Settings or pick another language while the request is pending.
        if (!radio.isConnected || !radio.checked) return;
        if (languageGroup.disabled) {
          languageGroup.querySelector(`input[value="${getLocale()}"]`).checked = true;
          return;
        }
      }
      try {
        settings.setPref('lang', value);
        unsavedLanguage = false;
      } catch {
        unsavedLanguage = true;
      }
      showLanguageNote();
      onLanguageChange(value);
    });
    label.append(radio, t(`settings.language.${value}`));
    languageGroup.append(label);
  }
  language.append(el('h2', '', t('settings.language.title'), { id: languageId }), languageGroup, languageNote);

  import('./country.js').then((m) => theme.before(countrySection = m.renderCountry({ settings, sources, onCountryChange })), () => {});

  if (cacheStats) {
    import('./diagnostics.js').then((m) => data.after(diagnostics = m.renderDiagnostics({ quotaStatus, cacheStats })), () => {});
  }

  let scrim = null;
  function closeDialog({ restoreFocus = true } = {}) {
    scrim?.remove();
    scrim = null;
    if (restoreFocus) clear.focus();
  }
  clear.addEventListener('click', () => {
    const dialog = renderClearDialog({
      onCancel: () => closeDialog(),
      onConfirm() {
        settings.clearAll();
        clearErrors();
        unsavedTheme = null;
        unsavedLanguage = false;
        tmdb.abort();
        sa.abort();
        closeDialog({ restoreFocus: false });
        onCleared();
      },
    });
    scrim = el('div', 'scrim');
    scrim.append(dialog);
    root.append(scrim);
    dialog.initialFocus.focus();
  });

  root.confirming = () => scrim !== null;
  root.pending = () => tmdb.busy() || sa.busy();
  root.drafts = () => ({ tmdb: tmdb.draft(), sa: sa.draft() });
  root.abort = () => {
    tmdb.abort();
    sa.abort();
  };
  root.dispose = () => {
    root.abort();
    // Leaving the screen drops the drafts.
    onUnsavedChange(false);
  };
  root.append(keys, theme, language, data);
  return root;
}
