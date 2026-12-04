import { applyLocale, chooseLocale, getLocale, loadLocale, setLocale } from '../src/i18n/strings.js';
import { installStateRules } from './states-sim.js';
import { isUnderTapSize, minimumTargetSize } from './states/kit.js';

const targets = 'button, a[href], input, select, summary, label:has(input[type="radio"]), [role="option"], [tabindex]';

function checkTargets(container) {
  const problems = [];
  for (const target of container.querySelectorAll(targets)) {
    const shown = target.checkVisibility({ visibilityProperty: true });
    if (!shown || !target.checkVisibility({ opacityProperty: true, visibilityProperty: true })) {
      // A control hidden on purpose says so in the markup (`hidden`, `aria-hidden` or `inert`); one hidden only by CSS is a defect.
      // Opacity alone does not count (entrance animations start at 0), and a native input drawn by its visible label is fine.
      const drawnByLabel = target.localName === 'input' && target.closest('label')?.checkVisibility({ visibilityProperty: true });
      if (!shown && !drawnByLabel && !target.closest('[hidden], [aria-hidden="true"], [inert]')) {
        const label = target.getAttribute('aria-label') || target.textContent.trim() || target.id;
        problems.push(`<${target.localName}>${label ? ` "${label}"` : ''} is hidden by CSS only (expected control must be visible)`);
      }
      continue;
    }
    // WCAG 2.5.8: a link inside a sentence is exempt from the minimum target size.
    const insideSentence = target.localName === 'a' && getComputedStyle(target).display === 'inline'
      && [...target.parentElement.childNodes].some((node) => node !== target && node.textContent.trim());
    if (insideSentence) continue;
    const { width, height } = target.getBoundingClientRect();
    if (isUnderTapSize(width) || isUnderTapSize(height)) {
      const label = target.getAttribute('aria-label') || target.textContent.trim() || target.id;
      problems.push(`<${target.localName}>${label ? ` "${label}"` : ''} is ${width} × ${height} px (minimum 44 × 44 px)`);
    }
  }
  return problems;
}

// Steps the verify runner replays with trusted key presses (see scripts/verify.mjs).
const keySteps = [];
const zoomChecks = [];
const captureChecks = [];

async function renderView() {
  const view = new URLSearchParams(location.search).get('view');
  const capture = window.statesCapture === true;
  if (!view || !/^[a-z][a-z0-9-]*$/.test(view)) return ['Choose a valid states view.'];

  const locale = chooseLocale(localStorage.getItem('wtw.lang'), navigator.languages);
  const restoreLocale = (container) => {
    if (getLocale() !== locale) {
      container.lang = getLocale();
      applyLocale(locale);
    }
  };
  await loadLocale(locale);
  applyLocale(locale);
  installStateRules();
  const { default: scenarios, check } = await import(`./states/${view}.js`);
  const list = document.querySelector('#scenarios');
  const problems = [];
  const rendered = [];
  window.statesKeySteps = keySteps;
  for (const scenario of scenarios) {
    const section = document.createElement('section');
    const heading = document.createElement('h2');
    heading.textContent = scenario.name;
    heading.lang = 'en';
    const container = document.createElement('div');
    if (view === 'components') {
      container.lang = 'en';
      setLocale('en');
    }
    section.append(heading, container);
    // The title screen redraws itself after an interaction with a fresh h1; the observer applies the heading levels to each render.
    if (view === 'title') new MutationObserver(() => demoteHeadings(container)).observe(container, { childList: true, subtree: true });
    list.append(section);
    try {
      await scenario.render(container);
      rendered.push({ scenario, container });
    } catch (error) {
      problems.push(`${scenario.name}: ${error.message}`);
    } finally {
      restoreLocale(container);
    }
  }

  await document.fonts.ready;
  for (const { scenario, container } of rendered) {
    if (scenario.captureCheck) captureChecks.push({ scenario, container, method: 'captureCheck' });
    if (capture) continue;
    if (scenario.zoomCheck) zoomChecks.push({ scenario, container, method: 'zoomCheck' });
    if (scenario.realKeys) keySteps.push(...scenario.realKeys.map((step) => ({ ...step, container })));
    problems.push(...checkTargets(container).map((problem) => `${scenario.name}: ${problem}`));
    try {
      if (view === 'components') setLocale('en');
      const issues = await scenario.check?.(container) ?? [];
      problems.push(...issues.map((problem) => `${scenario.name}: ${problem}`));
    } catch (error) {
      problems.push(`${scenario.name}: ${error.message}`);
    } finally {
      restoreLocale(container);
      demoteHeadings(container);
    }
  }
  const issues = await check?.() ?? [];
  problems.push(...issues.map((problem) => `${view}: ${problem}`));
  restoreInitialFocus();
  return problems;
}

// The page keeps a single h1: a screen drawn under a scenario heading shows its h1 two levels lower, so the verdict and
// offer headings stay nested under the scenario. It runs on every render of the container, including redraws after an interaction.
function demoteHeadings(container) {
  if (!container.querySelector('h1')) return;
  // The title screen nests its verdict and offer headings (h2) under the demoted h1; other screens only demote the h1.
  const nested = new URLSearchParams(location.search).get('view') === 'title' ? 'h1, h2' : 'h1';
  for (const heading of container.querySelectorAll(nested)) {
    if (heading.dataset.demoted) continue;
    const level = Number(heading.tagName[1]) + 2;
    const next = document.createElement(`h${level}`);
    next.className = heading.className;
    for (const { name, value } of heading.attributes) if (name !== 'class') next.setAttribute(name, value);
    next.dataset.demoted = 'true';
    next.append(...heading.childNodes);
    heading.replaceWith(next);
  }
}

// The checks move focus around; put the keyboard starting point back at the top of the page so a reviewer tabs in document order.
function restoreInitialFocus() {
  const sentinel = document.createElement('span');
  sentinel.tabIndex = -1;
  document.body.prepend(sentinel);
  sentinel.focus();
  sentinel.remove();
  document.activeElement?.blur?.();
  window.scrollTo(0, 0);
}

// Wait for imports and asynchronous renders before capturing or auditing the page.
window.statesRunKeyStep = async (index, phase) => {
  const step = keySteps[index];
  if (phase === 'before') return step.before?.(step.container) ?? [];
  return step.after(step.container);
};

async function runChecks(checks) {
  const problems = [];
  for (const { scenario, container, method } of checks) {
    try {
      const issues = await scenario[method](container);
      problems.push(...issues.map((problem) => `${scenario.name}: ${problem}`));
    } catch (error) {
      problems.push(`${scenario.name}: ${error.message}`);
    }
  }
  return problems;
}

window.statesRunCaptureChecks = () => runChecks(captureChecks);
window.statesRunZoomChecks = () => zoomChecks.length
  ? runChecks(zoomChecks) : ['the short zoom viewport has no open-dialog check'];
window.statesReady = renderView().catch((error) => [error.message]);
