const Feedback = require('../models/Feedback');
const Interview = require('../models/Interview');
const Candidate = require('../models/Candidate');
const Job = require('../models/Job');
const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');
const { assertCandidateAccess, getManagerJobIds } = require('../utils/candidateHelper');
const logActivity = require('../utils/logActivity');
const { recordAuditLog } = require('../utils/auditLog');
const { notifyRoles, notifyUsers } = require('../utils/notify');
const { triggerFeedbackSubmittedEmails } = require('../utils/emailTriggers');

const recalculateCandidateScore = async (candidateId) => {
  const feedbacks = await Feedback.find({ candidate: candidateId }).select('overallScore');
  const avgScore = feedbacks.length
    ? Number((feedbacks.reduce((sum, f) => sum + f.overallScore, 0) / feedbacks.length).toFixed(2))
    : null;
  await Candidate.findByIdAndUpdate(candidateId, { avgScore });
  return avgScore;
};

// POST /api/interviews/:id/feedback
exports.submitFeedback = asyncHandler(async (req, res) => {
  const interview = await Interview.findById(req.params.id).populate('job', 'title createdBy');
  if (!interview) throw new ApiError(404, 'Interview not found');

  if (String(interview.interviewer) !== String(req.user._id)) {
    throw new ApiError(403, 'Only the assigned interviewer can submit feedback for this interview');
  }
  if (interview.status !== 'Completed') {
    throw new ApiError(400, 'Feedback can only be submitted after the interview is marked Completed');
  }

  const existing = await Feedback.findOne({ interview: interview._id });
  if (existing) {
    throw new ApiError(409, 'Feedback has already been submitted for this interview');
  }

  const { ratings, strengths, weaknesses, comments, recommendation } = req.body;
  const feedback = await Feedback.create({
    interview: interview._id,
    candidate: interview.candidate,
    interviewer: req.user._id,
    ratings,
    strengths: strengths || '',
    weaknesses: weaknesses || '',
    comments: comments || '',
    recommendation,
  });

  const avgScore = await recalculateCandidateScore(interview.candidate);

  await logActivity({
    candidate: interview.candidate,
    user: req.user._id,
    action: 'feedback_submitted',
    description: `${req.user.name} submitted ${interview.round} feedback (${recommendation}, ${feedback.overallScore}/5)`,
    metadata: {
      feedbackId: feedback._id,
      interviewId: interview._id,
      overallScore: feedback.overallScore,
      recommendation,
    },
  });

  const candidate = await Candidate.findById(interview.candidate).select('name');
  await recordAuditLog({
    actor: req.user,
    action: 'FEEDBACK_SUBMITTED',
    entityType: 'Feedback',
    entityId: feedback._id,
    description: `${req.user.name} submitted feedback for ${candidate?.name || 'candidate'} (${recommendation}, ${feedback.overallScore}/5)`,
    updatedValues: {
      recommendation,
      overallScore: feedback.overallScore,
      ratings: feedback.ratings,
    },
  });
  await notifyRoles({
    roles: ['admin', 'hr'],
    excludeUserId: req.user._id,
    message: `${req.user.name} submitted feedback for ${candidate?.name || 'candidate'} (${recommendation})`,
    type: 'feedback_submitted',
    relatedEntity: 'Candidate',
    relatedEntityId: interview.candidate,
  });
  if (interview.job?.createdBy && String(interview.job.createdBy) !== String(req.user._id)) {
    await notifyUsers({
      userIds: [interview.job.createdBy],
      message: `${req.user.name} submitted feedback for ${candidate?.name || 'candidate'} (${recommendation})`,
      type: 'feedback_submitted',
      relatedEntity: 'Candidate',
      relatedEntityId: interview.candidate,
    });
  }

  const populated = await Feedback.findById(feedback._id)
    .populate('interviewer', 'name email role department')
    .populate('interview', 'round mode startTime endTime');

  await triggerFeedbackSubmittedEmails({
    feedback: populated,
    interview,
    candidate: candidate || { _id: interview.candidate, name: 'Candidate' },
    job: interview.job,
    interviewer: req.user,
  });

  res.status(201).json({ success: true, feedback: populated, avgScore });
});

// PUT /api/feedback/:id  (assigned interviewer only)
exports.updateFeedback = asyncHandler(async (req, res) => {
  const feedback = await Feedback.findById(req.params.id);
  if (!feedback) throw new ApiError(404, 'Feedback not found');

  if (String(feedback.interviewer) !== String(req.user._id)) {
    throw new ApiError(403, 'Only the submitting interviewer can edit this feedback');
  }

  const previousValues = {
    ratings: feedback.ratings?.toObject ? feedback.ratings.toObject() : feedback.ratings,
    recommendation: feedback.recommendation,
    overallScore: feedback.overallScore,
  };

  if (req.body.ratings) {
    feedback.ratings = {
      ...feedback.ratings.toObject(),
      ...req.body.ratings,
    };
  }
  if (req.body.strengths !== undefined) feedback.strengths = req.body.strengths;
  if (req.body.weaknesses !== undefined) feedback.weaknesses = req.body.weaknesses;
  if (req.body.comments !== undefined) feedback.comments = req.body.comments;
  if (req.body.recommendation !== undefined) feedback.recommendation = req.body.recommendation;

  await feedback.save();
  const avgScore = await recalculateCandidateScore(feedback.candidate);

  await recordAuditLog({
    actor: req.user,
    action: 'FEEDBACK_UPDATED',
    entityType: 'Feedback',
    entityId: feedback._id,
    description: `${req.user.name} updated feedback (${feedback.recommendation}, ${feedback.overallScore}/5)`,
    previousValues,
    updatedValues: {
      ratings: feedback.ratings,
      recommendation: feedback.recommendation,
      overallScore: feedback.overallScore,
    },
  });

  const populated = await Feedback.findById(feedback._id)
    .populate('interviewer', 'name email role department')
    .populate('interview', 'round mode startTime endTime');

  res.json({ success: true, feedback: populated, avgScore });
});

// GET /api/candidates/:id/feedback
exports.getCandidateFeedback = asyncHandler(async (req, res) => {
  const candidate = await Candidate.findById(req.params.id).select('name job avgScore stage');
  if (!candidate) throw new ApiError(404, 'Candidate not found');

  await assertCandidateAccess(candidate, req.user);

  const filter = { candidate: candidate._id };
  if (req.user.role === 'interviewer') {
    filter.interviewer = req.user._id;
  }

  const feedbacks = await Feedback.find(filter)
    .sort({ createdAt: -1 })
    .populate('interviewer', 'name email role department')
    .populate('interview', 'round mode startTime endTime status');

  const count = feedbacks.length;
  const averageRatings = count
    ? {
        technical: Number((feedbacks.reduce((s, f) => s + f.ratings.technical, 0) / count).toFixed(2)),
        communication: Number((feedbacks.reduce((s, f) => s + f.ratings.communication, 0) / count).toFixed(2)),
        problemSolving: Number((feedbacks.reduce((s, f) => s + f.ratings.problemSolving, 0) / count).toFixed(2)),
        cultureFit: Number((feedbacks.reduce((s, f) => s + f.ratings.cultureFit, 0) / count).toFixed(2)),
        overall: Number((feedbacks.reduce((s, f) => s + f.overallScore, 0) / count).toFixed(2)),
      }
    : null;

  res.json({
    success: true,
    avgScore: req.user.role === 'interviewer' ? averageRatings?.overall ?? null : candidate.avgScore,
    averageRatings,
    feedbacks,
  });
});

// GET /api/feedback/compare?job=  (admin / hr / manager)
exports.compareEvaluations = asyncHandler(async (req, res) => {
  const candidateFilter = { avgScore: { $ne: null } };
  if (req.query.job) {
    if (req.user.role === 'manager') {
      const allowedJobIds = (await getManagerJobIds(req.user)).map(String);
      if (!allowedJobIds.includes(String(req.query.job))) {
        throw new ApiError(403, 'You do not have permission to compare candidates for this job');
      }
    }
    candidateFilter.job = req.query.job;
  } else if (req.user.role === 'manager') {
    const allowedJobIds = await getManagerJobIds(req.user);
    candidateFilter.job = { $in: allowedJobIds };
  }

  const candidates = await Candidate.find(candidateFilter)
    .sort({ avgScore: -1 })
    .limit(50)
    .populate('job', 'title department')
    .select('name email job stage experience skills avgScore');

  const candidateIds = candidates.map((c) => c._id);
  const feedbacks = await Feedback.find({ candidate: { $in: candidateIds } }).lean();

  const grouped = new Map();
  for (const fb of feedbacks) {
    const key = String(fb.candidate);
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(fb);
  }

  const comparisons = candidates.map((c) => {
    const list = grouped.get(String(c._id)) || [];
    const n = list.length;
    const recommendations = { Hire: 0, 'No Hire': 0, Hold: 0 };
    for (const item of list) {
      if (recommendations[item.recommendation] !== undefined) {
        recommendations[item.recommendation] += 1;
      }
    }
    return {
      candidate: c,
      feedbackCount: n,
      recommendations,
      averages: n
        ? {
            technical: Number((list.reduce((s, f) => s + f.ratings.technical, 0) / n).toFixed(2)),
            communication: Number((list.reduce((s, f) => s + f.ratings.communication, 0) / n).toFixed(2)),
            problemSolving: Number((list.reduce((s, f) => s + f.ratings.problemSolving, 0) / n).toFixed(2)),
            cultureFit: Number((list.reduce((s, f) => s + f.ratings.cultureFit, 0) / n).toFixed(2)),
            overall: c.avgScore,
          }
        : null,
    };
  });

  res.json({ success: true, comparisons });
});
