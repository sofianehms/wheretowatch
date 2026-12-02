import { el, icon, variants, resolveToken, applyVariant, checkFocusRing, checkHover, checkNoOverflow, checkDisabledFrame, checkDisabledControl, checkResting } from '../kit.js';

function buttonScenarios() {
  const kinds = [
    ['primary', 'Primary button', { background: '--color-accent', color: '--color-accent-text' }],
    ['secondary', 'Secondary button', { color: '--color-text', borderColor: '--color-border-strong' }],
    ['ghost', 'Ghost button', { color: '--color-text' }],
    ['danger', 'Danger button', { color: '--color-danger', borderColor: '--color-danger' }],
  ];
  return kinds.flatMap(([kind, label, resting]) => variants.map((variant) => ({
    name: `Button · ${kind} · ${variant}`,
    render(container) {
      container.append(applyVariant(el('button', `btn btn--${kind}`, label, { type: 'button' }), variant));
    },
    check(container) {
      const button = container.querySelector('.btn');
      const problems = [...checkFocusRing(container), ...checkHover(container), ...checkNoOverflow(container)];
      if (variant === 'normal') problems.push(...checkResting(button, resting));
      if (kind === 'primary' && button.getBoundingClientRect().height < parseFloat(resolveToken('--tap-size-lg', 'min-height'))) problems.push('the primary button is not at the 48 px primary height');
      if (variant === 'hover' && kind === 'primary') problems.push(...checkResting(button, { color: '--color-accent-text' }));
      if (variant === 'disabled') {
        problems.push(...checkDisabledControl(button));
        if (getComputedStyle(button).opacity !== resolveToken('--disabled-opacity', 'opacity')) problems.push('the disabled button is not at the disabled opacity');
        if (getComputedStyle(button).borderTopStyle === 'dashed') problems.push('the disabled button uses the field frame');
      }
      return problems;
    },
  })));
}

function iconButtonScenarios() {
  return variants.map((variant) => ({
    name: `Icon button · ${variant}`,
    render(container) {
      const button = el('button', 'icon-btn', '', { type: 'button', 'aria-label': 'Close' });
      button.append(icon('close', 'lg'));
      container.append(applyVariant(button, variant));
    },
    check(container) {
      const button = container.querySelector('.icon-btn');
      const problems = [...checkFocusRing(container), ...checkHover(container)];
      if (variant === 'normal') problems.push(...checkResting(button, { color: '--color-text' }));
      if (variant === 'disabled') problems.push(...checkDisabledControl(button), ...checkResting(button, { color: '--color-text' }));
      return problems;
    },
  }));
}

// Text fields have no hover state in the design brief: normal, focus and disabled only.
export const fieldVariants = variants.filter((variant) => variant !== 'hover');

function fieldScenarios() {
  return fieldVariants.map((variant) => ({
    name: `Field · ${variant}`,
    render(container) {
      const field = el('div', 'field');
      const label = el('label', 'field__label', 'TMDB access token', { for: `field-${variant}` });
      label.append(el('small', '', 'Stays on this device'));
      const row = el('div', 'input-row');
      const input = el('input', '', '', { id: `field-${variant}`, type: 'text', placeholder: 'Paste your token' });
      row.append(input);
      field.append(label, row, el('p', 'field__help', 'Free, about 2 minutes.'));
      applyVariant(input, variant);
      container.append(field);
    },
    check: (container) => [
      ...checkFocusRing(container),
      ...(variant === 'disabled' ? [...checkDisabledFrame(container, '.input-row'), ...checkDisabledControl(container.querySelector('input'))] : []),
    ],
  }));
}

export default [...buttonScenarios(), ...iconButtonScenarios(), ...fieldScenarios()];
