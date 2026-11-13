const DONE_TASK_STATUSES = new Set(['TERMINEE', 'ANNULEE']);
const APPROVED_STEP_STATUSES = new Set(['VALIDEE', 'APPROUVE']);
const DECIDED_STEP_STATUSES = new Set(['VALIDEE', 'APPROUVE', 'REFUSEE', 'EN_REVISION']);

const statusOf = (value) => String(value || '').trim().toUpperCase();

function scopeProjects(projects, voletType, userId) {
  if (userId === null || userId === undefined) return [];
  return (projects || []).filter((project) => {
    if (voletType === 'CLIENT') return String(project.clientId) === String(userId);
    return (project.volets || []).some((volet) => statusOf(volet.type) === 'PARTENAIRE'
      && String(volet.partenaireId) === String(userId));
  });
}

function getRoleData(projects, voletType) {
  const volets = (projects || []).flatMap((project) =>
    (project.volets || [])
      .filter((volet) => statusOf(volet.type) === voletType)
      .map((volet) => ({ ...volet, project }))
  );
  const steps = volets.flatMap((volet) => (volet.etapes || []).map((step) => ({ ...step, project: volet.project })));
  const tasks = volets.flatMap((volet) => (volet.taches || []).map((task) => ({ ...task, project: volet.project })));
  return { volets, steps, tasks };
}

function monthSeries(items) {
  const now = new Date();
  const months = Array.from({ length: 6 }, (_, index) => new Date(now.getFullYear(), now.getMonth() - 6 + index, 1));
  const counts = new Map(months.map((month) => [`${month.getFullYear()}-${month.getMonth()}`, 0]));
  items.forEach((item) => {
    const value = item.tiersValideAt || item.entrepriseValideAt || item.decisionAt;
    if (!value) return;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return;
    const key = `${date.getFullYear()}-${date.getMonth()}`;
    if (counts.has(key)) counts.set(key, counts.get(key) + 1);
  });
  return months.map((month) => ({
    label: month.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', ''),
    count: counts.get(`${month.getFullYear()}-${month.getMonth()}`) || 0,
  }));
}

export function getWorkspaceAnalytics(projects, voletType, userId) {
  const role = voletType === 'CLIENT' ? 'CLIENT' : 'PARTENAIRE';
  const scopedProjects = scopeProjects(projects, voletType, userId);
  const { volets, steps, tasks: voletTasks } = getRoleData(scopedProjects, voletType);
  const tasks = voletTasks.filter((task) => String(task.responsableId) === String(userId));
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const completedTasks = tasks.filter((task) => statusOf(task.statut) === 'TERMINEE');
  const openTasks = tasks.filter((task) => !DONE_TASK_STATUSES.has(statusOf(task.statut)));
  const overdueTasks = openTasks.filter((task) => task.dateEcheance && String(task.dateEcheance).slice(0, 10) < todayIso);
  const upcomingTasks = openTasks.filter((task) => task.dateEcheance && String(task.dateEcheance).slice(0, 10) >= todayIso)
    .sort((a, b) => String(a.dateEcheance).localeCompare(String(b.dateEcheance)));
  const soonTasks = upcomingTasks.filter((task) => {
    const date = new Date(`${String(task.dateEcheance).slice(0, 10)}T00:00:00`);
    return date.getTime() - today.getTime() <= 7 * 24 * 60 * 60 * 1000;
  });
  const approvedSteps = steps.filter((step) => APPROVED_STEP_STATUSES.has(statusOf(step.statut)));
  const responsibleSteps = steps.filter((step) => {
    const authorization = statusOf(step.roleAutorise);
    return authorization.includes(role) || authorization.includes('DOUBLE');
  });
  const approvedResponsibleSteps = responsibleSteps.filter((step) => APPROVED_STEP_STATUSES.has(statusOf(step.statut)));
  const decidedSteps = responsibleSteps.filter((step) => DECIDED_STEP_STATUSES.has(statusOf(step.statut)));
  const revisionSteps = responsibleSteps.filter((step) => ['EN_REVISION', 'REFUSEE'].includes(statusOf(step.statut)));
  const awaitingSteps = responsibleSteps.filter((step) => {
    if (statusOf(step.statut) !== 'EN_ATTENTE_VALIDATION') return false;
    const authorization = `${step.roleAutorise || ''} ${step.validateur || ''}`.toUpperCase();
    if (authorization.includes('DOUBLE')) return !step.valideParTiers;
    return authorization.includes(role);
  });
  const taskStatusCounts = [
    { label: 'À faire', count: tasks.filter((task) => statusOf(task.statut) === 'A_FAIRE').length, tone: 'blue' },
    { label: 'En cours', count: tasks.filter((task) => statusOf(task.statut) === 'EN_COURS').length, tone: 'amber' },
    { label: 'En attente', count: tasks.filter((task) => statusOf(task.statut) === 'EN_ATTENTE_VALIDATION').length, tone: 'purple' },
    { label: 'Terminées', count: completedTasks.length, tone: 'green' },
  ];
  const deadlineBuckets = [
    { label: 'En retard', count: overdueTasks.length, tone: 'red' },
    { label: '7 prochains jours', count: soonTasks.length, tone: 'amber' },
    { label: '8 à 30 jours', count: upcomingTasks.filter((task) => {
      const due = new Date(`${String(task.dateEcheance).slice(0, 10)}T00:00:00`);
      return due.getTime() - today.getTime() > 7 * 24 * 60 * 60 * 1000 && due.getTime() - today.getTime() <= 30 * 24 * 60 * 60 * 1000;
    }).length, tone: 'blue' },
    { label: 'Dans plus de 30 jours', count: upcomingTasks.filter((task) => {
      const due = new Date(`${String(task.dateEcheance).slice(0, 10)}T00:00:00`);
      return due.getTime() - today.getTime() > 30 * 24 * 60 * 60 * 1000;
    }).length, tone: 'green' },
    { label: 'Sans échéance', count: openTasks.filter((task) => !task.dateEcheance).length, tone: 'purple' },
  ];
  const projectStatuses = new Map();
  scopedProjects.forEach((project) => {
    const label = statusOf(project.statut) || 'SANS STATUT';
    projectStatuses.set(label, (projectStatuses.get(label) || 0) + 1);
  });
  const statusLabels = { ACTIF: 'Actifs', EN_COURS: 'En cours', EN_PAUSE: 'En pause', CLOTURE: 'Clôturés', CLOTUREE: 'Clôturés', TERMINE: 'Terminés', TERMINEE: 'Terminés', ARCHIVE: 'Archivés' };
  const projectStatusCounts = [...projectStatuses.entries()].map(([status, count]) => ({
    label: statusLabels[status] || status.replaceAll('_', ' ').toLowerCase(),
    count,
    tone: ['CLOTURE', 'CLOTUREE', 'TERMINE', 'TERMINEE', 'ARCHIVE'].includes(status) ? 'green' : status === 'EN_PAUSE' ? 'amber' : 'blue',
  }));
  const progress = steps.length
    ? Math.round((approvedSteps.length / steps.length) * 100)
    : scopedProjects.length
      ? Math.round(scopedProjects.reduce((sum, project) => sum + (Number(project.avancement) || 0), 0) / scopedProjects.length)
      : 0;
  const responsibilityProgress = responsibleSteps.length
    ? Math.round((approvedResponsibleSteps.length / responsibleSteps.length) * 100)
    : 0;
  const taskCompletionRate = tasks.length ? Math.round((completedTasks.length / tasks.length) * 100) : 0;
  const acceptanceRate = decidedSteps.length ? Math.round((approvedSteps.length / decidedSteps.length) * 100) : null;
  const overdueRate = openTasks.length ? Math.round((overdueTasks.length / openTasks.length) * 100) : 0;
  const monthlyApprovals = monthSeries(approvedResponsibleSteps);
  const currentMonthApprovals = monthlyApprovals.at(-1)?.count || 0;
  const previousMonthApprovals = monthlyApprovals.at(-2)?.count || 0;
  const approvalChange = previousMonthApprovals
    ? Math.round(((currentMonthApprovals - previousMonthApprovals) / previousMonthApprovals) * 100)
    : null;
  const priorityItems = [
    ...overdueTasks.map((task) => ({
      key: `task-${task.id}`, projectId: task.project.id, title: task.titre || 'Tâche sans titre',
      detail: `${task.project.nom} · échéance dépassée le ${new Date(`${task.dateEcheance}T00:00:00`).toLocaleDateString('fr-FR')}`,
      tone: 'danger',
    })),
    ...awaitingSteps.map((step) => ({
      key: `step-${step.id}`, projectId: step.project.id, title: step.nom || 'Étape à valider',
      detail: `${step.project.nom} · validation attendue`, tone: 'amber',
    })),
    ...soonTasks.map((task) => ({
      key: `due-${task.id}`, projectId: task.project.id, title: task.titre || 'Tâche à échéance',
      detail: `${task.project.nom} · échéance ${new Date(`${String(task.dateEcheance).slice(0, 10)}T00:00:00`).toLocaleDateString('fr-FR')}`,
      tone: 'amber',
    })),
  ].slice(0, 6);

  return {
    projects: scopedProjects, volets, steps, voletTasks, tasks, completedTasks, openTasks, overdueTasks, upcomingTasks, soonTasks,
    approvedSteps, responsibleSteps, approvedResponsibleSteps, decidedSteps, revisionSteps, awaitingSteps, taskStatusCounts,
    projectStatusCounts, deadlineBuckets, progress, responsibilityProgress, taskCompletionRate, acceptanceRate, overdueRate,
    monthlyApprovals, approvalChange, currentMonthApprovals, previousMonthApprovals, priorityItems,
  };
}

export function getClientDemandAnalytics(demandes = [], clientId) {
  const ownDemandes = clientId === null || clientId === undefined
    ? []
    : demandes.filter((demand) => String(demand.clientId) === String(clientId));
  const acceptedOrConverted = ownDemandes.filter((demand) => ['ACCEPTEE', 'CONVERTIE_EN_PROJET'].includes(statusOf(demand.statut)));
  const converted = ownDemandes.filter((demand) => statusOf(demand.statut) === 'CONVERTIE_EN_PROJET' || demand.projetCreeId);
  const statusMap = new Map();
  ownDemandes.forEach((demand) => {
    const status = statusOf(demand.statut) || 'SANS STATUT';
    statusMap.set(status, (statusMap.get(status) || 0) + 1);
  });
  const labels = { EN_ATTENTE: 'En attente', ACCEPTEE: 'Acceptées', REFUSEE: 'Refusées', REUNION_PLANIFIEE: 'Réunion planifiée', CONVERTIE_EN_PROJET: 'Converties en projet' };
  return {
    convertedCount: converted.length,
    acceptedOrConvertedCount: acceptedOrConverted.length,
    totalCount: ownDemandes.length,
    conversionRate: acceptedOrConverted.length ? Math.round((converted.length / acceptedOrConverted.length) * 100) : null,
    statusCounts: [...statusMap.entries()].map(([status, count]) => ({ label: labels[status] || status, count, tone: status === 'REFUSEE' ? 'red' : status === 'CONVERTIE_EN_PROJET' ? 'green' : 'blue' })),
  };
}
