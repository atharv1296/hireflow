const Candidate = require('../models/Candidate');
const EmailLog = require('../models/EmailLog');
const Job = require('../models/Job');
const Offer = require('../models/Offer');
const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');
const { escapeRegex, parsePagination } = require('../utils/helpers');
const { createCandidateRecord } = require('../utils/candidateHelper');
const { parseResumeFile } = require('../utils/resumeParser');
const { generateSecureToken, hashToken, tokensMatch } = require('../utils/tokenHelper');
const { getEmailConfigSummary } = require('../services/emailService');
const {
  triggerCandidateVerifiedToTeam,
  triggerVerificationResendEmail,
} = require('../utils/emailTriggers');
const logActivity = require('../utils/logActivity');
const { recordAuditLog } = require('../utils/auditLog');
const { notifyRoles, notifyUsers } = require('../utils/notify');

const PUBLIC_JOB_SELECT =
  'title department location type description skills experienceMin experienceMax salaryMin salaryMax openings filled status createdAt';

// GET /api/public/jobs
exports.getPublicJobs = asyncHandler(async (req, res) => {
  const { department, type, location, q } = req.query;
  const { page, limit, skip } = parsePagination(req.query, 12, 50);

  const filter = { status: 'open' };
  if (department) filter.department = new RegExp(`^${escapeRegex(department)}$`, 'i');
  if (location) filter.location = new RegExp(escapeRegex(location), 'i');
  if (type) filter.type = type;

  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ title: rx }, { department: rx }, { location: rx }, { description: rx }, { skills: rx }];
  }

  const [jobs, total, departments] = await Promise.all([
    Job.find(filter).select(PUBLIC_JOB_SELECT).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Job.countDocuments(filter),
    Job.distinct('department', { status: 'open' }),
  ]);

  res.json({
    success: true,
    total,
    page,
    pages: Math.ceil(total / limit) || 1,
    departments: departments.sort(),
    jobs,
  });
});

// GET /api/public/jobs/:id
exports.getPublicJob = asyncHandler(async (req, res) => {
  const job = await Job.findOne({ _id: req.params.id, status: 'open' }).select(PUBLIC_JOB_SELECT);
  if (!job) throw new ApiError(404, 'Open job posting not found');
  res.json({ success: true, job });
});

// POST /api/public/parse-resume
exports.parsePublicResume = asyncHandler(async (req, res) => {
  const result = await parseResumeFile(req.file);
  res.json({ success: true, ...result });
});

// POST /api/public/apply
exports.applyToJob = asyncHandler(async (req, res) => {
  const candidate = await createCandidateRecord({
    body: { ...req.body, job: req.body.job || req.body.jobId },
    file: req.file,
    user: null,
    isPublic: true,
  });

  res.status(201).json({
    success: true,
    message: 'Application submitted successfully. Please check your email to verify your email address.',
    application: {
      id: candidate._id,
      name: candidate.name,
      email: candidate.email,
      job: candidate.job,
      stage: candidate.stage,
      source: candidate.source,
      isEmailVerified: candidate.isEmailVerified,
      createdAt: candidate.createdAt,
    },
  });
});

// POST /api/public/verify-email  &  GET /api/public/verify-email?token=...
exports.verifyCandidateEmail = asyncHandler(async (req, res) => {
  const rawToken = String(req.body?.token || req.query?.token || '').trim();
  if (!rawToken || rawToken.length < 32) {
    throw new ApiError(400, 'A valid email verification token is required');
  }

  const tokenHash = hashToken(rawToken);
  const candidate = await Candidate.findOne({ emailVerificationTokenHash: tokenHash })
    .select('+emailVerificationTokenHash +emailVerificationExpiresAt')
    .populate('job', 'title department createdBy');

  if (!candidate) {
    throw new ApiError(400, 'Invalid or already used verification token');
  }

  if (candidate.isEmailVerified) {
    return res.json({
      success: true,
      alreadyVerified: true,
      message: 'Your email address has already been verified.',
      candidate: {
        id: candidate._id,
        name: candidate.name,
        email: candidate.email,
        isEmailVerified: true,
        emailVerifiedAt: candidate.emailVerifiedAt,
      },
    });
  }

  if (candidate.emailVerificationExpiresAt && candidate.emailVerificationExpiresAt < new Date()) {
    throw new ApiError(400, 'Verification link has expired. Please request a new verification email.');
  }

  candidate.isEmailVerified = true;
  candidate.emailVerifiedAt = new Date();
  candidate.emailVerificationTokenHash = '';
  candidate.emailVerificationExpiresAt = null;
  await candidate.save();

  await logActivity({
    candidate: candidate._id,
    user: null,
    action: 'email_verified',
    description: `${candidate.name} verified their email address (${candidate.email})`,
  });

  await recordAuditLog({
    actor: null,
    actorName: candidate.name,
    actorEmail: candidate.email,
    actorRole: 'public',
    action: 'CANDIDATE_EMAIL_VERIFIED',
    entityType: 'Candidate',
    entityId: candidate._id,
    description: `Candidate ${candidate.name} verified their email for ${candidate.job?.title || 'application'}`,
    updatedValues: { isEmailVerified: true, emailVerifiedAt: candidate.emailVerifiedAt },
  });

  await notifyRoles({
    roles: ['admin', 'hr'],
    message: `${candidate.name} verified their email address for ${candidate.job?.title || 'an application'}`,
    type: 'candidate_verified',
    relatedEntity: 'Candidate',
    relatedEntityId: candidate._id,
  });

  if (candidate.job?.createdBy) {
    await notifyUsers({
      userIds: [candidate.job.createdBy],
      message: `${candidate.name} verified their email address for ${candidate.job.title}`,
      type: 'candidate_verified',
      relatedEntity: 'Candidate',
      relatedEntityId: candidate._id,
    });
  }

  await triggerCandidateVerifiedToTeam({ candidate, job: candidate.job });

  res.json({
    success: true,
    message: 'Email address verified successfully.',
    candidate: {
      id: candidate._id,
      name: candidate.name,
      email: candidate.email,
      jobTitle: candidate.job?.title || '',
      isEmailVerified: candidate.isEmailVerified,
      emailVerifiedAt: candidate.emailVerifiedAt,
    },
  });
});

// POST /api/public/resend-verification
exports.resendVerificationEmail = asyncHandler(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const applicationId = req.body.applicationId;
  const jobId = req.body.jobId || req.body.job;

  const filter = { email };
  if (applicationId) filter._id = applicationId;
  if (jobId) filter.job = jobId;

  const candidate = await Candidate.findOne(filter)
    .sort({ createdAt: -1 })
    .select('+emailVerificationTokenHash +emailVerificationExpiresAt')
    .populate('job', 'title department');

  if (!candidate) {
    throw new ApiError(404, 'No matching job application found for this email address');
  }

  if (candidate.isEmailVerified) {
    throw new ApiError(400, 'This email address has already been verified');
  }

  const config = getEmailConfigSummary();
  const cooldownMs = config.verificationCooldownSeconds * 1000;
  if (candidate.emailVerificationSentAt && Date.now() - candidate.emailVerificationSentAt.getTime() < cooldownMs) {
    const remainingSec = Math.ceil(
      (cooldownMs - (Date.now() - candidate.emailVerificationSentAt.getTime())) / 1000
    );
    throw new ApiError(
      429,
      `Please wait ${remainingSec} second(s) before requesting another verification email`
    );
  }

  const tok = generateSecureToken(config.verificationTtlMinutes);
  candidate.emailVerificationTokenHash = tok.tokenHash;
  candidate.emailVerificationExpiresAt = tok.expiresAt;
  candidate.emailVerificationSentAt = new Date();
  await candidate.save();

  const result = await triggerVerificationResendEmail({
    candidate,
    job: candidate.job,
    rawVerificationToken: tok.rawToken,
  });

  if (!result?.sent) {
    return res.status(502).json({
      success: false,
      message: result?.error
        ? `Unable to send verification email: ${result.error}`
        : 'Verification email could not be delivered by the email provider.',
    });
  }

  res.json({
    success: true,
    message: 'A new verification link has been sent to your email address.',
  });
});

// GET /api/public/offers/:id?token=...
exports.getPublicOfferDocument = asyncHandler(async (req, res) => {
  const rawToken = String(req.query.token || '').trim();
  if (!rawToken || rawToken.length < 32) {
    throw new ApiError(400, 'A valid offer access token is required');
  }

  const offer = await Offer.findById(req.params.id)
    .select('+accessTokenHash +accessTokenExpiresAt')
    .populate('candidate', 'name email isEmailVerified')
    .populate('job', 'title department location type');

  if (!offer || !offer.accessTokenHash) {
    throw new ApiError(404, 'Offer document not found');
  }

  const incomingHash = hashToken(rawToken);
  if (!tokensMatch(incomingHash, offer.accessTokenHash)) {
    throw new ApiError(403, 'Unauthorized or invalid offer document link');
  }

  if (offer.accessTokenExpiresAt && offer.accessTokenExpiresAt < new Date()) {
    throw new ApiError(400, 'This offer document link has expired');
  }

  res.json({
    success: true,
    offer: {
      id: offer._id,
      candidateName: offer.candidate?.name,
      candidateEmail: offer.candidate?.email,
      jobTitle: offer.job?.title,
      department: offer.job?.department,
      location: offer.job?.location,
      employmentType: offer.job?.type,
      salary: offer.salary,
      joiningDate: offer.joiningDate,
      expiryDate: offer.expiryDate,
      status: offer.status,
      notes: offer.notes,
      createdAt: offer.createdAt,
    },
  });
});

// POST /api/public/email-webhook
exports.handleEmailWebhook = asyncHandler(async (req, res) => {
  const expectedSecret = process.env.EMAIL_WEBHOOK_SECRET;
  const providedSecret = req.headers['x-webhook-secret'];
  if (!expectedSecret || !providedSecret || providedSecret !== expectedSecret) {
    throw new ApiError(401, 'Unauthorized email webhook request');
  }

  const messageId = req.body?.data?.email_id || req.body?.providerMessageId;
  const event = String(req.body?.type || req.body?.event || '').toLowerCase();
  if (!messageId) {
    return res.json({ success: true, ignored: true });
  }

  const log = await EmailLog.findOne({ providerMessageId: messageId });
  if (!log) {
    return res.json({ success: true, ignored: true });
  }

  if (event.includes('delivered')) {
    log.status = 'delivered';
    log.deliveredAt = new Date();
    log.providerResponse = `Webhook confirmed ${event}`;
    await log.save();
  } else if (event.includes('bounced') || event.includes('failed') || event.includes('complained')) {
    log.status = 'failed';
    log.errorMessage = `Provider webhook reported ${event}`;
    log.providerResponse = `Webhook reported ${event}`;
    await log.save();
  }

  res.json({ success: true });
});
