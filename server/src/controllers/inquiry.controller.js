const ContactInquiry = require('../models/ContactInquiry');
const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');
const { escapeRegex, parsePagination } = require('../utils/helpers');
const { notifyRoles } = require('../utils/notify');
const { recordAuditLog } = require('../utils/auditLog');

// POST /api/public/contact
exports.submitPublicContact = asyncHandler(async (req, res) => {
  const { name, email, subject, message } = req.body;

  const inquiry = await ContactInquiry.create({
    name,
    email,
    subject,
    message,
  });

  await notifyRoles({
    roles: ['admin', 'hr'],
    message: `New contact enquiry from ${inquiry.name}: "${inquiry.subject}"`,
    type: 'general',
    relatedEntity: 'ContactInquiry',
    relatedEntityId: inquiry._id,
  });

  await recordAuditLog({
    actor: null,
    action: 'CONTACT_INQUIRY_SUBMITTED',
    entityType: 'ContactInquiry',
    entityId: inquiry._id,
    description: `Public contact enquiry submitted by ${inquiry.name} (${inquiry.email})`,
    updatedValues: { subject: inquiry.subject, status: inquiry.status },
  });

  res.status(201).json({
    success: true,
    message: 'Your enquiry has been received. Our team will get back to you shortly.',
    inquiry: {
      id: inquiry._id,
      name: inquiry.name,
      email: inquiry.email,
      subject: inquiry.subject,
      createdAt: inquiry.createdAt,
    },
  });
});

// GET /api/inquiries  (admin / hr)
exports.getInquiries = asyncHandler(async (req, res) => {
  const { status, q } = req.query;
  const { page, limit, skip } = parsePagination(req.query, 20, 100);

  const filter = {};
  if (status) filter.status = status;
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { subject: rx }, { message: rx }];
  }

  const [inquiries, total, newCount] = await Promise.all([
    ContactInquiry.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('reviewedBy', 'name email role'),
    ContactInquiry.countDocuments(filter),
    ContactInquiry.countDocuments({ status: 'New' }),
  ]);

  res.json({
    success: true,
    total,
    newCount,
    page,
    pages: Math.ceil(total / limit) || 1,
    inquiries,
  });
});

// PATCH /api/inquiries/:id/status  (admin / hr)
exports.updateInquiryStatus = asyncHandler(async (req, res) => {
  const inquiry = await ContactInquiry.findById(req.params.id);
  if (!inquiry) throw new ApiError(404, 'Enquiry not found');

  const previousStatus = inquiry.status;
  inquiry.status = req.body.status;
  inquiry.reviewedBy = inquiry.status === 'Reviewed' ? req.user._id : null;
  inquiry.reviewedAt = inquiry.status === 'Reviewed' ? new Date() : null;
  await inquiry.save();

  if (previousStatus !== inquiry.status) {
    await recordAuditLog({
      actor: req.user,
      action: 'CONTACT_INQUIRY_STATUS_CHANGED',
      entityType: 'ContactInquiry',
      entityId: inquiry._id,
      description: `${req.user.name} marked enquiry "${inquiry.subject}" as ${inquiry.status}`,
      previousValues: { status: previousStatus },
      updatedValues: { status: inquiry.status },
    });
  }

  const populated = await ContactInquiry.findById(inquiry._id).populate('reviewedBy', 'name email role');
  res.json({ success: true, inquiry: populated });
});
