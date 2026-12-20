const Job = require('../models/Job');
const Candidate = require('../models/Candidate');
const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');
const { escapeRegex, pick, parsePagination } = require('../utils/helpers');
const { recordAuditLog } = require('../utils/auditLog');
const { notifyUsers } = require('../utils/notify');
const { calculateCandidateJobMatch } = require('../utils/matchingEngine');
const { getManagerJobIds } = require('../utils/candidateHelper');

const JOB_FIELDS = [
  'title',
  'department',
  'location',
  'type',
  'description',
  'skills',
  'experienceMin',
  'experienceMax',
  'salaryMin',
  'salaryMax',
  'openings',
];

const buildJobVisibilityFilter = (user) => {
  if (user.role === 'admin' || user.role === 'hr') return {};
  if (user.role === 'manager') {
    return { $or: [{ status: { $ne: 'draft' } }, { createdBy: user._id }] };
  }
  return { status: { $ne: 'draft' } };
};

// GET /api/jobs?status=&department=&type=&q=&page=&limit=
exports.getJobs = asyncHandler(async (req, res) => {
  const { status, department, type, location, q } = req.query;
  const { page, limit, skip } = parsePagination(req.query, 10, 100);

  const conditions = [buildJobVisibilityFilter(req.user)];
  const filter = {};
  if (status) filter.status = status;
  if (department) filter.department = new RegExp(`^${escapeRegex(department)}$`, 'i');
  if (location) filter.location = new RegExp(escapeRegex(location), 'i');
  if (type) filter.type = type;
  if (Object.keys(filter).length > 0) conditions.push(filter);

  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    conditions.push({
      $or: [{ title: rx }, { department: rx }, { location: rx }, { description: rx }, { skills: rx }],
    });
  }

  const finalFilter = conditions.length === 1 ? conditions[0] : { $and: conditions };

  const [jobs, total] = await Promise.all([
    Job.find(finalFilter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('createdBy', 'name role')
      .populate('approvedBy', 'name role'),
    Job.countDocuments(finalFilter),
  ]);

  res.json({
    success: true,
    total,
    page,
    pages: Math.ceil(total / limit),
    jobs,
  });
});

// GET /api/jobs/:id
exports.getJob = asyncHandler(async (req, res) => {
  const job = await Job.findById(req.params.id)
    .populate('createdBy', 'name role')
    .populate('approvedBy', 'name role');
  if (!job) throw new ApiError(404, 'Job not found');

  if (
    job.status === 'draft' &&
    req.user.role !== 'admin' &&
    req.user.role !== 'hr' &&
    !(req.user.role === 'manager' && String(job.createdBy?._id || job.createdBy) === String(req.user._id))
  ) {
    throw new ApiError(403, 'You do not have permission to view this draft job.');
  }

  res.json({ success: true, job });
});

// POST /api/jobs  (admin / hr / manager)
// Managers can only request a job (draft); HR/admin create it ready to open.
exports.createJob = asyncHandler(async (req, res) => {
  const data = pick(req.body, JOB_FIELDS);
  data.createdBy = req.user._id;
  data.status = req.user.role === 'manager' ? 'draft' : req.body.status || 'draft';

  if (data.status === 'open') data.approvedBy = req.user._id;

  const job = await Job.create(data);

  await recordAuditLog({
    actor: req.user,
    action: 'JOB_CREATED',
    entityType: 'Job',
    entityId: job._id,
    description: `${req.user.name} created job "${job.title}" (${job.status})`,
    updatedValues: { title: job.title, department: job.department, status: job.status, openings: job.openings },
  });

  res.status(201).json({ success: true, job });
});

// PUT /api/jobs/:id  (admin / hr / manager who created it)
exports.updateJob = asyncHandler(async (req, res) => {
  const job = await Job.findById(req.params.id);
  if (!job) throw new ApiError(404, 'Job not found');

  if (req.user.role === 'manager' && String(job.createdBy) !== String(req.user._id)) {
    throw new ApiError(403, 'Managers can only edit jobs they created');
  }
  if (req.body.openings !== undefined && req.body.openings < job.filled) {
    throw new ApiError(400, `Openings cannot be less than already filled positions (${job.filled})`);
  }

  const updates = pick(req.body, JOB_FIELDS);
  const previousValues = pick(job, Object.keys(updates));
  Object.assign(job, updates);
  await job.save(); // runs validators (e.g. salaryMax >= salaryMin)

  await recordAuditLog({
    actor: req.user,
    action: 'JOB_UPDATED',
    entityType: 'Job',
    entityId: job._id,
    description: `${req.user.name} updated job "${job.title}"`,
    previousValues,
    updatedValues: updates,
  });

  res.json({ success: true, job });
});

// PATCH /api/jobs/:id/status  (admin / hr) - approve, hold, close, reopen
exports.setJobStatus = asyncHandler(async (req, res) => {
  const job = await Job.findById(req.params.id);
  if (!job) throw new ApiError(404, 'Job not found');

  const { status } = req.body;
  if (status === 'open' && job.filled >= job.openings) {
    throw new ApiError(400, 'All openings are filled. Increase openings before reopening.');
  }

  const previousStatus = job.status;
  job.status = status;
  if (status === 'open' && !job.approvedBy) job.approvedBy = req.user._id;
  await job.save();

  if (previousStatus !== status) {
    await recordAuditLog({
      actor: req.user,
      action: 'JOB_STATUS_CHANGED',
      entityType: 'Job',
      entityId: job._id,
      description: `${req.user.name} changed job "${job.title}" status from ${previousStatus} to ${status}`,
      previousValues: { status: previousStatus },
      updatedValues: { status },
    });

    if (job.createdBy && String(job.createdBy) !== String(req.user._id)) {
      await notifyUsers({
        userIds: [job.createdBy],
        message: `Your job request "${job.title}" is now ${status}`,
        type: 'general',
        relatedEntity: 'Job',
        relatedEntityId: job._id,
      });
    }
  }

  res.json({ success: true, job });
});

// DELETE /api/jobs/:id  (admin / hr)
exports.deleteJob = asyncHandler(async (req, res) => {
  const job = await Job.findById(req.params.id);
  if (!job) throw new ApiError(404, 'Job not found');

  const hasCandidates = await Candidate.exists({ job: job._id });
  if (hasCandidates) {
    throw new ApiError(400, 'Cannot delete a job that already has candidates. Close it instead.');
  }

  const snapshot = { title: job.title, department: job.department, status: job.status };
  await job.deleteOne();

  await recordAuditLog({
    actor: req.user,
    action: 'JOB_DELETED',
    entityType: 'Job',
    entityId: job._id,
    description: `${req.user.name} deleted job "${snapshot.title}"`,
    previousValues: snapshot,
  });

  res.json({ success: true, message: 'Job deleted' });
});

// GET /api/jobs/:id/candidates/ranked  (admin / hr / manager)
exports.getRankedCandidates = asyncHandler(async (req, res) => {
  const job = await Job.findById(req.params.id);
  if (!job) throw new ApiError(404, 'Job not found');

  if (req.user.role === 'manager') {
    const allowedIds = (await getManagerJobIds(req.user)).map(String);
    if (!allowedIds.includes(String(job._id))) {
      throw new ApiError(403, 'You do not have permission to view ranked candidates for this job');
    }
  }

  const candidates = await Candidate.find({ job: job._id }).lean();
  const ranked = candidates
    .map((c) => ({
      ...c,
      match: calculateCandidateJobMatch(c, job),
    }))
    .sort((a, b) => {
      if (b.match.matchScore !== a.match.matchScore) return b.match.matchScore - a.match.matchScore;
      const avgDiff = (b.avgScore ?? -1) - (a.avgScore ?? -1);
      if (avgDiff !== 0) return avgDiff;
      return new Date(b.createdAt) - new Date(a.createdAt);
    });

  res.json({ success: true, job, candidates: ranked });
});
