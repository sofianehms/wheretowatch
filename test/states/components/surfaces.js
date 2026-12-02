import { renderBanners } from '../../../src/render/banners.js';
import { el, icon, icons, variants, resolveToken, checkHover, checkNoOverflow, checkSkeletonVisible } from '../kit.js';

function pillScenarios() {
  const pills = [
    ['confirmed', 'check', 'Confirmed by both sources'],
    ['disagree', 'alert', 'Sources disagree'],
    ['single', 'info', 'JustWatch only'],
    ['single', 'external', 'Movie of the Night only'],
  ];
  return [
    ...pills.map(([kind, iconName, text]) => ({
      name: `Pill · ${text}`,
      render(container) {
        const pill = el('span', `pill pill--${kind}`);
        pill.append(icon(iconName, 'sm'), text);
        container.append(pill);
      },
    })),
    {
      name: 'Pill · every variant is told apart without color',
      render(container) {
        const wrap = el('div', 'btn-row');
        for (const [kind, iconName, text] of pills) {
          const pill = el('span', `pill pill--${kind}`);
          pill.append(icon(iconName, 'sm'), text);
          wrap.append(pill);
        }
        container.append(wrap);
      },
      check(container) {
        const rendered = [...container.querySelectorAll('.pill')];
        const problems = [];
        if (rendered.length !== pills.length) problems.push('a pill variant is missing');
        rendered.forEach((pill, index) => {
          if (pill.textContent !== pills[index][2]) problems.push(`the pill "${pills[index][2]}" shows "${pill.textContent}"`);
          if (!pill.checkVisibility() || !pill.querySelector('svg path')) problems.push(`the pill "${pills[index][2]}" has no visible icon or label`);
        });
        for (const field of ['textContent', 'icon']) {
          const values = rendered.map((pill) => (field === 'icon' ? pill.querySelector('path').getAttribute('d') : pill.textContent));
          if (new Set(values).size !== values.length) problems.push(`two pills share one ${field === 'icon' ? 'icon' : 'label'}`);
        }
        return problems;
      },
    },
  ];
}

function bannerScenarios() {
  return [['', 'Notice'], ['caution', 'Quota nearly reached'], ['danger', 'Something went wrong']].map(([kind, title]) => ({
    name: `Banner · ${kind || 'neutral'}`,
    render(container) {
      const slot = el('div');
      renderBanners(slot, [{ tone: kind, title, message: 'A short explanation with the next step.' }]);
      container.append(slot);
    },
    check(container) {
      const banner = container.querySelector('.banner');
      const style = getComputedStyle(banner);
      const markerColor = kind ? `--color-${kind}` : '--color-border-strong';
      const problems = checkNoOverflow(container);
      if (style.backgroundColor !== resolveToken('--color-surface', 'background-color')) problems.push('the banner does not use the expected surface');
      if (style.borderLeftStyle !== 'solid'
        || style.borderLeftWidth !== resolveToken('--space-1', 'padding-left')
        || style.borderLeftColor !== resolveToken(markerColor, 'color')) problems.push('the banner has the wrong leading border');
      if (kind) {
        const marker = banner.querySelector(':scope > .icon');
        if (marker?.querySelector('path')?.getAttribute('d') !== icons.alert
          || !marker.checkVisibility({ opacityProperty: true, visibilityProperty: true })
          || !marker.getBoundingClientRect().width || !marker.getBoundingClientRect().height
          || getComputedStyle(marker).color !== resolveToken(markerColor, 'color')) problems.push('the banner lacks its visible warning marker');
      }
      return problems;
    },
  }));
}

function listScenarios() {
  const rows = [
    ['Dark', 'Series · 2015', 'tone-1', 'DA'],
    ['Dune', 'Movie · 2021', 'tone-3', 'DU'],
  ];
  return variants.filter((variant) => variant !== 'disabled').map((variant) => ({
    name: `List of options · ${variant}`,
    render(container) {
      const list = el('ul', 'listbox', '', { role: 'listbox', 'aria-label': 'Suggestions' });
      rows.forEach(([title, meta, tone, initials], index) => {
        const option = el('li', 'option', '', { role: 'option', tabindex: '-1', 'aria-selected': String(variant === 'focus' && index === 0) });
        const poster = el('div', `poster ${tone}`, initials, { 'aria-hidden': 'true' });
        const lines = el('span', 'option__lines');
        lines.append(el('span', 'option__title', title), el('span', 'option__meta', meta));
        option.append(poster, lines);
        if (variant === 'hover' && index === 0) option.classList.add('is-hover');
        list.append(option);
      });
      const anchor = el('div', 'sample-anchor');
      anchor.append(list);
      container.append(anchor);
    },
    check(container) {
      const problems = checkHover(container);
      const active = container.querySelector('[aria-selected="true"]');
      if (active && getComputedStyle(active).boxShadow === 'none') problems.push('the active option has no marker');
      return problems;
    },
  }));
}

function panelScenarios() {
  return [
    {
      name: 'Panel · card',
      render(container) {
        const card = el('div', 'card');
        card.append(el('h3', 'section-title', 'Get a free key'), el('p', 'muted small', 'Two short steps.'));
        container.append(card);
      },
      check(container) {
        const card = container.querySelector('.card');
        const page = getComputedStyle(document.body).backgroundColor;
        const problems = checkNoOverflow(container);
        if (getComputedStyle(card).backgroundColor === page) problems.push('the card surface blends into the page');
        return problems;
      },
    },
    {
      name: 'Panel · verdict · available, reference country first',
      render(container) {
        const verdict = el('section', 'verdict verdict--available', '', { 'aria-labelledby': 'verdict-available-head' });
        const home = el('p', 'home');
        const where = el('span', 'home__where', 'France ');
        where.append(el('small', '', 'your country'));
        const status = el('span', 'status status--no');
        status.append(icon('ban', 'sm'), 'Not on Netflix');
        home.append(where, status);
        const mark = icon('check', 'lg');
        mark.classList.add('verdict__icon');
        verdict.append(
          home, mark,
          el('h3', 'verdict__headline', 'Available on Netflix in 21 countries', { id: 'verdict-available-head' }),
          el('p', 'verdict__detail', 'Both sources · 21 Nov 2026'),
        );
        container.append(verdict);
      },
      check(container) {
        const problems = checkNoOverflow(container);
        const verdict = container.querySelector('.verdict');
        if (verdict.firstElementChild !== container.querySelector('.home')) problems.push('the reference-country row is not the first line of the verdict');
        const home = container.querySelector('.home');
        if (!home || !/your country/.test(home.textContent) || !home.querySelector('.status svg')) problems.push('the reference row lacks its label or its status icon');
        else if (getComputedStyle(home).backgroundColor !== resolveToken('--color-surface-raised', 'background-color')) problems.push('the reference row is not on the raised surface');
        return problems;
      },
    },
    {
      name: 'Panel · skeleton while loading',
      render(container) {
        const stack = el('div', 'skeleton-stack', '', { role: 'status', 'aria-label': 'Loading availability' });
        stack.append(el('span', 'skeleton skeleton--line skeleton--short', '', { 'aria-hidden': 'true' }), el('span', 'skeleton skeleton--row', '', { 'aria-hidden': 'true' }));
        container.append(stack);
      },
      check(container) {
        const lines = container.querySelectorAll('.skeleton');
        if (lines.length < 2) return ['the loading sample does not render its placeholders'];
        const problems = checkSkeletonVisible(container);
        if (!container.querySelector('[role="status"][aria-label]')) problems.push('the loading state is not announced');
        const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
        const animated = getComputedStyle(lines[0]).animationName !== 'none';
        if (reduced && animated) problems.push('the skeleton still pulses under reduced motion');
        if (!reduced && !animated) problems.push('the skeleton does not pulse');
        return problems;
      },
    },
  ];
}

export default [...pillScenarios(), ...bannerScenarios(), ...listScenarios(), ...panelScenarios()];
