const ACTION_ALIASES = {
  REFUSER: 'REJETER',
  MODIFIER: 'DEMANDER_MODIFICATION',
};

export function getAllowedWorkflowActions(step) {
  const configured = step?.actionsPossibles;
  if (typeof configured !== 'string' || !configured.trim()) {
    return new Set(['APPROUVER', 'REJETER', 'DEMANDER_MODIFICATION']);
  }

  return new Set(configured
    .toUpperCase()
    .split(',')
    .map((action) => action.trim())
    .filter(Boolean)
    .map((action) => ACTION_ALIASES[action] || action));
}
