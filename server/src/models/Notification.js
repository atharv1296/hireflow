const mongoose = require('mongoose');

const NOTIFICATION_TYPES = [
  'interview_assigned',
  'interview_rescheduled',
  'interview_cancelled',
  'candidate_assigned',
  'candidate_verified',
  'feedback_submitted',
  'offer_created',
  'offer_updated',
  'general',
];

const RELATED_ENTITIES = ['Candidate', 'Interview', 'Offer', 'Job', 'Feedback', 'ContactInquiry', 'EmailLog'];

const notificationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    message: { type: String, required: true, trim: true },
    type: { type: String, enum: NOTIFICATION_TYPES, default: 'general' },
    relatedEntity: { type: String, enum: RELATED_ENTITIES },
    relatedEntityId: { type: mongoose.Schema.Types.ObjectId },
    isRead: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

notificationSchema.index({ user: 1, isRead: 1, createdAt: -1 });

module.exports = mongoose.model('Notification', notificationSchema);
module.exports.NOTIFICATION_TYPES = NOTIFICATION_TYPES;
module.exports.RELATED_ENTITIES = RELATED_ENTITIES;
