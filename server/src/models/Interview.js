const mongoose = require('mongoose');

const INTERVIEW_ROUNDS = ['HR Round', 'Technical Round', 'Managerial Round', 'Final Round'];
const INTERVIEW_MODES = ['Online', 'Offline'];
const INTERVIEW_STATUSES = ['Scheduled', 'Completed', 'Cancelled'];

const interviewSchema = new mongoose.Schema(
  {
    candidate: { type: mongoose.Schema.Types.ObjectId, ref: 'Candidate', required: [true, 'Candidate is required'] },
    job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', required: [true, 'Job is required'] },
    interviewer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: [true, 'Interviewer is required'] },
    round: { type: String, enum: INTERVIEW_ROUNDS, required: [true, 'Interview round is required'] },
    mode: { type: String, enum: INTERVIEW_MODES, required: [true, 'Interview mode is required'] },
    meetingLink: { type: String, trim: true, default: '' },
    location: { type: String, trim: true, default: '' },
    startTime: { type: Date, required: [true, 'Start time is required'] },
    endTime: { type: Date, required: [true, 'End time is required'] },
    status: { type: String, enum: INTERVIEW_STATUSES, default: 'Scheduled' },
    notes: { type: String, trim: true, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

interviewSchema.pre('validate', function (next) {
  if (this.startTime && this.endTime && this.endTime <= this.startTime) {
    this.invalidate('endTime', 'End time must be after start time');
  }
  next();
});

interviewSchema.index({ interviewer: 1, status: 1, startTime: 1, endTime: 1 });
interviewSchema.index({ candidate: 1, startTime: -1 });
interviewSchema.index({ startTime: 1, status: 1 });

module.exports = mongoose.model('Interview', interviewSchema);
module.exports.INTERVIEW_ROUNDS = INTERVIEW_ROUNDS;
module.exports.INTERVIEW_MODES = INTERVIEW_MODES;
module.exports.INTERVIEW_STATUSES = INTERVIEW_STATUSES;
