const mongoose = require('mongoose');

const JOB_TYPES = ['full-time', 'part-time', 'internship', 'contract'];
const JOB_STATUSES = ['draft', 'open', 'hold', 'closed'];

const jobSchema = new mongoose.Schema(
  {
    title: { type: String, required: [true, 'Job title is required'], trim: true, maxlength: 120 },
    department: { type: String, required: [true, 'Department is required'], trim: true },
    location: { type: String, required: [true, 'Location is required'], trim: true },
    type: { type: String, enum: JOB_TYPES, default: 'full-time' },
    description: { type: String, trim: true, default: '' },
    skills: { type: [String], default: [] },
    experienceMin: { type: Number, min: 0, default: 0 },
    experienceMax: { type: Number, min: 0 },
    salaryMin: { type: Number, min: 0 },
    salaryMax: { type: Number, min: 0 },
    openings: { type: Number, required: true, min: [1, 'At least 1 opening is required'], default: 1 },
    filled: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: JOB_STATUSES, default: 'draft' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

jobSchema.pre('validate', function (next) {
  if (this.salaryMin != null && this.salaryMax != null && this.salaryMax < this.salaryMin) {
    this.invalidate('salaryMax', 'salaryMax must be greater than or equal to salaryMin');
  }
  if (this.experienceMin != null && this.experienceMax != null && this.experienceMax < this.experienceMin) {
    this.invalidate('experienceMax', 'experienceMax must be greater than or equal to experienceMin');
  }
  if (this.openings != null && this.filled != null && this.filled > this.openings) {
    this.invalidate('openings', `Openings cannot be less than already filled positions (${this.filled})`);
  }
  next();
});

jobSchema.index({ status: 1, department: 1 });
jobSchema.index({ title: 'text', description: 'text', skills: 'text' });

module.exports = mongoose.model('Job', jobSchema);
module.exports.JOB_TYPES = JOB_TYPES;
module.exports.JOB_STATUSES = JOB_STATUSES;
