import shell from './components/shell.js';
import controls from './components/controls.js';
import search from './components/search.js';
import surfaces from './components/surfaces.js';
import states from './components/states.js';
import dialogs from './components/dialogs.js';
import samples from './samples.js';

const scenarios = [shell, ...controls, ...search, ...surfaces, ...states, ...dialogs, ...samples];

export default scenarios;

export function check() {
  const problems = [];
  const root = document.documentElement;
  if (root.scrollWidth > root.clientWidth) problems.push('the page scrolls horizontally');
  const required = [
    'Shell · skip link and keyboard navigation',
    'Button · primary · normal', 'Field · normal', 'Search field · normal',
    'Icon button · normal', 'Icon button · hover', 'Icon button · focus', 'Icon button · disabled',
    'Search · combobox keyboard', 'Search · with text and clear button',
    'Search · empty', 'Search · loading', 'Search · no results', 'Search · offline', 'Search · error with retry',
    'Pill · every variant is told apart without color', 'Panel · card', 'List of options · normal',
    'Banner · neutral', 'Banner · caution', 'Banner · danger',
    'Service picker · normal', 'Country row · normal', 'Theme radios', 'Quota · normal',
    'Install prompt', 'Recent titles · rail of four', 'Verdict · not enough data',
    'Country disclosure · closed', 'Country disclosure · open',
    'Confirmation dialog', 'Confirmation dialog · opened from a button',
  ];
  for (const name of required) {
    if (scenarios.filter((scenario) => scenario.name === name).length !== 1) {
      problems.push(`expected exactly one scenario named "${name}"`);
    }
  }
  return problems;
}
