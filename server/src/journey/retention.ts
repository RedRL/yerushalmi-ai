/**
 * Configurable retention for abandoned drafts and completed projects.
 * Automatic deletion stays off until the owner explicitly approves a policy.
 */
export const retentionPolicy = {
  enabled: process.env.JOURNEY_RETENTION === 'approved',
  abandonedDraftDays: Number(process.env.JOURNEY_RETENTION_DRAFT_DAYS || 90),
  completedProjectDays: Number(process.env.JOURNEY_RETENTION_READY_DAYS || 365),
  notifyDaysBefore: Number(process.env.JOURNEY_RETENTION_NOTICE_DAYS || 14),
};

export function retentionPlan() {
  return {
    ...retentionPolicy,
    action: retentionPolicy.enabled ? 'eligible-after-review' : 'disabled',
    notifyBeforeDeletion: true,
    deletesExistingProjects: false,
    deletesCompletedMaterials: false,
  };
}

/** Advance notice window. No customer mail is sent while retention stays disabled. */
export function retentionNoticeAt(anchor: Date, days: number) {
  return new Date(anchor.getTime() + Math.max(0, days - retentionPolicy.notifyDaysBefore) * 86400000);
}
