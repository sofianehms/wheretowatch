import settings from './settings.js';

export default {
  title: 'Ajouter à l’écran d’accueil',
  step1: 'Touchez « {action} » dans Safari.',
  'step1.action': 'Partager',
  step2: 'Choisissez « {action} ».',
  'step2.action': 'Sur l’écran d’accueil',
  step3: 'Laissez l’option « {action} » activée.',
  'step3.action': settings['data.webApp'],
  note: 'L’app installée a son propre espace de stockage. Collez de nouveau vos clés dans l’app.',
  dismiss: 'Fermer',
};
