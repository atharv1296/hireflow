const fs = require('fs');
const Job = require('../models/Job');
const Candidate = require('../models/Candidate');
const Interview = require('../models/Interview');
const ApiError = require('../utils/apiError');
const { escapeRegex, parseStringArray } = require('./helpers');
const { verifyPdfMagicBytes, removeUploadedFile } = require('../middleware/upload');
const { uploadResumeBuffer, deleteResumeFromGridFS } = require('../services/fileStorage');
const logActivity = require('./logActivity');
const { recordAuditLog } = require('./auditLog');
const { notifyRoles } = require('./notify');
const { normalizePhone } = require('../models/Candidate');
const { generateSecureToken } = require('./tokenHelper');
const { getEmailConfigSummary } = require('../services/emailService');
const { triggerApplicationSubmittedEmails } = require('./emailTriggers');

/**
 * Returns job IDs accessible to a hiring manager (created by them or in their department).
 */
const getManagerJobIds = async (user) => {
  const or = [{ createdBy: user._id }];
  if (user.department && user.department.trim()) {
    or.push({ department: new RegExp(`^${escapeRegex(user.department.trim())}$`, 'i') });
  }
  return Job.find({ $or: or }).distinct('_id');
};

/**
 * Checks whether the current user is allowed to view a candidate record.
 */
const canAccessCandidate = async (candidate, user) => {
  if (user.role === 'admin' || user.role === 'hr') return true;
  if (user.role === 'manager') {
    const jobId = candidate.job?._id || candidate.job;
    const managerJobIds = await getManagerJobIds(user);
    return managerJobIds.some((id) => String(id) === String(jobId));
  }
  if (user.role === 'interviewer') {
    return Boolean(await Interview.exists({ candidate: candidate._id, interviewer: user._id }));
  }
  return false;
};

/**
 * Enforces candidate read access and throws 403 when forbidden.
 */
const assertCandidateAccess = async (candidate, user) => {
  const allowed = await canAccessCandidate(candidate, user);
  if (!allowed) {
    throw new ApiError(403, 'You do not have permission to access this candidate');
  }
};

/**
 * Strips confidential HR compensation fields for interviewers.
 */
const sanitizeCandidateForRole = (candidateDoc, role) => {
  const obj = typeof candidateDoc.toJSON === 'function' ? candidateDoc.toJSON() : { ...candidateDoc };
  if (role === 'interviewer') {
    delete obj.currentSalary;
    delete obj.expectedSalary;
  }
  return obj;
};

/**
 * Builds role-scoped Mongoose filter for candidate listing and export.
 */
const buildCandidateFilter = async (query, user) => {
  const conditions = [];

  if (user.role === 'manager') {
    const jobIds = await getManagerJobIds(user);
    conditions.push({ job: { $in: jobIds } });
  } else if (user.role === 'interviewer') {
    const assignedCandidateIds = await Interview.find({ interviewer: user._id }).distinct('candidate');
    conditions.push({ _id: { $in: assignedCandidateIds } });
  }

  const filter = {};
  if (query.job) filter.job = query.job;
  if (query.stage) filter.stage = query.stage;
  if (query.source) filter.source = query.source;
  if (query.inTalentPool === 'true') filter.inTalentPool = true;
  if (query.inTalentPool === 'false') filter.inTalentPool = false;

  if (query.tag) {
    filter.tags = new RegExp(`^${escapeRegex(query.tag)}$`, 'i');
  }

  if (query.skills) {
    const skillList = parseStringArray(query.skills);
    if (skillList.length > 0) {
      filter.skills = { $all: skillList.map((s) => new RegExp(`^${escapeRegex(s)}$`, 'i')) };
    }
  }

  if (query.minExperience !== undefined && query.minExperience !== '') {
    filter.experience = { ...filter.experience, $gte: Number(query.minExperience) };
  }
  if (query.maxExperience !== undefined && query.maxExperience !== '') {
    filter.experience = { ...filter.experience, $lte: Number(query.maxExperience) };
  }
  if (query.minScore !== undefined && query.minScore !== '') {
    filter.avgScore = { $gte: Number(query.minScore) };
  }

  if (query.dateFrom || query.dateTo) {
    filter.createdAt = {};
    if (query.dateFrom) filter.createdAt.$gte = new Date(query.dateFrom);
    if (query.dateTo) {
      const end = new Date(query.dateTo);
      if (String(query.dateTo).length <= 10) end.setHours(23, 59, 59, 999);
      filter.createdAt.$lte = end;
    }
  }

  if (Object.keys(filter).length > 0) conditions.push(filter);

  if (query.q) {
    const rx = new RegExp(escapeRegex(query.q), 'i');
    conditions.push({
      $or: [
        { name: rx },
        { email: rx },
        { phone: rx },
        { skills: rx },
        { currentCompany: rx },
        { tags: rx },
      ],
    });
  }

  if (conditions.length === 0) return {};
  return conditions.length === 1 ? conditions[0] : { $and: conditions };
};

/**
 * Shared candidate creation pipeline used by both internal add and public apply.
 */
const createCandidateRecord = async ({ body, file, user = null, isPublic = false }) => {
  let uploadedGridFsId = null;
  let candidateSaved = false;
  try {
    if (file) {
      await verifyPdfMagicBytes(file);
    } else if (isPublic) {
      throw new ApiError(400, 'Resume PDF file is required');
    }

    const jobId = body.job || body.jobId;
    const job = await Job.findById(jobId);
    if (!job) throw new ApiError(404, 'Job not found');

    if (isPublic && job.status !== 'open') {
      throw new ApiError(400, 'This position is not currently accepting applications');
    }
    if (!isPublic && job.status === 'closed') {
      throw new ApiError(400, 'Closed jobs cannot receive new applications');
    }

    const normalizedEmail = String(body.email || '').trim().toLowerCase();
    const phoneNorm = normalizePhone(body.phone || '');
    const duplicate = await Candidate.findOne({
      job: job._id,
      $or: [{ email: normalizedEmail }, { phoneNormalized: phoneNorm }],
    });
    if (duplicate) {
      throw new ApiError(409, 'A candidate with this email or phone has already applied for this job');
    }

    const candidate = new Candidate({
      name: body.name,
      email: normalizedEmail,
      phone: body.phone,
      job: job._id,
      skills: parseStringArray(body.skills),
      education: body.education ? String(body.education).trim() : '',
      experience: body.experience !== undefined && body.experience !== '' ? Number(body.experience) : 0,
      currentCompany: body.currentCompany || '',
      currentSalary:
        body.currentSalary !== undefined && body.currentSalary !== ''
          ? Number(body.currentSalary)
          : undefined,
      expectedSalary:
        body.expectedSalary !== undefined && body.expectedSalary !== ''
          ? Number(body.expectedSalary)
          : undefined,
      noticePeriod: body.noticePeriod || '',
      coverNote: body.coverNote || '',
      source: isPublic ? 'Careers Page' : body.source || 'Other',
      stage: 'Applied',
      tags: isPublic ? [] : parseStringArray(body.tags),
      inTalentPool: !isPublic && (body.inTalentPool === true || body.inTalentPool === 'true'),
      isEmailVerified: !isPublic,
      emailVerifiedAt: !isPublic ? new Date() : null,
      createdBy: user ? user._id : null,
    });

    let rawVerificationToken = '';
    if (isPublic) {
      const config = getEmailConfigSummary();
      const tok = generateSecureToken(config.verificationTtlMinutes);
      rawVerificationToken = tok.rawToken;
      candidate.emailVerificationTokenHash = tok.tokenHash;
      candidate.emailVerificationExpiresAt = tok.expiresAt;
      candidate.emailVerificationSentAt = new Date();
    }

    if (file) {
      const pdfBuffer = Buffer.isBuffer(file.buffer)
        ? file.buffer
        : await fs.promises.readFile(file.path);
      const stored = await uploadResumeBuffer({
        buffer: pdfBuffer,
        originalName: file.originalname,
        contentType: file.mimetype || 'application/pdf',
        metadata: { candidateId: candidate._id, jobId: job._id },
      });
      uploadedGridFsId = stored.gridFsId;
      candidate.resumeUrl = `/api/candidates/${candidate._id}/resume`;
      candidate.resumeFile = stored;
    }

    await candidate.save();
    candidateSaved = true;

    await logActivity({
      candidate: candidate._id,
      user: user ? user._id : null,
      action: 'candidate_created',
      description: isPublic
        ? `${candidate.name} applied for ${job.title} via Careers Page`
        : `${candidate.name} added to ${job.title}`,
      metadata: { jobId: job._id, jobTitle: job.title, source: candidate.source },
    });

    await recordAuditLog({
      actor: user,
      action: 'CANDIDATE_CREATED',
      entityType: 'Candidate',
      entityId: candidate._id,
      description: isPublic
        ? `Public application submitted by ${candidate.name} for ${job.title}`
        : `${user?.name || 'Staff'} added candidate ${candidate.name} for ${job.title}`,
      updatedValues: {
        name: candidate.name,
        email: candidate.email,
        job: job.title,
        stage: candidate.stage,
        source: candidate.source,
      },
    });

    await notifyRoles({
      roles: ['admin', 'hr'],
      excludeUserId: user ? user._id : null,
      message: isPublic
        ? `New Careers Page application from ${candidate.name} for ${job.title}`
        : `New candidate ${candidate.name} added for ${job.title}`,
      type: 'candidate_assigned',
      relatedEntity: 'Candidate',
      relatedEntityId: candidate._id,
    });

    // Dispatch emails strictly after candidate record is persisted to MongoDB.
    await triggerApplicationSubmittedEmails({ candidate, job, rawVerificationToken });

    return candidate;
  } catch (err) {
    if (uploadedGridFsId && !candidateSaved) {
      await deleteResumeFromGridFS(uploadedGridFsId);
    }
    if (file) {
      await removeUploadedFile(file);
    }
    throw err;
  }
};

/**
 * Escapes and neutralizes a value for safe CSV export.
 */
const csvEscape = (value) => {
  if (value === null || value === undefined) return '';
  let str = Array.isArray(value) ? value.join('; ') : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

module.exports = {
  getManagerJobIds,
  canAccessCandidate,
  assertCandidateAccess,
  sanitizeCandidateForRole,
  buildCandidateFilter,
  createCandidateRecord,
  csvEscape,
};
