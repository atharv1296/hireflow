const mongoose = require('mongoose');
const { validateEmailValue, validateIndianPhone, normalizeIndianPhone } = require('../utils/validators');

const CANDIDATE_STAGES = ['Applied', 'Screening', 'Interview', 'Offer', 'Hired', 'Rejected'];
const APPLICATION_SOURCES = [
  'LinkedIn',
  'Referral',
  'Careers Page',
  'Company Website',
  'Job Portal',
  'Other',
];

const normalizePhone = (phone = '') => normalizeIndianPhone(phone);

const noteSchema = new mongoose.Schema(
  {
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    content: { type: String, required: [true, 'Note content is required'], trim: true, maxlength: 2000 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

const candidateSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Candidate name is required'],
      trim: true,
      minlength: [2, 'Candidate name must be at least 2 characters'],
      maxlength: [100, 'Candidate name cannot exceed 100 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      lowercase: true,
      trim: true,
      validate: {
        validator: (v) => validateEmailValue(v).valid,
        message: 'Please provide a valid email',
      },
    },
    phone: {
      type: String,
      required: [true, 'Phone number is required'],
      trim: true,
      maxlength: 30,
      validate: {
        validator: (v) => validateIndianPhone(v, { required: true }).valid,
        message: 'Enter a valid 10-digit Indian mobile number',
      },
    },
    phoneNormalized: { type: String, required: true, trim: true, select: false },
    job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', required: [true, 'Job is required'] },
    resumeUrl: { type: String, trim: true, default: '' },
    resumeFile: {
      gridFsId: { type: mongoose.Schema.Types.ObjectId, default: null, select: false },
      filename: { type: String, default: '', select: false },
      originalName: { type: String, default: '' },
      mimeType: { type: String, default: 'application/pdf' },
      size: { type: Number, default: 0 },
    },
    skills: { type: [String], default: [] },
    education: { type: String, trim: true, default: '', maxlength: 500 },
    experience: { type: Number, min: 0, default: 0 },
    currentCompany: { type: String, trim: true, default: '' },
    currentSalary: { type: Number, min: 0 },
    expectedSalary: { type: Number, min: 0 },
    noticePeriod: { type: String, trim: true, default: '' },
    coverNote: { type: String, trim: true, default: '', maxlength: 2000 },
    source: { type: String, enum: APPLICATION_SOURCES, default: 'Other' },
    stage: { type: String, enum: CANDIDATE_STAGES, default: 'Applied' },
    rejectionReason: { type: String, trim: true, default: '' },
    tags: { type: [String], default: [] },
    inTalentPool: { type: Boolean, default: false },
    avgScore: { type: Number, default: null },
    notes: { type: [noteSchema], default: [] },
    isEmailVerified: { type: Boolean, default: false },
    emailVerifiedAt: { type: Date, default: null },
    emailVerificationTokenHash: { type: String, default: '', select: false },
    emailVerificationExpiresAt: { type: Date, default: null, select: false },
    emailVerificationSentAt: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

candidateSchema.pre('validate', function (next) {
  if (this.phone) {
    const check = validateIndianPhone(this.phone, { required: true });
    if (check.valid) {
      this.phone = check.value;
      this.phoneNormalized = check.value;
    } else {
      this.phoneNormalized = normalizePhone(this.phone);
    }
  }
  next();
});

candidateSchema.set('toJSON', {
  transform: (doc, ret) => {
    delete ret.__v;
    delete ret.phoneNormalized;
    delete ret.emailVerificationTokenHash;
    delete ret.emailVerificationExpiresAt;
    if (ret.resumeFile) {
      delete ret.resumeFile.gridFsId;
      delete ret.resumeFile.filename;
    }
    return ret;
  },
});

candidateSchema.index({ job: 1, email: 1 }, { unique: true });
candidateSchema.index({ job: 1, phoneNormalized: 1 }, { unique: true });
candidateSchema.index({ job: 1, stage: 1 });
candidateSchema.index({ stage: 1, createdAt: -1 });
candidateSchema.index({ source: 1 });
candidateSchema.index({ skills: 1 });
candidateSchema.index({ inTalentPool: 1 });
candidateSchema.index({ emailVerificationTokenHash: 1 }, { sparse: true });

module.exports = mongoose.model('Candidate', candidateSchema);
module.exports.CANDIDATE_STAGES = CANDIDATE_STAGES;
module.exports.APPLICATION_SOURCES = APPLICATION_SOURCES;
module.exports.normalizePhone = normalizePhone;
