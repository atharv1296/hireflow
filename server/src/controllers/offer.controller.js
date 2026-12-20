const Offer = require('../models/Offer');
const Candidate = require('../models/Candidate');
const Job = require('../models/Job');
const Feedback = require('../models/Feedback');
const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');
const { escapeRegex, parsePagination } = require('../utils/helpers');
const logActivity = require('../utils/logActivity');
const { recordAuditLog } = require('../utils/auditLog');
const { notifyRoles } = require('../utils/notify');
const { generateSecureToken } = require('../utils/tokenHelper');
const { triggerOfferReleasedEmail, triggerOfferResponseEmails } = require('../utils/emailTriggers');

// GET /api/offers  (admin / hr)
exports.getOffers = asyncHandler(async (req, res) => {
  const { status, job, candidate, q } = req.query;
  const { page, limit, skip } = parsePagination(req.query, 20, 100);

  const filter = {};
  if (status) filter.status = status;
  if (job) filter.job = job;
  if (candidate) filter.candidate = candidate;

  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    const matchingCandidateIds = await Candidate.find({
      $or: [{ name: rx }, { email: rx }],
    }).distinct('_id');
    filter.candidate = { $in: matchingCandidateIds };
  }

  const [offers, total] = await Promise.all([
    Offer.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('candidate', 'name email phone stage avgScore')
      .populate('job', 'title department location openings filled status')
      .populate('createdBy', 'name role'),
    Offer.countDocuments(filter),
  ]);

  res.json({
    success: true,
    total,
    page,
    pages: Math.ceil(total / limit) || 1,
    offers,
  });
});

// GET /api/offers/:id  (admin / hr)
exports.getOffer = asyncHandler(async (req, res) => {
  const offer = await Offer.findById(req.params.id)
    .populate('candidate', 'name email phone stage avgScore skills experience')
    .populate('job', 'title department location openings filled status')
    .populate('createdBy', 'name role');
  if (!offer) throw new ApiError(404, 'Offer not found');
  res.json({ success: true, offer });
});

// POST /api/offers  (admin / hr)
exports.createOffer = asyncHandler(async (req, res) => {
  const { candidate: candidateId, job: jobId, salary, joiningDate, expiryDate, notes } = req.body;

  const candidate = await Candidate.findById(candidateId);
  if (!candidate) throw new ApiError(404, 'Candidate not found');

  if (candidate.stage !== 'Offer') {
    throw new ApiError(400, 'Candidate must reach the Offer stage before an offer can be created');
  }

  const hasFeedback = await Feedback.exists({ candidate: candidate._id });
  if (!hasFeedback) {
    throw new ApiError(400, 'Candidate must have submitted interview feedback before an offer can be created');
  }

  const resolvedJobId = jobId || candidate.job;
  if (String(resolvedJobId) !== String(candidate.job)) {
    throw new ApiError(400, 'Offer job must match the job the candidate applied for');
  }

  const job = await Job.findById(resolvedJobId);
  if (!job) throw new ApiError(404, 'Job not found');
  if (job.status === 'closed' || job.filled >= job.openings) {
    throw new ApiError(400, 'Cannot create an offer for a job with no remaining openings');
  }

  const existingActiveOffer = await Offer.findOne({
    candidate: candidate._id,
    job: job._id,
    status: { $in: ['Pending', 'Accepted'] },
  });
  if (existingActiveOffer) {
    throw new ApiError(409, `Candidate already has a ${existingActiveOffer.status} offer for this job`);
  }

  const accessToken = generateSecureToken(45 * 24 * 60);
  const expiryPlusGrace = new Date(Math.max(new Date(expiryDate).getTime() + 7 * 86400000, Date.now() + 7 * 86400000));

  const offer = await Offer.create({
    candidate: candidate._id,
    job: job._id,
    salary,
    joiningDate,
    expiryDate,
    notes: notes || '',
    accessTokenHash: accessToken.tokenHash,
    accessTokenExpiresAt: expiryPlusGrace,
    createdBy: req.user._id,
  });

  await logActivity({
    candidate: candidate._id,
    user: req.user._id,
    action: 'offer_created',
    description: `${req.user.name} created an offer of ${salary} for ${job.title}`,
    metadata: { offerId: offer._id, salary, joiningDate, expiryDate },
  });

  await notifyRoles({
    roles: ['admin', 'hr'],
    excludeUserId: req.user._id,
    message: `Offer created for ${candidate.name} (${job.title})`,
    type: 'offer_created',
    relatedEntity: 'Offer',
    relatedEntityId: offer._id,
  });

  await recordAuditLog({
    actor: req.user,
    action: 'OFFER_CREATED',
    entityType: 'Offer',
    entityId: offer._id,
    description: `${req.user.name} created offer for ${candidate.name} (${job.title})`,
    updatedValues: { salary, joiningDate, expiryDate, status: offer.status },
  });

  const populated = await Offer.findById(offer._id)
    .populate('candidate', 'name email stage')
    .populate('job', 'title department openings filled status')
    .populate('createdBy', 'name role');

  await triggerOfferReleasedEmail({
    offer: populated,
    candidate,
    job,
    rawAccessToken: accessToken.rawToken,
    authorizeSalary: Boolean(req.body.authorizeSalary),
  });

  res.status(201).json({ success: true, offer: populated });
});

// PUT /api/offers/:id  (admin / hr)
exports.updateOffer = asyncHandler(async (req, res) => {
  const offer = await Offer.findById(req.params.id);
  if (!offer) throw new ApiError(404, 'Offer not found');

  if (offer.status !== 'Pending') {
    throw new ApiError(400, 'Only pending offers can be edited');
  }

  const nextJoining = req.body.joiningDate ? new Date(req.body.joiningDate) : offer.joiningDate;
  const nextExpiry = req.body.expiryDate ? new Date(req.body.expiryDate) : offer.expiryDate;
  if (nextExpiry > nextJoining) {
    throw new ApiError(400, 'Offer expiry date cannot be after joining date');
  }

  const previousValues = {
    salary: offer.salary,
    joiningDate: offer.joiningDate,
    expiryDate: offer.expiryDate,
    notes: offer.notes,
  };

  if (req.body.salary !== undefined) offer.salary = req.body.salary;
  if (req.body.joiningDate !== undefined) offer.joiningDate = req.body.joiningDate;
  if (req.body.expiryDate !== undefined) offer.expiryDate = req.body.expiryDate;
  if (req.body.notes !== undefined) offer.notes = req.body.notes;

  await offer.save();

  await recordAuditLog({
    actor: req.user,
    action: 'OFFER_UPDATED',
    entityType: 'Offer',
    entityId: offer._id,
    description: `${req.user.name} updated pending offer`,
    previousValues,
    updatedValues: {
      salary: offer.salary,
      joiningDate: offer.joiningDate,
      expiryDate: offer.expiryDate,
      notes: offer.notes,
    },
  });

  const populated = await Offer.findById(offer._id)
    .populate('candidate', 'name email stage')
    .populate('job', 'title department openings filled status')
    .populate('createdBy', 'name role');

  if (status === 'Declined' && candidate && jobDoc) {
    await triggerOfferResponseEmails({
      status: 'Declined',
      offer: populated,
      candidate,
      job: jobDoc,
      actor: req.user,
    });
  }

  res.json({ success: true, offer: populated });
});

// PATCH /api/offers/:id/status  (admin / hr)
exports.updateOfferStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;
  const offer = await Offer.findById(req.params.id);
  if (!offer) throw new ApiError(404, 'Offer not found');

  if (offer.status !== 'Pending') {
    throw new ApiError(400, `Offer is already ${offer.status} and cannot be updated`);
  }

  if (status === 'Pending') {
    return res.json({ success: true, offer });
  }

  if (status === 'Accepted') {
    const alreadyAccepted = await Offer.exists({
      candidate: offer.candidate,
      job: offer.job,
      status: 'Accepted',
      _id: { $ne: offer._id },
    });
    if (alreadyAccepted) {
      throw new ApiError(409, 'Candidate already has an accepted offer for this job');
    }

    // Atomically claim the pending offer so concurrent requests cannot double-increment filled.
    const claimedOffer = await Offer.findOneAndUpdate(
      { _id: offer._id, status: 'Pending' },
      { $set: { status: 'Accepted' } },
      { new: true }
    );
    if (!claimedOffer) {
      throw new ApiError(400, 'Offer is no longer pending');
    }

    const updatedJob = await Job.findOneAndUpdate(
      { _id: claimedOffer.job, $expr: { $lt: ['$filled', '$openings'] } },
      { $inc: { filled: 1 } },
      { new: true }
    );

    if (!updatedJob) {
      await Offer.updateOne({ _id: claimedOffer._id }, { $set: { status: 'Pending' } });
      throw new ApiError(400, 'All openings for this job are already filled');
    }

    if (updatedJob.filled >= updatedJob.openings && updatedJob.status !== 'closed') {
      await Job.updateOne(
        { _id: updatedJob._id, $expr: { $gte: ['$filled', '$openings'] } },
        { $set: { status: 'closed' } }
      );
    }

    const candidate = await Candidate.findByIdAndUpdate(
      claimedOffer.candidate,
      { $set: { stage: 'Hired', rejectionReason: '' } },
      { new: true }
    );

    await logActivity({
      candidate: claimedOffer.candidate,
      user: req.user._id,
      action: 'offer_accepted',
      description: `${req.user.name} marked offer as Accepted`,
      metadata: { offerId: claimedOffer._id, jobId: updatedJob._id },
    });

    await logActivity({
      candidate: claimedOffer.candidate,
      user: req.user._id,
      action: 'candidate_hired',
      description: `${candidate?.name || 'Candidate'} moved to Hired for ${updatedJob.title}`,
      metadata: { offerId: claimedOffer._id, jobId: updatedJob._id },
    });

    await notifyRoles({
      roles: ['admin', 'hr'],
      excludeUserId: req.user._id,
      message: `${candidate?.name || 'Candidate'} accepted the offer for ${updatedJob.title}`,
      type: 'offer_updated',
      relatedEntity: 'Offer',
      relatedEntityId: claimedOffer._id,
    });

    await recordAuditLog({
      actor: req.user,
      action: 'OFFER_STATUS_CHANGED',
      entityType: 'Offer',
      entityId: claimedOffer._id,
      description: `${req.user.name} marked offer for ${candidate?.name || 'Candidate'} as Accepted`,
      previousValues: { status: 'Pending' },
      updatedValues: { status: 'Accepted', jobFilled: updatedJob.filled },
    });

    const populated = await Offer.findById(claimedOffer._id)
      .populate('candidate', 'name email stage')
      .populate('job', 'title department openings filled status')
      .populate('createdBy', 'name role');

    await triggerOfferResponseEmails({
      status: 'Accepted',
      offer: populated,
      candidate,
      job: updatedJob,
      actor: req.user,
    });

    return res.json({ success: true, offer: populated });
  }

  // Declined or Withdrawn
  offer.status = status;
  await offer.save();

  const [candidate, jobDoc] = await Promise.all([
    Candidate.findById(offer.candidate).select('name email'),
    Job.findById(offer.job).select('title department createdBy'),
  ]);
  const action = status === 'Declined' ? 'offer_declined' : 'offer_withdrawn';
  await logActivity({
    candidate: offer.candidate,
    user: req.user._id,
    action,
    description: `${req.user.name} marked offer as ${status}`,
    metadata: { offerId: offer._id },
  });

  await notifyRoles({
    roles: ['admin', 'hr'],
    excludeUserId: req.user._id,
    message: `Offer for ${candidate?.name || 'candidate'} was ${status}`,
    type: 'offer_updated',
    relatedEntity: 'Offer',
    relatedEntityId: offer._id,
  });

  await recordAuditLog({
    actor: req.user,
    action: 'OFFER_STATUS_CHANGED',
    entityType: 'Offer',
    entityId: offer._id,
    description: `${req.user.name} marked offer for ${candidate?.name || 'candidate'} as ${status}`,
    previousValues: { status: 'Pending' },
    updatedValues: { status },
  });

  const populated = await Offer.findById(offer._id)
    .populate('candidate', 'name email stage')
    .populate('job', 'title department openings filled status')
    .populate('createdBy', 'name role');

  if (status === 'Declined' && candidate && jobDoc) {
    await triggerOfferResponseEmails({
      status: 'Declined',
      offer: populated,
      candidate,
      job: jobDoc,
      actor: req.user,
    });
  }

  res.json({ success: true, offer: populated });
});
