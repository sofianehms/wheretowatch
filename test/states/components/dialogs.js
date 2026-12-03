import { renderClearDialog } from '../../../src/render/settings.js';
import { t } from '../../../src/i18n/strings.js';
import { checkNoOverflow, el, resolveToken } from '../kit.js';

function checkScroll(scrim, buttons) {
  const problems = [];
  const viewport = scrim.getBoundingClientRect();
  if (!['auto', 'scroll'].includes(getComputedStyle(scrim).overflowY)) problems.push('the dialog overlay does not allow scrolling');
  if (scrim.scrollHeight <= scrim.clientHeight) problems.push('the short zoom viewport does not exercise dialog scrolling');
  for (const button of buttons) {
    scrim.scrollTop = 0;
    const rect = button.getBoundingClientRect();
    scrim.scrollTop = Math.max(0, rect.bottom - viewport.bottom);
    const reached = button.getBoundingClientRect();
    if (reached.top < viewport.top || reached.bottom > viewport.bottom + 1
      || reached.left < viewport.left || reached.right > viewport.right) {
      problems.push(`cannot scroll to the full "${button.textContent}" action at 200% text zoom`);
    }
  }
  return problems;
}

export default [
  {
    name: 'Confirmation dialog',
    render(container) {
      container.append(renderClearDialog({ onCancel() {}, onConfirm() {} }));
    },
    check(container) {
      const dialog = container.querySelector('.dialog');
      const problems = checkNoOverflow(container);
      if (dialog.getBoundingClientRect().width > parseFloat(resolveToken('--dialog-max', 'width')) + 1) {
        problems.push('the dialog exceeds its width cap');
      }
      if (dialog.getAttribute('aria-modal') !== 'true') problems.push('the dialog is not modal');
      return problems;
    },
  },
  {
    name: 'Confirmation dialog · opened from a button',
    render(container) {
      const opener = el('button', 'btn btn--danger', t('settings.data.clear'), { type: 'button' });
      opener.addEventListener('click', () => {
        const scrim = el('div', 'scrim');
        const close = () => {
          scrim.remove();
          opener.focus();
        };
        const dialog = renderClearDialog({ onCancel: close, onConfirm: close });
        scrim.append(dialog);
        container.append(scrim);
        dialog.initialFocus.focus();
      });
      container.append(opener);
    },
    check(container) {
      const problems = [];
      const opener = container.querySelector('button');
      opener.click();
      const dialog = container.querySelector('[role="alertdialog"]');
      if (!dialog) return ['the dialog does not open'];
      const [cancel, confirm] = dialog.querySelectorAll('button');
      if (document.activeElement !== cancel) problems.push('focus does not start on Cancel');
      const press = (key) => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
      press('Tab');
      if (document.activeElement !== confirm) problems.push('Tab leaves the dialog');
      press('Tab');
      if (document.activeElement !== cancel) problems.push('Tab does not wrap inside the dialog');
      press('Escape');
      if (dialog.isConnected) problems.push('Escape does not close the dialog');
      if (document.activeElement !== opener) problems.push('focus does not return to the opener');
      return problems;
    },
    async zoomCheck(container) {
      const opener = container.querySelector('button');
      opener.click();
      const scrim = container.querySelector('.scrim');
      const buttons = scrim?.querySelectorAll('[role="alertdialog"] button');
      try {
        if (buttons?.length !== 2) return ['the open dialog must have two actions'];
        await Promise.all(scrim.getAnimations({ subtree: true }).filter((animation) => Number.isFinite(animation.effect.getComputedTiming().endTime)).map((animation) => animation.finished));
        return checkScroll(scrim, buttons);
      } finally {
        scrim?.remove();
      }
    },
  },
];
