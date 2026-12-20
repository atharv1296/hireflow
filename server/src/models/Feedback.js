const mongoose = require('mongoose');

const RECOMMENDATIONS = ['Hire', 'No Hire', 'Hold'];

const ratingField = {
  type: Number,
  required: true,
  min: [1, 'Rating must be between 1 and 5'],
  max: [5, 'Rating must be between 1 and 5'],
};

const feedbackSchema = new mongoose.Schema(
  {
    interview: { type: mongoose.Schema.Types.ObjectId, ref: 'Interview', required: true, unique: true },
    candidate: { type: mongoose.Schema.Types.ObjectId, ref: 'Candidate', required: true },
    interviewer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    ratings: {
      technical: ratingField,
      communication: ratingField,
      problemSolving: ratingField,
      cultureFit: ratingField,
    },
    overallScore: { type: Number, min: 1, max: 5 },
    strengths: { type: String, trim: true, default: '' },
    weaknesses: { type: String, trim: true, default: '' },
    comments: { type: String, trim: true, default: '' },
    recommendation: { type: String, enum: RECOMMENDATIONS, required: [true, 'Recommendation is required'] },
  },
  { timestamps: true }
);

feedbackSchema.pre('validate', function (next) {
  if (this.ratings) {
    const { technical, communication, problemSolving, cultureFit } = this.ratings;
    const nums = [technical, communication, problemSolving, cultureFit];
    if (nums.every((n) => typeof n === 'number' && !Number.isNaN(n))) {
      this.overallScore = Number(((technical + communication + problemSolving + cultureFit) / 4).toFixed(2));
    }
  }
  next();
});

feedbackSchema.index({ candidate: 1, createdAt: -1 });
feedbackSchema.index({ interviewer: 1 });

module.exports = mongoose.model('Feedback', feedbackSchema);
module.exports.RECOMMENDATIONS = RECOMMENDATIONS;
