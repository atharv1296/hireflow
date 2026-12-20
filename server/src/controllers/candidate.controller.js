const fs = require('fs');
const path = require('path');
const Candidate = require('../models/Candidate');
const { normalizePhone } = require('../models/Candidate');
const Activity = require('../models/Activity');
const Interview = require('../models/Interview');
const Feedback = require('../models/Feedback');
const Offer = require('../models/Offer');
const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination, parseStringArray, pick } = require('../utils/helpers');
const { RESUME_DIR, verifyPdfMagicBytes, removeUploadedFile } = require('../middleware/upload');
const {
  uploadResumeBuffer,
  openResumeDownloadStream,
  deleteResumeFromGridFS,
} = require('../services/fileStorage');
const logActivity = require('../utils/logActivity');
const { recordAuditLog } = require('../utils/auditLog');
const { parseResumeFile } = require('../utils/resumeParser');
const { calculateCandidateJobMatch } = require('../utils/matchingEngine');
const { triggerStageChangeEmail } = require('../utils/emailTriggers');
const {
  assertCandidateAccess,
  sanitizeCandidateForRole,
  buildCandidateFilter,
  createCandidateRecord,
  csvEscape,
} = require('../utils/candidateHelper');

const SORT_FIELDS = new Set(['createdAt', 'avgScore', 'experience', 'name', 'stage']);

// POST /api/candidates/parse-resume  (admin / hr)
exports.parseResume = asyncHandler(async (req, res) => {
  const result = await parseResumeFile(req.file);
  res.json({ success: true, ...result });
});

// GET /api/candidates
exports.getCandidates = asyncHandler(async (req, res) => {
  const filter = await buildCandidateFilter(req.query, req.user);
  const { page, limit, skip } = parsePagination(req.query, 20, 200);

  const sortBy = SORT_FIELDS.has(req.query.sortBy) ? req.query.sortBy : 'createdAt';
  const sortOrder = req.query.sortOrder === 'asc' ? 1 : -1;

  const [candidates, total] = await Promise.all([
    Candidate.find(filter)
      .sort({ [sortBy]: sortOrder })
      .skip(skip)
      .limit(limit)
      .populate('job', 'title department location status skills experienceMin experienceMax'),
    Candidate.countDocuments(filter),
  ]);

  res.json({
    success: true,
    total,
    page,
    pages: Math.ceil(total / limit) || 1,
    candidates: candidates.map((c) => {
      const obj = sanitizeCandidateForRole(c, req.user.role);
      obj.match = c.job ? calculateCandidateJobMatch(c, c.job) : null;
      return obj;
    }),
  });
});

// GET /api/candidates/compare?ids=id1,id2  (admin / hr / manager)
exports.compareCandidates = asyncHandler(async (req, res) => {
  const rawIds = String(req.query.ids || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const uniqueIds = [...new Set(rawIds)];
  if (uniqueIds.length === 0) {
    throw new ApiError(400, 'Please provide at least one candidate ID to compare');
  }
  if (uniqueIds.length > 6) {
    throw new ApiError(400, 'You can compare up to 6 candidates at once');
  }
  if (uniqueIds.some((id) => !/^[a-fA-F0-9]{24}$/.test(id))) {
    throw new ApiError(400, 'One or more candidate IDs are invalid');
  }

  const candidates = await Candidate.find({ _id: { $in: uniqueIds } })
    .populate('job', 'title department location skills experienceMin experienceMax status');

  const candidateMap = new Map(candidates.map((c) => [String(c._id), c]));
  const ordered = uniqueIds.map((id) => candidateMap.get(id)).filter(Boolean);
  if (ordered.length === 0) {
    throw new ApiError(404, 'No matching candidates found');
  }

  for (const cand of ordered) {
    await assertCandidateAccess(cand, req.user);
  }

  const foundIds = ordered.map((c) => c._id);
  const [feedbacks, interviews] = await Promise.all([
    Feedback.find({ candidate: { $in: foundIds } }).lean(),
    Interview.find({ candidate: { $in: foundIds }, status: { $ne: 'Cancelled' } }).select('candidate status').lean(),
  ]);

  const fbByCand = new Map();
  for (const fb of feedbacks) {
    const key = String(fb.candidate);
    if (!fbByCand.has(key)) fbByCand.set(key, []);
    fbByCand.get(key).push(fb);
  }

  const ivByCand = new Map();
  for (const iv of interviews) {
    const key = String(iv.candidate);
    if (!ivByCand.has(key)) ivByCand.set(key, { total: 0, scheduled: 0, completed: 0 });
    const entry = ivByCand.get(key);
    entry.total += 1;
    if (iv.status === 'Scheduled') entry.scheduled += 1;
    if (iv.status === 'Completed') entry.completed += 1;
  }

  const comparisons = ordered.map((c) => {
    const obj = sanitizeCandidateForRole(c, req.user.role);
    const list = fbByCand.get(String(c._id)) || [];
    const n = list.length;
    const recommendations = { Hire: 0, 'No Hire': 0, Hold: 0 };
    for (const f of list) {
      if (recommendations[f.recommendation] !== undefined) recommendations[f.recommendation] += 1;
    }

    return {
      candidate: obj,
      match: c.job ? calculateCandidateJobMatch(c, c.job) : null,
      evaluations: {
        feedbackCount: n,
        recommendations,
        averageRatings: n
          ? {
              technical: Number((list.reduce((s, f) => s + f.ratings.technical, 0) / n).toFixed(2)),
              communication: Number((list.reduce((s, f) => s + f.ratings.communication, 0) / n).toFixed(2)),
              problemSolving: Number((list.reduce((s, f) => s + f.ratings.problemSolving, 0) / n).toFixed(2)),
              cultureFit: Number((list.reduce((s, f) => s + f.ratings.cultureFit, 0) / n).toFixed(2)),
              overall: c.avgScore,
            }
          : null,
      },
      interviews: ivByCand.get(String(c._id)) || { total: 0, scheduled: 0, completed: 0 },
    };
  });

  res.json({ success: true, candidates: comparisons });
});

// GET /api/candidates/export  (admin / hr)
exports.exportCandidates = asyncHandler(async (req, res) => {
  const filter = await buildCandidateFilter(req.query, req.user);
  const candidates = await Candidate.find(filter)
    .sort({ createdAt: -1 })
    .populate('job', 'title department skills experienceMin experienceMax');

  const headers = [
    'Name',
    'Email',
    'Phone',
    'Job Title',
    'Department',
    'Stage',
    'Source',
    'Experience (Yrs)',
    'Education',
    'Skills',
    'Match %',
    'Current Company',
    'Current Salary',
    'Expected Salary',
    'Notice Period',
    'Average Score',
    'Tags',
    'In Talent Pool',
    'Applied Date',
  ];

  const rows = candidates.map((c) => {
    const match = c.job ? calculateCandidateJobMatch(c, c.job) : null;
    return [
      c.name,
      c.email,
      c.phone,
      c.job?.title || '',
      c.job?.department || '',
      c.stage,
      c.source,
      c.experience ?? 0,
      c.education || '',
      c.skills || [],
      match ? `${match.matchScore}%` : '',
      c.currentCompany || '',
      c.currentSalary ?? '',
      c.expectedSalary ?? '',
      c.noticePeriod || '',
      c.avgScore ?? '',
      c.tags || [],
      c.inTalentPool ? 'Yes' : 'No',
      c.createdAt ? new Date(c.createdAt).toISOString().split('T')[0] : '',
    ]
      .map(csvEscape)
      .join(',');
  });

  await recordAuditLog({
    actor: req.user,
    action: 'CANDIDATE_EXPORTED',
    entityType: 'Candidate',
    description: `${req.user.name} exported ${candidates.length} candidate record(s) to CSV`,
    metadata: { count: candidates.length },
  });

  const csv = [headers.map(csvEscape).join(','), ...rows].join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="candidates-export.csv"');
  res.status(200).send(csv);
});

// POST /api/candidates  (admin / hr)
exports.createCandidate = asyncHandler(async (req, res) => {
  const candidate = await createCandidateRecord({
    body: req.body,
    file: req.file,
    user: req.user,
    isPublic: false,
  });

  const populated = await Candidate.findById(candidate._id).populate('job', 'title department location status');
  res.status(201).json({ success: true, candidate: populated });
});

// GET /api/candidates/:id
exports.getCandidate = asyncHandler(async (req, res) => {
  const candidate = await Candidate.findById(req.params.id)
    .populate('job', 'title department location type status openings filled createdBy skills experienceMin experienceMax')
    .populate('notes.author', 'name email role');
  if (!candidate) throw new ApiError(404, 'Candidate not found');

  await assertCandidateAccess(candidate, req.user);

  const activities = await Activity.find({ candidate: candidate._id })
    .sort({ createdAt: 1 })
    .populate('user', 'name role');

  const obj = sanitizeCandidateForRole(candidate, req.user.role);
  obj.match = candidate.job ? calculateCandidateJobMatch(candidate, candidate.job) : null;

  res.json({
    success: true,
    candidate: obj,
    activities,
  });
});

// GET /api/candidates/:id/resume
exports.downloadResume = asyncHandler(async (req, res) => {
  const candidate = await Candidate.findById(req.params.id).select(
    '+resumeFile.gridFsId +resumeFile.filename'
  );
  if (!candidate) throw new ApiError(404, 'Candidate not found');

  await assertCandidateAccess(candidate, req.user);

  const downloadName = (candidate.resumeFile?.originalName || `${candidate.name}-resume.pdf`).replace(
    /[^\w.\- ]+/g,
    '_'
  );
  const disposition = req.query.download === '1' ? 'attachment' : 'inline';

  if (candidate.resumeFile?.gridFsId) {
    const gridFile = await openResumeDownloadStream(candidate.resumeFile.gridFsId);
    if (!gridFile) {
      throw new ApiError(404, 'Resume file could not be found in database');
    }
    const { fileDoc, stream } = gridFile;
    res.setHeader(
      'Content-Type',
      fileDoc.contentType || candidate.resumeFile?.mimeType || 'application/pdf'
    );
    res.setHeader('Content-Disposition', `${disposition}; filename="${downloadName}"`);
    if (Number.isFinite(fileDoc.length) && fileDoc.length > 0) {
      res.setHeader('Content-Length', String(fileDoc.length));
    }
    stream.on('error', (streamErr) => {
      if (!res.headersSent) {
        res.status(500).json({ success: false, message: 'Failed to stream resume from database' });
      } else {
        res.destroy(streamErr);
      }
    });
    return stream.pipe(res);
  }

  // Fallback for any legacy disk-stored resumes created prior to GridFS migration.
  const storedName = candidate.resumeFile?.filename;
  if (!storedName) {
    throw new ApiError(404, 'No resume uploaded for this candidate');
  }

  const safePath = path.join(RESUME_DIR, path.basename(storedName));
  if (!fs.existsSync(safePath)) {
    throw new ApiError(404, 'Resume file could not be found on server');
  }

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `${disposition}; filename="${downloadName}"`);
  return res.sendFile(safePath);
});

// PUT /api/candidates/:id  (admin / hr)
exports.updateCandidate = asyncHandler(async (req, res) => {
  const candidate = await Candidate.findById(req.params.id).select(
    '+resumeFile.gridFsId +resumeFile.filename'
  );
  if (!candidate) {
    if (req.file) await removeUploadedFile(req.file);
    throw new ApiError(404, 'Candidate not found');
  }

  const oldGridFsId = candidate.resumeFile?.gridFsId;
  const oldFilename = candidate.resumeFile?.filename;
  let newGridFsId = null;
  let candidateSaved = false;

  try {
    if (req.file) {
      await verifyPdfMagicBytes(req.file);
    }

    if (req.body.email || req.body.phone) {
      const nextEmail = req.body.email ? String(req.body.email).trim().toLowerCase() : candidate.email;
      const nextPhoneNorm = req.body.phone ? normalizePhone(req.body.phone) : normalizePhone(candidate.phone);
      const duplicate = await Candidate.findOne({
        job: candidate.job,
        _id: { $ne: candidate._id },
        $or: [{ email: nextEmail }, { phoneNormalized: nextPhoneNorm }],
      });
      if (duplicate) {
        throw new ApiError(409, 'Another candidate with this email or phone has already applied for this job');
      }
    }

    const updatable = pick(req.body, [
      'name',
      'email',
      'phone',
      'education',
      'currentCompany',
      'noticePeriod',
      'coverNote',
      'source',
    ]);
    const previousValues = pick(candidate, [...Object.keys(updatable), 'experience', 'inTalentPool']);
    Object.assign(candidate, updatable);

    if (req.body.experience !== undefined && req.body.experience !== '') {
      candidate.experience = Number(req.body.experience);
    }
    if (req.body.currentSalary !== undefined) {
      candidate.currentSalary = req.body.currentSalary === '' || req.body.currentSalary === null ? undefined : Number(req.body.currentSalary);
    }
    if (req.body.expectedSalary !== undefined) {
      candidate.expectedSalary = req.body.expectedSalary === '' || req.body.expectedSalary === null ? undefined : Number(req.body.expectedSalary);
    }
    if (req.body.skills !== undefined) candidate.skills = parseStringArray(req.body.skills);
    if (req.body.tags !== undefined) candidate.tags = parseStringArray(req.body.tags);
    if (req.body.inTalentPool !== undefined) {
      candidate.inTalentPool = req.body.inTalentPool === true || req.body.inTalentPool === 'true';
    }

    if (req.file) {
      const pdfBuffer = Buffer.isBuffer(req.file.buffer)
        ? req.file.buffer
        : await fs.promises.readFile(req.file.path);
      const stored = await uploadResumeBuffer({
        buffer: pdfBuffer,
        originalName: req.file.originalname,
        contentType: req.file.mimetype || 'application/pdf',
        metadata: { candidateId: candidate._id, jobId: candidate.job },
      });
      newGridFsId = stored.gridFsId;
      candidate.resumeUrl = `/api/candidates/${candidate._id}/resume`;
      candidate.resumeFile = stored;
    }

    await candidate.save();
    candidateSaved = true;

    if (req.file && oldGridFsId && String(oldGridFsId) !== String(newGridFsId)) {
      await deleteResumeFromGridFS(oldGridFsId);
    }
    if (req.file && oldFilename && !oldGridFsId) {
      await removeUploadedFile(oldFilename);
    }

    await logActivity({
      candidate: candidate._id,
      user: req.user._id,
      action: 'candidate_updated',
      description: `${req.user.name} updated candidate profile`,
    });

    await recordAuditLog({
      actor: req.user,
      action: 'CANDIDATE_UPDATED',
      entityType: 'Candidate',
      entityId: candidate._id,
      description: `${req.user.name} updated candidate ${candidate.name}`,
      previousValues,
      updatedValues: {
        ...updatable,
        ...(req.body.experience !== undefined ? { experience: candidate.experience } : {}),
        ...(req.body.inTalentPool !== undefined ? { inTalentPool: candidate.inTalentPool } : {}),
      },
    });

    const populated = await Candidate.findById(candidate._id).populate(
      'job',
      'title department location status skills experienceMin experienceMax'
    );
    const obj = populated.toJSON();
    obj.match = populated.job ? calculateCandidateJobMatch(populated, populated.job) : null;
    res.json({ success: true, candidate: obj });
  } catch (err) {
    if (newGridFsId && !candidateSaved) {
      await deleteResumeFromGridFS(newGridFsId);
    }
    if (req.file) await removeUploadedFile(req.file);
    throw err;
  }
});

// PATCH /api/candidates/:id/stage  (admin / hr)
exports.updateCandidateStage = asyncHandler(async (req, res) => {
  const candidate = await Candidate.findById(req.params.id);
  if (!candidate) throw new ApiError(404, 'Candidate not found');

  const { stage, rejectionReason } = req.body;
  const previousStage = candidate.stage;

  if (stage === 'Offer') {
    const hasFeedback = await Feedback.exists({ candidate: candidate._id });
    if (!hasFeedback) {
      throw new ApiError(400, 'Candidate must have at least one submitted interview feedback before moving to Offer');
    }
  }

  if (stage === 'Rejected') {
    if (!rejectionReason || !String(rejectionReason).trim()) {
      throw new ApiError(400, 'Rejection reason is required when rejecting a candidate');
    }
    candidate.rejectionReason = String(rejectionReason).trim();
  }

  if (stage === 'Hired') {
    const hasAcceptedOffer = await Offer.exists({ candidate: candidate._id, status: 'Accepted' });
    if (!hasAcceptedOffer) {
      throw new ApiError(400, 'Candidate must have an accepted offer before moving to Hired');
    }
  }

  if (previousStage === 'Hired' && stage !== 'Hired') {
    const hasAcceptedOffer = await Offer.exists({ candidate: candidate._id, status: 'Accepted' });
    if (hasAcceptedOffer) {
      throw new ApiError(400, 'Cannot move a candidate out of Hired while an offer is Accepted');
    }
  }

  if (stage !== 'Rejected') {
    candidate.rejectionReason = '';
  }

  candidate.stage = stage;
  await candidate.save();

  if (previousStage !== stage) {
    const action =
      stage === 'Rejected' ? 'candidate_rejected' : stage === 'Hired' ? 'candidate_hired' : 'stage_changed';
    await logActivity({
      candidate: candidate._id,
      user: req.user._id,
      action,
      description: `${req.user.name} moved candidate from ${previousStage} to ${stage}${
        stage === 'Rejected' ? ` (${candidate.rejectionReason})` : ''
      }`,
      metadata: { from: previousStage, to: stage, rejectionReason: candidate.rejectionReason || undefined },
    });

    await recordAuditLog({
      actor: req.user,
      action: 'CANDIDATE_STAGE_CHANGED',
      entityType: 'Candidate',
      entityId: candidate._id,
      description: `${req.user.name} moved ${candidate.name} from ${previousStage} to ${stage}`,
      previousValues: { stage: previousStage },
      updatedValues: { stage, ...(candidate.rejectionReason ? { rejectionReason: candidate.rejectionReason } : {}) },
    });
  }

  const populated = await Candidate.findById(candidate._id).populate(
    'job',
    'title department location status skills experienceMin experienceMax'
  );
  if (previousStage !== stage) {
    await triggerStageChangeEmail({
      candidate: populated,
      job: populated.job,
      previousStage,
      newStage: stage,
    });
  }
  const obj = populated.toJSON();
  obj.match = populated.job ? calculateCandidateJobMatch(populated, populated.job) : null;
  res.json({ success: true, candidate: obj });
});

// POST /api/candidates/:id/notes  (authorized internal users)
exports.addNote = asyncHandler(async (req, res) => {
  const candidate = await Candidate.findById(req.params.id);
  if (!candidate) throw new ApiError(404, 'Candidate not found');

  await assertCandidateAccess(candidate, req.user);

  const content = String(req.body.content || '').trim();
  candidate.notes.push({ author: req.user._id, content });
  await candidate.save();

  await logActivity({
    candidate: candidate._id,
    user: req.user._id,
    action: 'note_added',
    description: `${req.user.name} added a note`,
  });

  const updated = await Candidate.findById(candidate._id).populate('notes.author', 'name email role');
  res.status(201).json({ success: true, notes: updated.notes });
});

// POST /api/candidates/bulk-reject  (admin / hr)
exports.bulkReject = asyncHandler(async (req, res) => {
  const { candidateIds, rejectionReason } = req.body;
  const reason = String(rejectionReason || '').trim();
  if (!reason) throw new ApiError(400, 'Rejection reason is required');

  const candidates = await Candidate.find({ _id: { $in: candidateIds } });
  if (candidates.length === 0) throw new ApiError(404, 'No matching candidates found');

  let updatedCount = 0;
  let skippedCount = 0;

  for (const candidate of candidates) {
    if (candidate.stage === 'Hired') {
      skippedCount += 1;
      continue;
    }
    const previousStage = candidate.stage;
    candidate.stage = 'Rejected';
    candidate.rejectionReason = reason;
    await candidate.save();
    updatedCount += 1;

    await logActivity({
      candidate: candidate._id,
      user: req.user._id,
      action: 'candidate_rejected',
      description: `${req.user.name} bulk-rejected candidate (${reason})`,
      metadata: { from: previousStage, to: 'Rejected', rejectionReason: reason, bulk: true },
    });

    await recordAuditLog({
      actor: req.user,
      action: 'CANDIDATE_BULK_REJECTED',
      entityType: 'Candidate',
      entityId: candidate._id,
      description: `${req.user.name} bulk-rejected ${candidate.name}`,
      previousValues: { stage: previousStage },
      updatedValues: { stage: 'Rejected', rejectionReason: reason },
    });

    await triggerStageChangeEmail({
      candidate,
      previousStage,
      newStage: 'Rejected',
    });
  }

  res.json({
    success: true,
    updatedCount,
    skippedCount,
    message: `${updatedCount} candidate(s) rejected${skippedCount ? `, ${skippedCount} hired candidate(s) skipped` : ''}`,
  });
});

// DELETE /api/candidates/:id  (admin / hr)
exports.deleteCandidate = asyncHandler(async (req, res) => {
  const candidate = await Candidate.findById(req.params.id).select(
    '+resumeFile.gridFsId +resumeFile.filename'
  );
  if (!candidate) throw new ApiError(404, 'Candidate not found');

  const hasAcceptedOffer = await Offer.exists({ candidate: candidate._id, status: 'Accepted' });
  if (candidate.stage === 'Hired' || hasAcceptedOffer) {
    throw new ApiError(400, 'Cannot delete a hired candidate with an accepted offer');
  }

  const snapshot = { name: candidate.name, email: candidate.email, stage: candidate.stage };
  const gridFsId = candidate.resumeFile?.gridFsId;
  const filename = candidate.resumeFile?.filename;
  await Promise.all([
    Activity.deleteMany({ candidate: candidate._id }),
    Interview.deleteMany({ candidate: candidate._id }),
    Feedback.deleteMany({ candidate: candidate._id }),
    Offer.deleteMany({ candidate: candidate._id }),
    candidate.deleteOne(),
  ]);

  if (gridFsId) await deleteResumeFromGridFS(gridFsId);
  if (filename && !gridFsId) await removeUploadedFile(filename);

  await recordAuditLog({
    actor: req.user,
    action: 'CANDIDATE_DELETED',
    entityType: 'Candidate',
    entityId: candidate._id,
    description: `${req.user.name} deleted candidate ${snapshot.name}`,
    previousValues: snapshot,
  });

  res.json({ success: true, message: 'Candidate deleted' });
});
