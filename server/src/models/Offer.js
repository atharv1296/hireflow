const mongoose = require('mongoose');

const OFFER_STATUSES = ['Pending', 'Accepted', 'Declined', 'Withdrawn'];

const offerSchema = new mongoose.Schema(
  {
    candidate: { type: mongoose.Schema.Types.ObjectId, ref: 'Candidate', required: [true, 'Candidate is required'] },
    job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', required: [true, 'Job is required'] },
    salary: { type: Number, required: [true, 'Offered salary is required'], min: [0, 'Salary cannot be negative'] },
    joiningDate: { type: Date, required: [true, 'Joining date is required'] },
    expiryDate: { type: Date, required: [true, 'Offer expiry date is required'] },
    status: { type: String, enum: OFFER_STATUSES, default: 'Pending' },
    notes: { type: String, trim: true, default: '' },
    accessTokenHash: { type: String, default: '', select: false },
    accessTokenExpiresAt: { type: Date, default: null, select: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

offerSchema.pre('validate', function (next) {
  if (this.joiningDate && this.expiryDate && this.expiryDate > this.joiningDate) {
    this.invalidate('expiryDate', 'Offer expiry date cannot be after joining date');
  }
  next();
});

offerSchema.set('toJSON', {
  transform: (doc, ret) => {
    delete ret.accessTokenHash;
    delete ret.accessTokenExpiresAt;
    delete ret.__v;
    return ret;
  },
});

offerSchema.index({ candidate: 1, status: 1 });
offerSchema.index({ accessTokenHash: 1 }, { sparse: true });
offerSchema.index({ job: 1, status: 1 });
offerSchema.index(
  { candidate: 1, job: 1 },
  { unique: true, partialFilterExpression: { status: 'Accepted' } }
);

module.exports = mongoose.model('Offer', offerSchema);
module.exports.OFFER_STATUSES = OFFER_STATUSES;
