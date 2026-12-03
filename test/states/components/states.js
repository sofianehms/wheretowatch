import { el, icon, icons, fillClass, resolveToken, applyVariant, checkFocusRing, checkHover, checkNoOverflow } from '../kit.js';

let pickerCount = 0;
function renderServicePicker(container) {
  const id = `service-pick-${pickerCount += 1}`;
  const pick = el('div', 'service-pick');
  const wrap = el('div', 'select-wrap');
  const select = el('select', 'select', '', { id, 'aria-label': 'Streaming service' });
  for (const name of ['Netflix', 'Disney+']) select.append(el('option', '', name));
  wrap.append(select, icon('chevron'));
  pick.append(el('label', '', 'Service', { for: id }), wrap);
  container.append(pick);
}

function stateScenarios() {
  const verdictCard = (kind, iconName, headline, detail, body) => {
    const verdict = el('div', `verdict verdict--${kind}`);
    const mark = icon(iconName, 'lg');
    mark.classList.add('verdict__icon');
    verdict.append(mark, el('p', 'verdict__headline', headline), el('p', 'verdict__detail', detail));
    if (body) verdict.append(el('div', 'verdict__body', body));
    return verdict;
  };
  return [
    {
      name: 'Panel · verdict · no result',
      render: (container) => container.append(verdictCard('absent', 'ban', 'Not found on Netflix here', 'No source lists this title in your country')),
      check(container) {
        const icon = container.querySelector('.verdict__icon');
        const problems = checkNoOverflow(container);
        if (icon.querySelector('path').getAttribute('d') !== icons.ban) problems.push('the no-result verdict does not use the barred circle');
        if (getComputedStyle(icon).color !== resolveToken('--color-text-muted', 'color')) problems.push('the no-result verdict icon is not gray');
        return problems;
      },
    },
    {
      name: 'Panel · verdict · error',
      render(container) {
        const verdict = verdictCard('error', 'alert', 'The lookup failed', 'Try again in a moment');
        verdict.setAttribute('role', 'alert');
        container.append(verdict);
      },
      check(container) {
        const problems = checkNoOverflow(container);
        const colour = getComputedStyle(container.querySelector('.verdict__icon')).color;
        if (colour !== resolveToken('--color-danger', 'color')) problems.push('the error verdict icon has no danger color');
        if (!container.querySelector('.verdict--error[role="alert"]')) problems.push('the error verdict is not announced as an alert');
        return problems;
      },
    },
    {
      name: 'Banner · offline with reason',
      render(container) {
        const banner = el('div', 'banner banner--caution', '', { role: 'status' });
        const body = el('div');
        body.append(el('strong', 'banner__title', 'You are offline'), el('span', '', 'Search is paused. Titles you opened before still work.'));
        const actions = el('div', 'banner__actions');
        actions.append(el('button', 'btn btn--ghost', 'Try again', { type: 'button' }));
        body.append(actions);
        banner.append(icon('alert'), body);
        container.append(banner);
      },
      check(container) {
        const text = container.querySelector('.banner').textContent;
        return /offline/i.test(text) && /paused|still work/i.test(text) ? checkNoOverflow(container) : ['the offline banner gives no reason'];
      },
    },
    {
      name: 'Service picker · normal',
      render: renderServicePicker,
      check: checkNoOverflow,
    },
    {
      name: 'Service picker · focus',
      render(container) {
        renderServicePicker(container);
        applyVariant(container.querySelector('select'), 'focus');
      },
      check: (container) => [...checkFocusRing(container), ...checkNoOverflow(container)],
    },
    ...['closed', 'open'].map((state) => ({
      name: `Country disclosure · ${state}`,
      render(container) {
        const details = el('details', 'disclosure');
        if (state === 'open') details.open = true;
        const summary = el('summary');
        const chevron = icon('chevron');
        chevron.classList.add('chev');
        summary.append(el('h2', 'group__title', 'Elsewhere in Europe'), chevron);
        const list = el('ul', 'countries');
        list.append(el('li', 'country country--static', 'France'));
        details.append(summary, list);
        container.append(details);
      },
      check(container) {
        const details = container.querySelector('details');
        const problems = checkNoOverflow(container);
        if (!details.querySelector(':scope > summary > h2.group__title')) problems.push('the disclosure summary lacks its level-two heading');
        if (details.open !== (state === 'open')) problems.push('the disclosure starts in the wrong state');
        return problems;
      },
    })),
    ...['normal', 'hover', 'focus'].map((variant) => ({
      name: `Country row · ${variant}`,
      render(container) {
        const row = el('div', 'country');
        const toggle = applyVariant(el('button', 'country__toggle', '', { type: 'button', 'aria-expanded': 'false' }), variant);
        const name = el('span', 'country__name', 'France');
        toggle.append(name, el('span', 'badge badge--disagree', 'Sources disagree'), icon('chevron'));
        row.append(toggle);
        container.append(row);
      },
      check: (container) => [...checkFocusRing(container), ...checkHover(container), ...checkNoOverflow(container)],
    })),
    {
      name: 'Theme radios',
      render(container) {
        const group = el('fieldset', 'segmented');
        group.append(el('legend', 'visually-hidden', 'Theme'));
        ['Auto', 'Light', 'Dark'].forEach((name, index) => {
          const label = el('label');
          const input = el('input', '', '', { type: 'radio', name: 'theme-sample', value: name.toLowerCase() });
          input.checked = index === 2;
          if (index === 1) { input.classList.add('is-focus'); input.dataset.expectFocus = 'true'; }
          label.append(input, name);
          group.append(label);
        });
        container.append(group);
      },
      check(container) {
        const checkedLabel = container.querySelector('label:has(input:checked)');
        const problems = checkFocusRing(container);
        if (getComputedStyle(checkedLabel).boxShadow === 'none') problems.push('the selected theme has no marker');
        return problems;
      },
    },
    ...[['', 'Usage · normal', 0.3], ['caution', 'Usage · nearly reached', 0.9]].map(([kind, name, share]) => ({
      name: `Quota · ${kind || 'normal'}`,
      render(container) {
        const usage = el('div', 'usage');
        const meter = el('div', `meter${kind ? ` meter--${kind}` : ''}`);
        const bar = el('div', 'meter__bar', '', { role: 'meter', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(share * 100), 'aria-label': name });
        const fill = el('div', 'meter__fill');
        fill.classList.add(fillClass(share));
        bar.append(fill);
        meter.append(el('span', '', `${Math.round(share * 100)} of 100 lookups used this month`), bar);
        usage.append(meter);
        container.append(usage);
        if (kind) {
          const banner = el('div', 'banner banner--caution', '', { role: 'status' });
          const body = el('div');
          body.append(el('strong', 'banner__title', 'Quota nearly reached'), el('span', '', 'Lookups pause at the limit.'));
          banner.append(icon('alert'), body);
          container.append(banner);
        }
      },
      check: checkNoOverflow,
    })),
    {
      name: 'Quota · exhausted',
      render(container) {
        const banner = el('div', 'banner banner--danger', '', { role: 'alert' });
        const body = el('div');
        body.append(el('strong', 'banner__title', 'Monthly quota used up'), el('span', '', 'Lookups resume next month.'));
        banner.append(icon('alert'), body);
        container.append(banner);
      },
      check: checkNoOverflow,
    },
  ];
}

export default stateScenarios();
