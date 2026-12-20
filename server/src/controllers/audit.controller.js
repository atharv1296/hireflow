const AuditLog = require('../models/AuditLog');
const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');
const { escapeRegex, parsePagination } = require('../utils/helpers');

// GET /api/audit-logs  (admin only)
exports.getAuditLogs = asyncHandler(async (req, res) => {
  const { entityType, action, actor, dateFrom, dateTo, q } = req.query;
  const { page, limit, skip } = parsePagination(req.query, 25, 100);

  const filter = {};
  if (entityType) filter.entityType = entityType;
  if (action) filter.action = action;
  if (actor) filter.actor = actor;

  if (dateFrom || dateTo) {
    filter.createdAt = {};
    if (dateFrom) filter.createdAt.$gte = new Date(dateFrom);
    if (dateTo) {
      const end = new Date(dateTo);
      if (String(dateTo).length <= 10) end.setUTCHours(23, 59, 59, 999);
      filter.createdAt.$lte = end;
    }
  }

  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ description: rx }, { action: rx }, { actorName: rx }, { actorEmail: rx }];
  }

  const [logs, total] = await Promise.all([
    AuditLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    AuditLog.countDocuments(filter),
  ]);

  res.json({
    success: true,
    total,
    page,
    pages: Math.ceil(total / limit) || 1,
    logs,
  });
});

// GET /api/audit-logs/:id  (admin only)
exports.getAuditLog = asyncHandler(async (req, res) => {
  const log = await AuditLog.findById(req.params.id);
  if (!log) throw new ApiError(404, 'Audit log entry not found');
  res.json({ success: true, log });
});
