const EmailLog = require('../models/EmailLog');
const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');
const { escapeRegex, parsePagination } = require('../utils/helpers');
const { recordAuditLog } = require('../utils/auditLog');
const {
  getEmailConfigSummary,
  processPendingRetries,
  retryEmailById,
} = require('../services/emailService');

// GET /api/emails/stats  (admin only)
exports.getEmailStats = asyncHandler(async (req, res) => {
  const [statusBuckets, eventBuckets] = await Promise.all([
    EmailLog.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    EmailLog.aggregate([
      { $group: { _id: '$eventType', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
  ]);

  const counts = { total: 0, pending: 0, sent: 0, delivered: 0, failed: 0 };
  for (const row of statusBuckets) {
    counts[row._id] = row.count;
    counts.total += row.count;
  }

  res.json({
    success: true,
    stats: {
      total: counts.total,
      sent: counts.sent + counts.delivered,
      acceptedOnly: counts.sent,
      delivered: counts.delivered,
      failed: counts.failed,
      pending: counts.pending,
    },
    byEventType: eventBuckets.map((e) => ({ eventType: e._id, count: e.count })),
    config: getEmailConfigSummary(),
  });
});

// GET /api/emails  (admin only)
exports.getEmailLogs = asyncHandler(async (req, res) => {
  const { status, eventType, candidate, q } = req.query;
  const { page, limit, skip } = parsePagination(req.query, 20, 100);

  const filter = {};
  if (status) filter.status = status;
  if (eventType) filter.eventType = eventType;
  if (candidate) filter.candidate = candidate;
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ recipientEmail: rx }, { recipientName: rx }, { subject: rx }];
  }

  const [logs, total] = await Promise.all([
    EmailLog.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('candidate', 'name email stage job isEmailVerified')
      .populate('user', 'name email role'),
    EmailLog.countDocuments(filter),
  ]);

  res.json({
    success: true,
    total,
    page,
    pages: Math.ceil(total / limit) || 1,
    logs,
  });
});

// GET /api/emails/:id  (admin only)
exports.getEmailLog = asyncHandler(async (req, res) => {
  const log = await EmailLog.findById(req.params.id)
    .populate('candidate', 'name email stage isEmailVerified')
    .populate('user', 'name email role');
  if (!log) throw new ApiError(404, 'Email log record not found');
  res.json({ success: true, log });
});

// POST /api/emails/:id/retry  (admin only)
exports.retryEmail = asyncHandler(async (req, res) => {
  const result = await retryEmailById(req.params.id);
  if (result.notFound) throw new ApiError(404, 'Email log record not found');
  if (result.alreadySent) {
    return res.json({ success: true, message: 'Email has already been sent', log: result.log });
  }
  if (result.notEligible) {
    throw new ApiError(400, result.reason || 'Email is not eligible for retry');
  }

  await recordAuditLog({
    actor: req.user,
    action: 'EMAIL_RETRY_TRIGGERED',
    entityType: 'EmailLog',
    entityId: result.log._id,
    description: `${req.user.name} retried ${result.log.eventType} email to ${result.log.recipientEmail} (status: ${result.log.status})`,
    updatedValues: { status: result.log.status, attempts: result.log.attempts },
  });

  if (!result.sent) {
    return res.status(502).json({
      success: false,
      message: result.error || 'Email retry failed at provider',
      log: result.log,
    });
  }

  res.json({ success: true, message: 'Email retried and accepted by provider', log: result.log });
});

// POST /api/emails/retry-failed  (admin only)
exports.retryAllFailed = asyncHandler(async (req, res) => {
  const failedLogs = await EmailLog.find({
    status: 'failed',
    canRetry: true,
    $expr: { $lt: ['$attempts', '$maxAttempts'] },
  })
    .select('_id')
    .limit(20);

  let succeeded = 0;
  let failed = 0;
  for (const item of failedLogs) {
    const out = await retryEmailById(item._id);
    if (out.sent || out.alreadySent) succeeded += 1;
    else failed += 1;
  }

  if (failedLogs.length === 0) {
    // Also process any scheduled queue sweep items just in case
    await processPendingRetries(20);
  }

  await recordAuditLog({
    actor: req.user,
    action: 'EMAIL_BULK_RETRY',
    entityType: 'EmailLog',
    description: `${req.user.name} ran bulk retry for failed emails (${succeeded} sent, ${failed} failed)`,
    updatedValues: { attempted: failedLogs.length, succeeded, failed },
  });

  res.json({
    success: true,
    attempted: failedLogs.length,
    succeeded,
    failed,
    message:
      failedLogs.length === 0
        ? 'No eligible failed emails waiting for retry'
        : `Retried ${failedLogs.length} email(s): ${succeeded} sent, ${failed} failed`,
  });
});
