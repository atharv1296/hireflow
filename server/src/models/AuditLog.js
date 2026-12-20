const mongoose = require('mongoose');

const AUDIT_ENTITY_TYPES = [
  'Auth',
  'User',
  'Job',
  'Candidate',
  'Interview',
  'Feedback',
  'Offer',
  'ContactInquiry',
  'EmailLog',
];

const auditLogSchema = new mongoose.Schema(
  {
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    actorName: { type: String, trim: true, default: 'System / Public Applicant' },
    actorEmail: { type: String, trim: true, default: '' },
    actorRole: { type: String, trim: true, default: 'public' },
    action: { type: String, required: true, trim: true },
    entityType: { type: String, enum: AUDIT_ENTITY_TYPES, required: true },
    entityId: { type: mongoose.Schema.Types.ObjectId, default: null },
    description: { type: String, required: true, trim: true },
    previousValues: { type: mongoose.Schema.Types.Mixed, default: null },
    updatedValues: { type: mongoose.Schema.Types.Mixed, default: null },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

// Prevent modification or deletion of audit history through Mongoose query/model operations.
const blockAuditMutation = function (next) {
  next(new Error('Audit logs are immutable and cannot be modified or deleted'));
};

auditLogSchema.pre('updateOne', blockAuditMutation);
auditLogSchema.pre('updateMany', blockAuditMutation);
auditLogSchema.pre('findOneAndUpdate', blockAuditMutation);
auditLogSchema.pre('findOneAndDelete', blockAuditMutation);
auditLogSchema.pre('deleteOne', blockAuditMutation);
auditLogSchema.pre('deleteMany', blockAuditMutation);

auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ entityType: 1, entityId: 1, createdAt: -1 });
auditLogSchema.index({ actor: 1, createdAt: -1 });
auditLogSchema.index({ action: 1, createdAt: -1 });

module.exports = mongoose.model('AuditLog', auditLogSchema);
module.exports.AUDIT_ENTITY_TYPES = AUDIT_ENTITY_TYPES;
