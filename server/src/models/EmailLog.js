const mongoose = require('mongoose');

const EMAIL_EVENT_TYPES = [
  'email_verification',
  'application_received',
  'application_status_changed',
  'interview_scheduled',
  'interview_rescheduled',
  'interview_cancelled',
  'offer_released',
  'offer_accepted',
  'application_rejected',
  'hr_application_received',
  'hr_candidate_verified',
  'hr_interview_updated',
  'hr_feedback_submitted',
  'hr_offer_response',
  'employee_invitation',
  'password_reset',
  'account_status_changed',
  'security_password_changed',
];

const EMAIL_STATUSES = ['pending', 'sent', 'delivered', 'failed'];
const EMAIL_PROVIDERS = ['smtp', 'resend', 'unconfigured'];

const emailLogSchema = new mongoose.Schema(
  {
    idempotencyKey: { type: String, trim: true, default: null },
    recipientEmail: { type: String, required: true, lowercase: true, trim: true },
    recipientName: { type: String, trim: true, default: '' },
    eventType: { type: String, enum: EMAIL_EVENT_TYPES, required: true },
    subject: { type: String, required: true, trim: true, maxlength: 250 },
    provider: { type: String, enum: EMAIL_PROVIDERS, default: 'unconfigured' },
    status: { type: String, enum: EMAIL_STATUSES, default: 'pending' },
    attempts: { type: Number, default: 0, min: 0 },
    maxAttempts: { type: Number, default: 3, min: 1 },
    nextRetryAt: { type: Date, default: null },
    lastAttemptAt: { type: Date, default: null },
    sentAt: { type: Date, default: null },
    deliveredAt: { type: Date, default: null },
    providerMessageId: { type: String, trim: true, default: '' },
    providerResponse: { type: String, trim: true, maxlength: 500, default: '' },
    errorMessage: { type: String, trim: true, maxlength: 500, default: '' },
    relatedEntity: {
      type: String,
      enum: ['Candidate', 'Job', 'Interview', 'Feedback', 'Offer', 'User', 'Auth'],
      default: null,
    },
    relatedEntityId: { type: mongoose.Schema.Types.ObjectId, default: null },
    candidate: { type: mongoose.Schema.Types.ObjectId, ref: 'Candidate', default: null },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    // Stores non-sensitive template context metadata to support safe retries without leaking secrets or salary figures.
    retryContext: { type: mongoose.Schema.Types.Mixed, default: null, select: false },
    canRetry: { type: Boolean, default: true },
  },
  { timestamps: true }
);

emailLogSchema.index({ idempotencyKey: 1 }, { unique: true, sparse: true });
emailLogSchema.index({ status: 1, nextRetryAt: 1 });
emailLogSchema.index({ eventType: 1, createdAt: -1 });
emailLogSchema.index({ recipientEmail: 1, createdAt: -1 });
emailLogSchema.index({ candidate: 1, createdAt: -1 });
emailLogSchema.index({ createdAt: -1 });

module.exports = mongoose.model('EmailLog', emailLogSchema);
module.exports.EMAIL_EVENT_TYPES = EMAIL_EVENT_TYPES;
module.exports.EMAIL_STATUSES = EMAIL_STATUSES;
module.exports.EMAIL_PROVIDERS = EMAIL_PROVIDERS;
