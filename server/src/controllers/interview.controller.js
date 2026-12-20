const Interview = require('../models/Interview');
const Candidate = require('../models/Candidate');
const Job = require('../models/Job');
const User = require('../models/User');
const Feedback = require('../models/Feedback');
const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination } = require('../utils/helpers');
const { getManagerJobIds } = require('../utils/candidateHelper');
const logActivity = require('../utils/logActivity');
const { recordAuditLog } = require('../utils/auditLog');
const { notifyUsers, notifyRoles } = require('../utils/notify');
const { triggerInterviewEmails } = require('../utils/emailTriggers');

const findScheduleConflict = async ({ interviewerId, startTime, endTime, excludeInterviewId = null }) => {
  const query = {
    interviewer: interviewerId,
    status: { $ne: 'Cancelled' },
    startTime: { $lt: endTime },
    endTime: { $gt: startTime },
  };
  if (excludeInterviewId) {
    query._id = { $ne: excludeInterviewId };
  }
  return Interview.findOne(query).populate('candidate', 'name');
};

const assertInterviewAccess = async (interview, user) => {
  if (user.role === 'admin' || user.role === 'hr') return;
  if (user.role === 'manager') {
    const jobIds = await getManagerJobIds(user);
    const jobId = interview.job?._id || interview.job;
    if (jobIds.some((id) => String(id) === String(jobId))) return;
    throw new ApiError(403, 'You do not have permission to access this interview');
  }
  if (user.role === 'interviewer') {
    const interviewerId = interview.interviewer?._id || interview.interviewer;
    if (String(interviewerId) === String(user._id)) return;
  }
  throw new ApiError(403, 'You do not have permission to access this interview');
};

// GET /api/interviews/availability?interviewer=&date=YYYY-MM-DD&duration=60&tzOffsetMinutes=0
exports.getAvailability = asyncHandler(async (req, res) => {
  const { interviewer: interviewerId, date } = req.query;
  const duration = Math.min(Math.max(parseInt(req.query.duration, 10) || 60, 15), 240);
  const tzOffsetMinutes = Number.isFinite(Number(req.query.tzOffsetMinutes))
    ? Math.min(Math.max(parseInt(req.query.tzOffsetMinutes, 10), -840), 840)
    : 0;

  if (!interviewerId || !/^[a-fA-F0-9]{24}$/.test(String(interviewerId))) {
    throw new ApiError(400, 'A valid interviewer ID is required');
  }
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(String(date))) {
    throw new ApiError(400, 'Valid date in YYYY-MM-DD format is required');
  }

  const interviewer = await User.findById(interviewerId).select('name email role department isActive');
  if (!interviewer) throw new ApiError(404, 'Interviewer not found');
  if (!interviewer.isActive) {
    throw new ApiError(400, 'Selected interviewer account is inactive');
  }

  const [year, month, day] = date.split('-').map((n) => parseInt(n, 10));
  const dayStart = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0) + tzOffsetMinutes * 60000);
  const dayEnd = new Date(Date.UTC(year, month - 1, day, 23, 59, 59, 999) + tzOffsetMinutes * 60000);

  const busyInterviews = await Interview.find({
    interviewer: interviewer._id,
    status: { $ne: 'Cancelled' },
    startTime: { $lt: dayEnd },
    endTime: { $gt: dayStart },
  })
    .sort({ startTime: 1 })
    .populate('candidate', 'name')
    .select('round mode startTime endTime status candidate');

  const busySlots = busyInterviews.map((iv) => ({
    interviewId: iv._id,
    round: iv.round,
    candidateName: iv.candidate?.name || 'Candidate',
    startTime: iv.startTime,
    endTime: iv.endTime,
  }));

  const WORK_START_MIN = 9 * 60;
  const WORK_END_MIN = 18 * 60;
  const STEP_MIN = 30;
  const now = new Date();
  const pad2 = (n) => String(n).padStart(2, '0');

  const availableSlots = [];
  for (let startMin = WORK_START_MIN; startMin + duration <= WORK_END_MIN; startMin += STEP_MIN) {
    const endMin = startMin + duration;
    const slotStart = new Date(Date.UTC(year, month - 1, day, 0, startMin, 0, 0) + tzOffsetMinutes * 60000);
    const slotEnd = new Date(Date.UTC(year, month - 1, day, 0, endMin, 0, 0) + tzOffsetMinutes * 60000);

    if (slotStart <= now) continue;

    const overlaps = busyInterviews.some(
      (b) => slotStart < new Date(b.endTime) && slotEnd > new Date(b.startTime)
    );
    if (overlaps) continue;

    const startClock = `${pad2(Math.floor(startMin / 60))}:${pad2(startMin % 60)}`;
    const endClock = `${pad2(Math.floor(endMin / 60))}:${pad2(endMin % 60)}`;

    // Score slots to favor balanced mid-morning / mid-afternoon slots and clean hour boundaries.
    let preferenceScore = 0;
    if (startMin % 60 === 0) preferenceScore += 2;
    if (startMin >= 10 * 60 && startMin <= 16 * 60) preferenceScore += 2;
    const hasAdjacentBuffer = !busyInterviews.some((b) => {
      const gapBefore = Math.abs(slotStart - new Date(b.endTime)) / 60000;
      const gapAfter = Math.abs(new Date(b.startTime) - slotEnd) / 60000;
      return gapBefore < 15 || gapAfter < 15;
    });
    if (hasAdjacentBuffer) preferenceScore += 3;

    availableSlots.push({
      startClock,
      endClock,
      startTime: slotStart.toISOString(),
      endTime: slotEnd.toISOString(),
      preferenceScore,
      reason: hasAdjacentBuffer ? 'Includes buffer between interviews' : 'Open slot',
    });
  }

  const recommendedSlots = [...availableSlots]
    .sort((a, b) => b.preferenceScore - a.preferenceScore || a.startClock.localeCompare(b.startClock))
    .slice(0, 4);

  res.json({
    success: true,
    interviewer,
    date,
    duration,
    workingHours: { start: '09:00', end: '18:00' },
    busySlots,
    availableSlots,
    recommendedSlots,
  });
});

// GET /api/interviews
exports.getInterviews = asyncHandler(async (req, res) => {
  const { interviewer, candidate, job, status, round, mode, date, dateFrom, dateTo, upcoming } = req.query;
  const { page, limit, skip } = parsePagination(req.query, 20, 100);

  const filter = {};
  if (req.user.role === 'interviewer') {
    filter.interviewer = req.user._id;
  } else if (req.user.role === 'manager') {
    const jobIds = await getManagerJobIds(req.user);
    filter.job = { $in: jobIds };
  }

  if (interviewer && req.user.role !== 'interviewer') filter.interviewer = interviewer;
  if (candidate) filter.candidate = candidate;
  if (job && req.user.role !== 'manager') filter.job = job;
  if (job && req.user.role === 'manager') {
    filter.$and = [{ job: { $in: filter.job.$in } }, { job }];
    delete filter.job;
  }
  if (status) filter.status = status;
  if (round) filter.round = round;
  if (mode) filter.mode = mode;

  if (upcoming === 'true') {
    filter.status = 'Scheduled';
    filter.startTime = { $gte: new Date() };
  } else if (date) {
    const dayStart = new Date(`${date}T00:00:00.000Z`);
    const dayEnd = new Date(`${date}T23:59:59.999Z`);
    filter.startTime = { $gte: dayStart, $lte: dayEnd };
  } else if (dateFrom || dateTo) {
    filter.startTime = {};
    if (dateFrom) filter.startTime.$gte = new Date(dateFrom);
    if (dateTo) {
      const end = new Date(dateTo);
      if (String(dateTo).length <= 10) end.setUTCHours(23, 59, 59, 999);
      filter.startTime.$lte = end;
    }
  }

  const [interviews, total] = await Promise.all([
    Interview.find(filter)
      .sort({ startTime: 1 })
      .skip(skip)
      .limit(limit)
      .populate('candidate', 'name email phone stage avgScore')
      .populate('job', 'title department')
      .populate('interviewer', 'name email role department')
      .populate('createdBy', 'name role'),
    Interview.countDocuments(filter),
  ]);

  const interviewIds = interviews.map((i) => i._id);
  const feedbackInterviewIds = new Set(
    (await Feedback.find({ interview: { $in: interviewIds } }).distinct('interview')).map(String)
  );

  const enriched = interviews.map((i) => {
    const obj = i.toObject();
    if (req.user.role === 'interviewer' && obj.candidate) {
      delete obj.candidate.currentSalary;
      delete obj.candidate.expectedSalary;
    }
    obj.feedbackSubmitted = feedbackInterviewIds.has(String(obj._id));
    return obj;
  });

  res.json({
    success: true,
    total,
    page,
    pages: Math.ceil(total / limit) || 1,
    interviews: enriched,
  });
});

// GET /api/interviews/:id
exports.getInterview = asyncHandler(async (req, res) => {
  const interview = await Interview.findById(req.params.id)
    .populate('candidate', 'name email phone stage skills experience avgScore')
    .populate('job', 'title department location')
    .populate('interviewer', 'name email role department')
    .populate('createdBy', 'name role');

  if (!interview) throw new ApiError(404, 'Interview not found');
  await assertInterviewAccess(interview, req.user);

  const feedback = await Feedback.findOne({ interview: interview._id }).populate('interviewer', 'name email role');
  res.json({ success: true, interview, feedback });
});

// POST /api/interviews  (admin / hr)
exports.scheduleInterview = asyncHandler(async (req, res) => {
  const { candidate: candidateId, job: jobId, interviewer: interviewerId, round, mode, meetingLink, location, startTime, endTime, notes } = req.body;

  const newStart = new Date(startTime);
  const newEnd = new Date(endTime);
  if (Number.isNaN(newStart.getTime()) || Number.isNaN(newEnd.getTime())) {
    throw new ApiError(400, 'Invalid interview start or end time');
  }
  if (newStart.getTime() < Date.now() - 60 * 1000) {
    throw new ApiError(400, 'Interview start time cannot be in the past');
  }
  if (newEnd <= newStart) {
    throw new ApiError(400, 'End time must be after start time');
  }

  const candidate = await Candidate.findById(candidateId);
  if (!candidate) throw new ApiError(404, 'Candidate not found');

  const resolvedJobId = jobId || candidate.job;
  const job = await Job.findById(resolvedJobId);
  if (!job) throw new ApiError(404, 'Job not found');
  if (String(candidate.job) !== String(job._id)) {
    throw new ApiError(400, 'Candidate did not apply for the specified job');
  }

  const interviewer = await User.findById(interviewerId);
  if (!interviewer) throw new ApiError(404, 'Interviewer not found');
  if (!interviewer.isActive) {
    throw new ApiError(400, 'Selected interviewer account is inactive');
  }

  const conflict = await findScheduleConflict({
    interviewerId: interviewer._id,
    startTime: newStart,
    endTime: newEnd,
  });
  if (conflict) {
    throw new ApiError(409, `Interviewer has a scheduling conflict with ${conflict.candidate?.name || 'another interview'}`);
  }

  const interview = await Interview.create({
    candidate: candidate._id,
    job: job._id,
    interviewer: interviewer._id,
    round,
    mode,
    meetingLink: meetingLink || '',
    location: location || '',
    startTime: newStart,
    endTime: newEnd,
    notes: notes || '',
    createdBy: req.user._id,
  });

  await logActivity({
    candidate: candidate._id,
    user: req.user._id,
    action: 'interview_scheduled',
    description: `${req.user.name} scheduled ${round} (${mode}) with ${interviewer.name}`,
    metadata: { interviewId: interview._id, round, startTime: newStart, endTime: newEnd },
  });

  await notifyUsers({
    userIds: [interviewer._id],
    message: `You have been assigned a ${round} interview with ${candidate.name} for ${job.title}`,
    type: 'interview_assigned',
    relatedEntity: 'Interview',
    relatedEntityId: interview._id,
  });

  await recordAuditLog({
    actor: req.user,
    action: 'INTERVIEW_SCHEDULED',
    entityType: 'Interview',
    entityId: interview._id,
    description: `${req.user.name} scheduled ${round} for ${candidate.name} with ${interviewer.name}`,
    updatedValues: { round, mode, interviewer: interviewer.name, startTime: newStart, endTime: newEnd },
  });

  const populated = await Interview.findById(interview._id)
    .populate('candidate', 'name email stage')
    .populate('job', 'title department')
    .populate('interviewer', 'name email role department');

  await triggerInterviewEmails({
    action: 'Scheduled',
    interview: populated,
    candidate,
    job,
    interviewer,
    actor: req.user,
  });

  res.status(201).json({ success: true, interview: populated });
});

// PUT /api/interviews/:id  (admin / hr)
exports.rescheduleInterview = asyncHandler(async (req, res) => {
  const interview = await Interview.findById(req.params.id);
  if (!interview) throw new ApiError(404, 'Interview not found');

  if (interview.status !== 'Scheduled') {
    throw new ApiError(400, `Cannot modify an interview with status ${interview.status}`);
  }

  const nextStart = req.body.startTime ? new Date(req.body.startTime) : interview.startTime;
  const nextEnd = req.body.endTime ? new Date(req.body.endTime) : interview.endTime;
  if (Number.isNaN(nextStart.getTime()) || Number.isNaN(nextEnd.getTime())) {
    throw new ApiError(400, 'Invalid interview start or end time');
  }
  if (req.body.startTime && nextStart.getTime() < Date.now() - 60 * 1000) {
    throw new ApiError(400, 'Interview start time cannot be in the past');
  }
  if (nextEnd <= nextStart) {
    throw new ApiError(400, 'End time must be after start time');
  }

  const nextInterviewerId = req.body.interviewer || interview.interviewer;
  const interviewer = await User.findById(nextInterviewerId);
  if (!interviewer) throw new ApiError(404, 'Interviewer not found');
  if (!interviewer.isActive) {
    throw new ApiError(400, 'Selected interviewer account is inactive');
  }

  const conflict = await findScheduleConflict({
    interviewerId: interviewer._id,
    startTime: nextStart,
    endTime: nextEnd,
    excludeInterviewId: interview._id,
  });
  if (conflict) {
    throw new ApiError(409, `Interviewer has a scheduling conflict with ${conflict.candidate?.name || 'another interview'}`);
  }

  const previousValues = {
    interviewer: String(interview.interviewer),
    startTime: interview.startTime,
    endTime: interview.endTime,
    round: interview.round,
    mode: interview.mode,
  };

  const previousInterviewer = String(interview.interviewer);
  interview.interviewer = interviewer._id;
  interview.startTime = nextStart;
  interview.endTime = nextEnd;
  if (req.body.round !== undefined) interview.round = req.body.round;
  if (req.body.mode !== undefined) interview.mode = req.body.mode;
  if (req.body.meetingLink !== undefined) interview.meetingLink = req.body.meetingLink;
  if (req.body.location !== undefined) interview.location = req.body.location;
  if (req.body.notes !== undefined) interview.notes = req.body.notes;

  await interview.save();

  await logActivity({
    candidate: interview.candidate,
    user: req.user._id,
    action: 'interview_rescheduled',
    description: `${req.user.name} rescheduled ${interview.round} with ${interviewer.name}`,
    metadata: { interviewId: interview._id, startTime: nextStart, endTime: nextEnd },
  });

  const candidate = await Candidate.findById(interview.candidate).select('name email');
  const jobDoc = await Job.findById(interview.job).select('title createdBy');
  await recordAuditLog({
    actor: req.user,
    action: 'INTERVIEW_RESCHEDULED',
    entityType: 'Interview',
    entityId: interview._id,
    description: `${req.user.name} rescheduled ${interview.round} for ${candidate?.name || 'candidate'}`,
    previousValues,
    updatedValues: {
      interviewer: interviewer.name,
      startTime: nextStart,
      endTime: nextEnd,
      round: interview.round,
      mode: interview.mode,
    },
  });
  const notifyIds = previousInterviewer !== String(interviewer._id) ? [interviewer._id, previousInterviewer] : [interviewer._id];
  await notifyUsers({
    userIds: notifyIds,
    message: `Interview (${interview.round}) for ${candidate?.name || 'candidate'} was updated/rescheduled`,
    type: 'interview_rescheduled',
    relatedEntity: 'Interview',
    relatedEntityId: interview._id,
  });

  const populated = await Interview.findById(interview._id)
    .populate('candidate', 'name email stage')
    .populate('job', 'title department')
    .populate('interviewer', 'name email role department');

  await triggerInterviewEmails({
    action: 'Rescheduled',
    interview: populated,
    candidate: candidate || populated.candidate,
    job: jobDoc || populated.job,
    interviewer,
    previousInterviewerId: previousInterviewer,
    actor: req.user,
  });

  res.json({ success: true, interview: populated });
});

// PATCH /api/interviews/:id/cancel  (admin / hr)
exports.cancelInterview = asyncHandler(async (req, res) => {
  const interview = await Interview.findById(req.params.id);
  if (!interview) throw new ApiError(404, 'Interview not found');

  if (interview.status !== 'Scheduled') {
    throw new ApiError(400, `Cannot cancel an interview with status ${interview.status}`);
  }

  interview.status = 'Cancelled';
  if (req.body.notes) interview.notes = req.body.notes;
  await interview.save();

  await logActivity({
    candidate: interview.candidate,
    user: req.user._id,
    action: 'interview_cancelled',
    description: `${req.user.name} cancelled ${interview.round}`,
    metadata: { interviewId: interview._id },
  });

  const [candidate, jobDoc, interviewerDoc] = await Promise.all([
    Candidate.findById(interview.candidate).select('name email'),
    Job.findById(interview.job).select('title createdBy'),
    User.findById(interview.interviewer).select('name email role'),
  ]);
  await notifyUsers({
    userIds: [interview.interviewer],
    message: `${interview.round} for ${candidate?.name || 'candidate'} has been cancelled`,
    type: 'interview_cancelled',
    relatedEntity: 'Interview',
    relatedEntityId: interview._id,
  });

  await recordAuditLog({
    actor: req.user,
    action: 'INTERVIEW_CANCELLED',
    entityType: 'Interview',
    entityId: interview._id,
    description: `${req.user.name} cancelled ${interview.round} for ${candidate?.name || 'candidate'}`,
    previousValues: { status: 'Scheduled' },
    updatedValues: { status: 'Cancelled' },
  });

  if (candidate && jobDoc && interviewerDoc) {
    await triggerInterviewEmails({
      action: 'Cancelled',
      interview,
      candidate,
      job: jobDoc,
      interviewer: interviewerDoc,
      actor: req.user,
    });
  }

  res.json({ success: true, interview });
});

// PATCH /api/interviews/:id/complete  (admin / hr / assigned interviewer)
exports.completeInterview = asyncHandler(async (req, res) => {
  const interview = await Interview.findById(req.params.id);
  if (!interview) throw new ApiError(404, 'Interview not found');

  if (req.user.role !== 'admin' && req.user.role !== 'hr' && String(interview.interviewer) !== String(req.user._id)) {
    throw new ApiError(403, 'Only HR, Admin, or the assigned interviewer can complete this interview');
  }

  if (interview.status !== 'Scheduled') {
    throw new ApiError(400, `Cannot mark an interview with status ${interview.status} as completed`);
  }

  interview.status = 'Completed';
  if (req.body.notes) interview.notes = req.body.notes;
  await interview.save();

  await logActivity({
    candidate: interview.candidate,
    user: req.user._id,
    action: 'interview_completed',
    description: `${req.user.name} marked ${interview.round} as Completed`,
    metadata: { interviewId: interview._id },
  });

  const candidate = await Candidate.findById(interview.candidate).select('name');
  await recordAuditLog({
    actor: req.user,
    action: 'INTERVIEW_COMPLETED',
    entityType: 'Interview',
    entityId: interview._id,
    description: `${req.user.name} completed ${interview.round} for ${candidate?.name || 'candidate'}`,
    previousValues: { status: 'Scheduled' },
    updatedValues: { status: 'Completed' },
  });

  if (req.user.role === 'interviewer') {
    await notifyRoles({
      roles: ['admin', 'hr'],
      excludeUserId: req.user._id,
      message: `${req.user.name} marked ${interview.round} for ${candidate?.name || 'candidate'} as Completed`,
      type: 'general',
      relatedEntity: 'Interview',
      relatedEntityId: interview._id,
    });
  }

  res.json({ success: true, interview });
});
