import { renderHeader } from '../../../src/render/header.js';
import { render } from '../../../src/render/search.js';
import { t } from '../../../src/i18n/strings.js';
import { el, resolveToken } from '../kit.js';

function focusProblems(target, label, frame = target) {
  if (document.activeElement !== target) return [`keyboard focus did not reach ${label}`];
  const style = getComputedStyle(frame);
  return style.outlineStyle === 'solid' && style.outlineColor === resolveToken('--color-focus', 'color')
    && style.outlineWidth === resolveToken('--focus-width', 'width') ? [] : [`${label} has no visible focus ring`];
}

export default {
  name: 'Shell · skip link and keyboard navigation',
  render(container) {
    const skip = el('a', 'skip-link', t('common.skip'), { href: '#shell-content' });
    const header = renderHeader({ settingsOpen: false, onOpenSettings() {} });
    const main = el('div', '', '', { id: 'shell-content', tabindex: '-1' });
    render(main, { status: 'idle' });
    container.append(skip, header, main);
  },
  check(container) {
    const skip = container.querySelector('.skip-link');
    return skip.getBoundingClientRect().bottom <= 0 ? [] : ['the skip link is visible before keyboard focus'];
  },
  realKeys: [{
    keys: ['Tab'],
    after(container) {
      const skip = container.querySelector('.skip-link');
      const rect = skip.getBoundingClientRect();
      const problems = focusProblems(skip, 'the skip link');
      if (rect.top < 0 || rect.bottom > innerHeight || rect.left < 0 || rect.right > innerWidth) {
        problems.push('the focused skip link is outside the viewport');
      }
      return problems;
    },
  }, {
    keys: ['Enter'],
    after(container) {
      const main = container.querySelector('#shell-content');
      return document.activeElement === main ? [] : ['Enter on the skip link does not focus the main content'];
    },
  }, {
    keys: ['Tab'],
    after(container) {
      const problems = focusProblems(container.querySelector('input'), 'the search input', container.querySelector('.search__field'));
      history.replaceState(null, '', location.pathname + location.search);
      return problems;
    },
  }, {
    before(container) {
      container.querySelector('.skip-link').focus();
    },
    keys: ['Tab'],
    after: (container) => focusProblems(container.querySelector('header button'), 'the header button'),
  }, {
    keys: ['Tab'],
    after(container) {
      return document.activeElement === container.querySelector('input') ? [] : ['Tab from the header does not reach the main content'];
    },
  }],
};
