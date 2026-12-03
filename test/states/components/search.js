import { render } from '../../../src/render/search.js';
import { offlineBanner, renderBanners } from '../../../src/render/banners.js';
import { t } from '../../../src/i18n/strings.js';
import { applyVariant, checkDisabledControl, checkDisabledFrame, checkFocusRing, checkNoOverflow, checkSkeletonVisible, el } from '../kit.js';
import { fieldVariants } from './controls.js';

function searchScenarios() {
  return fieldVariants.map((variant) => ({
    name: `Search field · ${variant}`,
    render(container) {
      const { input } = render(container, { status: 'idle', online: variant !== 'disabled' });
      applyVariant(input, variant);
    },
    check: (container) => [
      ...checkFocusRing(container),
      ...(variant === 'disabled' ? [...checkDisabledFrame(container, '.search__field'), ...checkDisabledControl(container.querySelector('input'))] : []),
    ],
  }));
}

const query = 'du';
const results = {
  status: 'results', query, titles: [
    { title: 'The Duel', mediaType: 'movie', year: 1971 },
    { title: 'Dune', mediaType: 'movie', year: 2021 },
  ],
};

const press = (input, key) => input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
const clearButton = (container) => container.querySelector('.search__field button');

function checkPopover(container) {
  const field = container.querySelector('.search__field').getBoundingClientRect();
  const list = container.querySelector('[role="listbox"]');
  const box = list.getBoundingClientRect();
  const next = container.parentElement.nextElementSibling;
  const problems = [];
  if (list.hidden || !box.height) problems.push('the suggestions are hidden');
  if (matchMedia('(min-width: 48rem)').matches) {
    if (getComputedStyle(list).position !== 'absolute') problems.push('the suggestions lose their production popover placement');
    if (box.top < field.bottom || box.bottom + scrollY > document.documentElement.scrollHeight
      || box.left < field.left || box.right > field.right) problems.push('the suggestion popover is misplaced or clipped');
    if (!next || box.bottom > next.getBoundingClientRect().top) problems.push('the suggestion popover covers the next scenario');
  }
  return problems;
}

function checkKeyboard(container) {
  const input = container.querySelector('[role="combobox"]');
  const list = container.querySelector('[role="listbox"]');
  const options = [...list.children];
  const active = (option) => input.getAttribute('aria-activedescendant') === option.id
    && option.getAttribute('aria-selected') === 'true';
  const closed = () => list.hidden && input.getAttribute('aria-expanded') === 'false' && !input.hasAttribute('aria-activedescendant');
  const problems = [];
  input.focus();
  press(input, 'Escape');
  if (!closed() || input.value !== query) problems.push('the first Escape does not close the list and preserve the query');
  press(input, 'ArrowUp');
  if (list.hidden || input.getAttribute('aria-expanded') !== 'true' || !active(options.at(-1))) problems.push('ArrowUp from a closed list does not open on the last option');
  press(input, 'ArrowDown');
  if (!active(options[0])) problems.push('ArrowDown does not wrap to the first option');
  press(input, 'ArrowDown');
  if (!active(options[1])) problems.push('ArrowDown does not move to the next option');
  press(input, 'ArrowUp');
  if (!active(options[0])) problems.push('ArrowUp does not move to the previous option');
  press(input, 'Enter');
  if (container.chosen !== results.titles[0] || !closed()) problems.push('Enter does not choose the active option and dismiss the list');
  press(input, 'ArrowDown');
  if (list.hidden || !active(options[0])) problems.push('ArrowDown from a closed list does not open on the first option');
  press(input, 'Tab');
  if (!closed()) problems.push('Tab does not dismiss the list');
  return problems;
}

const combobox = {
  name: 'Search · combobox keyboard',
  render(container) {
    render(container, results, { onChoose: (title) => { container.chosen = title; } });
    const list = container.querySelector('[role="listbox"]');
    if (getComputedStyle(list).position === 'absolute') {
      container.style.paddingBottom = `calc(${list.offsetHeight}px + var(--space-2))`;
    }
  },
  captureCheck: checkPopover,
  check(container) {
    const input = container.querySelector('[role="combobox"]');
    const list = container.querySelector('[role="listbox"]');
    const options = [...list.children];
    const problems = checkPopover(container);
    if (input.getAttribute('aria-controls') !== list.id) problems.push('the combobox does not control its listbox');
    if (getComputedStyle(list.querySelector('mark')).textDecorationLine !== 'underline') problems.push('the matched text is not underlined');
    if (container.querySelector('[role="status"]').textContent !== t('search.count.other', { n: options.length })) problems.push('the suggestion count is not announced');
    return problems;
  },
  realKeys: [{
    keys: [],
    after: checkKeyboard,
  }, {
    before(container) {
      container.querySelector('input').focus();
      press(container.querySelector('input'), 'ArrowDown');
    },
    keys: ['Escape'],
    after(container) {
      return container.querySelector('ul').hidden && container.querySelector('input').value === query
        ? [] : ['the first real Escape does not dismiss the suggestions and preserve the query'];
    },
  }, {
    keys: ['Escape'],
    after(container) {
      return container.querySelector('input').value === '' ? [] : ['the second real Escape does not clear the query'];
    },
  }],
};

const populated = {
  name: 'Search · with text and clear button',
  render(container) {
    render(container, { status: 'idle', value: 'dune' });
  },
  captureCheck(container) {
    return container.querySelector('input').value === 'dune'
      && clearButton(container)?.checkVisibility({ opacityProperty: true, visibilityProperty: true })
      ? checkNoOverflow(container) : ['the populated search and its clear button must be visible at capture time'];
  },
  realKeys: [{
    before(container) {
      clearButton(container).focus();
    },
    keys: ['Enter'],
    after(container) {
      const input = container.querySelector('input');
      const problems = [];
      if (input.value || !clearButton(container).hidden) problems.push('Enter does not empty the field and hide the clear button');
      if (document.activeElement !== input) problems.push('focus does not return to the search field after clearing');
      return problems;
    },
  }],
};

function renderPanel(container, state, handlers) {
  render(container, state, handlers);
  container.querySelector('.search').classList.add('sample-anchor');
}

export default [
  ...searchScenarios(),
  combobox,
  {
    name: 'Search · empty',
    render: (container) => render(container, { status: 'idle' }),
    check: (container) => container.querySelector('input').value === '' ? checkNoOverflow(container) : ['the empty search holds text'],
  },
  populated,
  {
    name: 'Search · loading',
    render(container) {
      renderPanel(container, { status: 'loading', query: 'dune' });
    },
    check(container) {
      if (container.querySelectorAll('.skeleton').length < 2) return ['the loading state has no placeholders'];
      return [...checkSkeletonVisible(container), ...checkNoOverflow(container)];
    },
  },
  {
    name: 'Search · no results',
    render(container) {
      renderPanel(container, { status: 'empty', query: 'zzzz' });
    },
    check(container) {
      const note = container.querySelector('.listbox__note');
      return note?.checkVisibility() && note.textContent.includes(t('search.none.title', { q: 'zzzz' }))
        ? checkNoOverflow(container) : ['the no-results message is missing'];
    },
  },
  {
    name: 'Search · offline',
    render(container) {
      const slot = el('div');
      render(container, { status: 'idle', online: false });
      renderBanners(slot, [offlineBanner()]);
      container.append(slot);
    },
    check(container) {
      const banner = container.querySelector('.banner');
      const problems = [...checkDisabledFrame(container, '.search__field'), ...checkNoOverflow(container)];
      if (!banner?.checkVisibility() || !banner.textContent.includes(t('banners.offline.text'))) problems.push('the offline banner gives no reason');
      return problems;
    },
  },
  {
    name: 'Search · error with retry',
    render(container) {
      renderPanel(container, { status: 'error', query: 'dune', error: { type: 'timeout' } }, {
        onRetry(value) { container.retried = value; },
      });
    },
    check(container) {
      const retry = container.querySelector('.listbox button');
      const status = container.querySelector('[role="status"]');
      const problems = checkNoOverflow(container);
      if (!retry?.checkVisibility() || retry.textContent !== t('search.retry')) problems.push('the search error has no visible retry action');
      retry?.click();
      if (container.retried !== 'dune') problems.push('retry does not submit the failed query');
      if (!status?.textContent.includes(t('search.error.timeout'))) problems.push('the search error is not announced');
      return problems;
    },
  },
];
