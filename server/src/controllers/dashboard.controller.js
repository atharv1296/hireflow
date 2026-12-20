const Job = require('../models/Job');
const Candidate = require('../models/Candidate');
const { CANDIDATE_STAGES, APPLICATION_SOURCES } = require('../models/Candidate');
const Interview = require('../models/Interview');
const { INTERVIEW_STATUSES, INTERVIEW_ROUNDS } = require('../models/Interview');
const Feedback = require('../models/Feedback');
const Offer = require('../models/Offer');
const Activity = require('../models/Activity');
const asyncHandler = require('../utils/asyncHandler');
const { getManagerJobIds } = require('../utils/candidateHelper');

const getWeekWindow = () => {
  const now = new Date();
  const day = now.getDay(); // 0 = Sun
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const start = new Date(now);
  start.setDate(now.getDate() + diffToMonday);
  start.setHours(0, 0, 0, 0);

  const end = new Date(start);
  end.setDate(start.getDate() + 7);
  end.setMilliseconds(-1);
  return { start, end };
};

// GET /api/dashboard/stats
exports.getStats = asyncHandler(async (req, res) => {
  const now = new Date();
  const { start: weekStart, end: weekEnd } = getWeekWindow();

  if (req.user.role === 'interviewer') {
    const baseFilter = { interviewer: req.user._id };
    const [assignedInterviews, upcomingInterviewsCount, completedInterviews, completedIds, upcomingInterviews] =
      await Promise.all([
        Interview.countDocuments({ ...baseFilter, status: { $ne: 'Cancelled' } }),
        Interview.countDocuments({ ...baseFilter, status: 'Scheduled', startTime: { $gte: now } }),
        Interview.countDocuments({ ...baseFilter, status: 'Completed' }),
        Interview.find({ ...baseFilter, status: 'Completed' }).distinct('_id'),
        Interview.find({ ...baseFilter, status: 'Scheduled', startTime: { $gte: now } })
          .sort({ startTime: 1 })
          .limit(5)
          .populate('candidate', 'name stage')
          .populate('job', 'title department'),
      ]);

    const submittedCount = completedIds.length
      ? await Feedback.countDocuments({ interview: { $in: completedIds }, interviewer: req.user._id })
      : 0;

    return res.json({
      success: true,
      role: req.user.role,
      stats: {
        assignedInterviews,
        upcomingInterviewsCount,
        completedInterviews,
        pendingFeedbackCount: Math.max(completedIds.length - submittedCount, 0),
      },
      upcomingInterviews,
    });
  }

  let candidateFilter = {};
  let jobFilter = {};
  let interviewFilter = {};
  let offerFilter = {};

  if (req.user.role === 'manager') {
    const managerJobIds = await getManagerJobIds(req.user);
    candidateFilter = { job: { $in: managerJobIds } };
    jobFilter = { _id: { $in: managerJobIds } };
    interviewFilter = { job: { $in: managerJobIds } };
    offerFilter = { job: { $in: managerJobIds } };
  }

  const [
    totalCandidates,
    openJobs,
    interviewsThisWeek,
    pendingOffers,
    hiredCandidates,
    rejectedCandidates,
    hiredDocs,
    upcomingInterviews,
    candidateIdsForScope,
  ] = await Promise.all([
    Candidate.countDocuments(candidateFilter),
    Job.countDocuments({ ...jobFilter, status: 'open' }),
    Interview.countDocuments({
      ...interviewFilter,
      status: { $ne: 'Cancelled' },
      startTime: { $gte: weekStart, $lte: weekEnd },
    }),
    req.user.role === 'manager'
      ? Candidate.countDocuments({ ...candidateFilter, stage: 'Offer' })
      : Offer.countDocuments({ ...offerFilter, status: 'Pending' }),
    Candidate.countDocuments({ ...candidateFilter, stage: 'Hired' }),
    Candidate.countDocuments({ ...candidateFilter, stage: 'Rejected' }),
    Candidate.find({ ...candidateFilter, stage: 'Hired' }).select('createdAt updatedAt').lean(),
    Interview.find({ ...interviewFilter, status: 'Scheduled', startTime: { $gte: now } })
      .sort({ startTime: 1 })
      .limit(5)
      .populate('candidate', 'name stage')
      .populate('job', 'title department')
      .populate('interviewer', 'name'),
    req.user.role === 'manager' ? Candidate.find(candidateFilter).distinct('_id') : null,
  ]);

  const averageTimeToHireDays = hiredDocs.length
    ? Number(
        (
          hiredDocs.reduce((sum, doc) => {
            const diffDays = Math.max((new Date(doc.updatedAt) - new Date(doc.createdAt)) / (1000 * 60 * 60 * 24), 0);
            return sum + diffDays;
          }, 0) / hiredDocs.length
        ).toFixed(1)
      )
    : 0;

  const conversionRate = totalCandidates
    ? Number(((hiredCandidates / totalCandidates) * 100).toFixed(1))
    : 0;

  const activityFilter =
    req.user.role === 'manager' ? { candidate: { $in: candidateIdsForScope || [] } } : {};
  const recentActivities = await Activity.find(activityFilter)
    .sort({ createdAt: -1 })
    .limit(8)
    .populate('candidate', 'name stage')
    .populate('user', 'name role');

  res.json({
    success: true,
    role: req.user.role,
    stats: {
      totalCandidates,
      openJobs,
      interviewsThisWeek,
      pendingOffers,
      hiredCandidates,
      rejectedCandidates,
      averageTimeToHireDays,
      conversionRate,
    },
    upcomingInterviews,
    recentActivities,
  });
});

// GET /api/dashboard/funnel  (admin / hr / manager)
exports.getFunnel = asyncHandler(async (req, res) => {
  const match = {};
  if (req.user.role === 'manager') {
    const managerJobIds = await getManagerJobIds(req.user);
    match.job = { $in: managerJobIds };
  }

  const [stageAgg, perJobAgg] = await Promise.all([
    Candidate.aggregate([
      { $match: match },
      { $group: { _id: '$stage', count: { $sum: 1 } } },
    ]),
    Candidate.aggregate([
      { $match: match },
      { $group: { _id: '$job', applicants: { $sum: 1 }, hired: { $sum: { $cond: [{ $eq: ['$stage', 'Hired'] }, 1, 0] } } } },
      {
        $lookup: {
          from: 'jobs',
          localField: '_id',
          foreignField: '_id',
          as: 'jobInfo',
        },
      },
      { $unwind: '$jobInfo' },
      {
        $project: {
          _id: 0,
          jobId: '$_id',
          title: '$jobInfo.title',
          department: '$jobInfo.department',
          status: '$jobInfo.status',
          openings: '$jobInfo.openings',
          filled: '$jobInfo.filled',
          applicants: 1,
          hired: 1,
        },
      },
      { $sort: { applicants: -1 } },
    ]),
  ]);

  const stageCounts = new Map(stageAgg.map((s) => [s._id, s.count]));
  const funnel = CANDIDATE_STAGES.map((stage) => ({
    stage,
    count: stageCounts.get(stage) || 0,
  }));

  res.json({ success: true, funnel, applicantsPerJob: perJobAgg });
});

// GET /api/dashboard/sources  (admin / hr / manager)
exports.getSources = asyncHandler(async (req, res) => {
  const match = {};
  if (req.user.role === 'manager') {
    const managerJobIds = await getManagerJobIds(req.user);
    match.job = { $in: managerJobIds };
  }

  const agg = await Candidate.aggregate([
    { $match: match },
    { $group: { _id: '$source', count: { $sum: 1 } } },
  ]);

  const countMap = new Map(agg.map((item) => [item._id, item.count]));
  const sources = APPLICATION_SOURCES.map((source) => ({
    source,
    count: countMap.get(source) || 0,
  }));

  res.json({ success: true, sources });
});

// GET /api/dashboard/interviews
exports.getInterviewStats = asyncHandler(async (req, res) => {
  const match = {};
  if (req.user.role === 'interviewer') {
    match.interviewer = req.user._id;
  } else if (req.user.role === 'manager') {
    const managerJobIds = await getManagerJobIds(req.user);
    match.job = { $in: managerJobIds };
  }

  const [statusAgg, roundAgg, workloadAgg] = await Promise.all([
    Interview.aggregate([{ $match: match }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    Interview.aggregate([{ $match: match }, { $group: { _id: '$round', count: { $sum: 1 } } }]),
    Interview.aggregate([
      { $match: { ...match, status: { $ne: 'Cancelled' } } },
      {
        $group: {
          _id: '$interviewer',
          total: { $sum: 1 },
          scheduled: { $sum: { $cond: [{ $eq: ['$status', 'Scheduled'] }, 1, 0] } },
          completed: { $sum: { $cond: [{ $eq: ['$status', 'Completed'] }, 1, 0] } },
        },
      },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'user',
        },
      },
      { $unwind: '$user' },
      {
        $project: {
          _id: 0,
          interviewerId: '$_id',
          name: '$user.name',
          department: '$user.department',
          total: 1,
          scheduled: 1,
          completed: 1,
        },
      },
      { $sort: { total: -1 } },
    ]),
  ]);

  const statusMap = new Map(statusAgg.map((s) => [s._id, s.count]));
  const roundMap = new Map(roundAgg.map((r) => [r._id, r.count]));

  res.json({
    success: true,
    byStatus: INTERVIEW_STATUSES.map((status) => ({ status, count: statusMap.get(status) || 0 })),
    byRound: INTERVIEW_ROUNDS.map((round) => ({ round, count: roundMap.get(round) || 0 })),
    interviewerWorkload: workloadAgg,
  });
});

// GET /api/dashboard/bottlenecks  (admin / hr / manager)
exports.getBottlenecks = asyncHandler(async (req, res) => {
  const now = new Date();
  const STALLED_DAYS = 7;

  let jobScopeFilter = {};
  let candidateScopeFilter = {};
  let interviewScopeFilter = {};
  let offerScopeFilter = {};

  if (req.user.role === 'manager') {
    const managerJobIds = await getManagerJobIds(req.user);
    jobScopeFilter = { _id: { $in: managerJobIds } };
    candidateScopeFilter = { job: { $in: managerJobIds } };
    interviewScopeFilter = { job: { $in: managerJobIds } };
    offerScopeFilter = { job: { $in: managerJobIds } };
  }

  const activeStages = ['Applied', 'Screening', 'Interview', 'Offer'];
  const [activeCandidates, allStageCountsAgg, completedInterviews, pendingOffersList, openJobs] = await Promise.all([
    Candidate.find({ ...candidateScopeFilter, stage: { $in: activeStages } })
      .select('name stage createdAt updatedAt job')
      .lean(),
    Candidate.aggregate([
      { $match: candidateScopeFilter },
      { $group: { _id: '$stage', count: { $sum: 1 } } },
    ]),
    Interview.find({ ...interviewScopeFilter, status: 'Completed' })
      .select('_id candidate interviewer round endTime')
      .populate('candidate', 'name')
      .populate('interviewer', 'name')
      .lean(),
    req.user.role === 'manager'
      ? Promise.resolve([])
      : Offer.find({ ...offerScopeFilter, status: 'Pending' })
          .select('candidate job expiryDate createdAt')
          .populate('candidate', 'name')
          .populate('job', 'title')
          .lean(),
    Job.find({ ...jobScopeFilter, status: 'open' })
      .select('title department openings filled createdAt')
      .lean(),
  ]);

  const activeCandIds = activeCandidates.map((c) => c._id);
  const stageActivities = activeCandIds.length
    ? await Activity.find({
        candidate: { $in: activeCandIds },
        action: { $in: ['stage_changed', 'candidate_created'] },
      })
        .sort({ createdAt: -1 })
        .select('candidate createdAt')
        .lean()
    : [];

  const latestStageChangeMap = new Map();
  for (const act of stageActivities) {
    const key = String(act.candidate);
    if (!latestStageChangeMap.has(key)) {
      latestStageChangeMap.set(key, act.createdAt);
    }
  }

  const stageBuckets = activeStages.reduce((acc, s) => {
    acc[s] = { stage: s, count: 0, totalDays: 0, stalledCount: 0 };
    return acc;
  }, {});

  for (const c of activeCandidates) {
    const bucket = stageBuckets[c.stage];
    if (!bucket) continue;
    const enteredAt = latestStageChangeMap.get(String(c._id)) || c.updatedAt || c.createdAt;
    const ageDays = Math.max((now - new Date(enteredAt)) / (1000 * 60 * 60 * 24), 0);
    bucket.count += 1;
    bucket.totalDays += ageDays;
    if (ageDays >= STALLED_DAYS) bucket.stalledCount += 1;
  }

  const stageBottlenecks = activeStages.map((stage) => {
    const b = stageBuckets[stage];
    return {
      stage,
      activeCount: b.count,
      avgDaysInStage: b.count ? Number((b.totalDays / b.count).toFixed(1)) : 0,
      stalledCount: b.stalledCount,
    };
  });

  // Compute completed interviews missing feedback
  const completedIds = completedInterviews.map((i) => i._id);
  const submittedFbInterviewIds = new Set(
    completedIds.length
      ? (await Feedback.find({ interview: { $in: completedIds } }).distinct('interview')).map(String)
      : []
  );
  const awaitingFeedback = completedInterviews.filter((i) => !submittedFbInterviewIds.has(String(i._id)));

  // Pending offers expiring soon (within 3 days) or expired
  const threeDaysFromNow = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
  const expiringOffers = pendingOffersList.filter((o) => o.expiryDate && new Date(o.expiryDate) <= threeDaysFromNow);

  // Open job age & remaining capacity
  const openJobsAge = openJobs
    .map((j) => ({
      jobId: j._id,
      title: j.title,
      department: j.department,
      openings: j.openings,
      filled: j.filled,
      remaining: Math.max((j.openings || 1) - (j.filled || 0), 0),
      daysOpen: Math.round(Math.max((now - new Date(j.createdAt)) / (1000 * 60 * 60 * 24), 0)),
    }))
    .sort((a, b) => b.daysOpen - a.daysOpen);

  // Stage counts across funnel for conversion bottlenecks
  const countMap = new Map(allStageCountsAgg.map((s) => [s._id, s.count]));
  const totalAppliedOrBeyond = ['Applied', 'Screening', 'Interview', 'Offer', 'Hired', 'Rejected'].reduce(
    (sum, s) => sum + (countMap.get(s) || 0),
    0
  );

  const alerts = [];
  for (const sb of stageBottlenecks) {
    if (sb.stalledCount > 0) {
      alerts.push({
        severity: sb.stalledCount >= 3 ? 'high' : 'medium',
        area: `${sb.stage} Stage`,
        message: `${sb.stalledCount} candidate(s) have remained in ${sb.stage} for ${STALLED_DAYS}+ days (avg ${sb.avgDaysInStage} days).`,
      });
    }
  }
  if (awaitingFeedback.length > 0) {
    alerts.push({
      severity: awaitingFeedback.length >= 3 ? 'high' : 'medium',
      area: 'Interview Feedback',
      message: `${awaitingFeedback.length} completed interview(s) are awaiting interviewer feedback scorecards.`,
    });
  }
  if (expiringOffers.length > 0) {
    alerts.push({
      severity: 'high',
      area: 'Pending Offers',
      message: `${expiringOffers.length} pending offer(s) are expiring within 3 days or past expiry.`,
    });
  }
  const agingJobs = openJobsAge.filter((j) => j.daysOpen >= 14 && j.remaining > 0);
  if (agingJobs.length > 0) {
    alerts.push({
      severity: 'info',
      area: 'Open Requisitions',
      message: `${agingJobs.length} open job(s) have remained open for 14+ days with unfilled positions.`,
    });
  }

  res.json({
    success: true,
    stalledThresholdDays: STALLED_DAYS,
    totalCandidates: totalAppliedOrBeyond,
    stageBottlenecks,
    operationalBottlenecks: {
      awaitingFeedbackCount: awaitingFeedback.length,
      awaitingFeedbackItems: awaitingFeedback.slice(0, 5).map((i) => ({
        interviewId: i._id,
        candidateName: i.candidate?.name || 'Candidate',
        interviewerName: i.interviewer?.name || 'Interviewer',
        round: i.round,
        endTime: i.endTime,
      })),
      pendingOffersCount: pendingOffersList.length,
      expiringOffersCount: expiringOffers.length,
      openJobsAging: openJobsAge.slice(0, 5),
    },
    alerts,
  });
});
