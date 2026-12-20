const AuditLog = require('../models/AuditLog');

/**
 * Persists an immutable system audit log entry with optional before/after diffs.
 */
const recordAuditLog = async ({
  actor = null,
  action,
  entityType,
  entityId = null,
  description,
  previousValues = null,
  updatedValues = null,
  metadata = {},
}) => {
  if (!action || !entityType || !description) return null;

  return AuditLog.create({
    actor: actor?._id || null,
    actorName: actor?.name || 'Public Applicant',
    actorEmail: actor?.email || '',
    actorRole: actor?.role || 'public',
    action,
    entityType,
    entityId,
    description,
    previousValues,
    updatedValues,
    metadata,
  });
};

module.exports = { recordAuditLog };
