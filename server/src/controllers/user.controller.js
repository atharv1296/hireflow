const crypto = require('crypto');
const User = require('../models/User');
const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');
const { escapeRegex, pick } = require('../utils/helpers');
const { recordAuditLog } = require('../utils/auditLog');
const { generateSecureToken } = require('../utils/tokenHelper');
const { getEmailConfigSummary } = require('../services/emailService');
const {
  triggerAccountStatusEmail,
  triggerEmployeeInviteEmail,
} = require('../utils/emailTriggers');

const USER_UPDATABLE_FIELDS = ['name', 'email', 'role', 'department', 'phone', 'profileImage'];

// GET /api/users?role=&isActive=&department=&q=&page=&limit=
exports.getUsers = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.role) filter.role = req.query.role;
  if (req.query.isActive !== undefined && req.query.isActive !== '') {
    filter.isActive = req.query.isActive === 'true';
  }
  if (req.query.department) {
    filter.department = new RegExp(`^${escapeRegex(req.query.department)}$`, 'i');
  }
  if (req.query.q) {
    const rx = new RegExp(escapeRegex(req.query.q), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { department: rx }];
  }

  const hasPagination = req.query.page !== undefined || req.query.limit !== undefined;
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);

  const query = User.find(filter).sort({ createdAt: -1 });
  if (hasPagination) {
    query.skip((page - 1) * limit).limit(limit);
  }

  const [users, total] = await Promise.all([query, User.countDocuments(filter)]);
  res.json({
    success: true,
    count: users.length,
    total,
    page: hasPagination ? page : 1,
    pages: hasPagination ? Math.ceil(total / limit) || 1 : 1,
    users,
  });
});

// POST /api/users  (admin / hr)
exports.createUser = asyncHandler(async (req, res) => {
  const { name, email, password, role, department, phone, profileImage, sendInvite } = req.body;

  // Only an admin may create another admin.
  if (role === 'admin' && req.user.role !== 'admin') {
    throw new ApiError(403, 'Only an admin can create another admin');
  }

  const isInviteFlow = sendInvite === true || sendInvite === 'true' || !password;
  const resolvedPassword = isInviteFlow
    ? `${crypto.randomBytes(24).toString('hex')}@A1a`
    : password;

  const userDoc = new User({
    name,
    email,
    password: resolvedPassword,
    role,
    department,
    phone,
    profileImage,
    isInvitedPending: isInviteFlow,
  });

  let rawInviteToken = '';
  if (isInviteFlow) {
    const config = getEmailConfigSummary();
    const tok = generateSecureToken(config.inviteTtlHours * 60);
    rawInviteToken = tok.rawToken;
    userDoc.inviteTokenHash = tok.tokenHash;
    userDoc.inviteExpiresAt = tok.expiresAt;
  }

  const user = await userDoc.save();

  await recordAuditLog({
    actor: req.user,
    action: isInviteFlow ? 'USER_INVITED' : 'USER_CREATED',
    entityType: 'User',
    entityId: user._id,
    description: `${req.user.name} ${isInviteFlow ? 'invited' : 'created'} ${role} account for ${user.name} (${user.email})`,
    updatedValues: {
      name: user.name,
      email: user.email,
      role: user.role,
      department: user.department,
      isInvitedPending: user.isInvitedPending,
    },
  });

  let emailWarning;
  if (isInviteFlow && rawInviteToken) {
    const mailResult = await triggerEmployeeInviteEmail({ user, rawInviteToken, invitedBy: req.user });
    if (mailResult?.sent === false) {
      emailWarning = `User account created, but invitation email failed: ${mailResult.error || 'Provider timeout or error'}`;
    }
  }

  res.status(201).json({ success: true, user, ...(emailWarning ? { emailWarning } : {}) });
});

// POST /api/users/:id/resend-invite  (admin / hr)
exports.resendUserInvite = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw new ApiError(404, 'User not found');

  if (user.role === 'admin' && req.user.role !== 'admin') {
    throw new ApiError(403, 'Only an admin can resend invitations for admin accounts');
  }
  if (!user.isActive) {
    throw new ApiError(400, 'Activate the account before resending an invitation link');
  }
  if (!user.isInvitedPending) {
    throw new ApiError(400, 'This employee has already activated their password');
  }

  const config = getEmailConfigSummary();
  const tok = generateSecureToken(config.inviteTtlHours * 60);
  user.inviteTokenHash = tok.tokenHash;
  user.inviteExpiresAt = tok.expiresAt;
  await user.save();

  const mailResult = await triggerEmployeeInviteEmail({
    user,
    rawInviteToken: tok.rawToken,
    invitedBy: req.user,
  });
  if (mailResult?.sent === false) {
    throw new ApiError(
      502,
      `Could not send invitation email: ${mailResult.error || 'Email provider failed or timed out'}`
    );
  }

  res.json({ success: true, message: `Invitation link resent to ${user.email}` });
});

// PUT /api/users/:id
exports.updateUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw new ApiError(404, 'User not found');

  if ((user.role === 'admin' || req.body.role === 'admin') && req.user.role !== 'admin') {
    throw new ApiError(403, 'Only an admin can modify admin accounts');
  }

  const updates = pick(req.body, USER_UPDATABLE_FIELDS);
  const previousValues = pick(user, Object.keys(updates));
  Object.assign(user, updates);
  await user.save();

  await recordAuditLog({
    actor: req.user,
    action: 'USER_UPDATED',
    entityType: 'User',
    entityId: user._id,
    description: `${req.user.name} updated account ${user.name}`,
    previousValues,
    updatedValues: updates,
  });

  res.json({ success: true, user });
});

// PATCH /api/users/:id/status
exports.setUserStatus = asyncHandler(async (req, res) => {
  if (req.params.id === String(req.user._id)) {
    throw new ApiError(400, 'You cannot deactivate your own account');
  }
  const user = await User.findById(req.params.id);
  if (!user) throw new ApiError(404, 'User not found');
  if (user.role === 'admin' && req.user.role !== 'admin') {
    throw new ApiError(403, 'Only an admin can change an admin account');
  }

  const previousStatus = user.isActive;
  user.isActive = req.body.isActive;
  await user.save();

  await recordAuditLog({
    actor: req.user,
    action: 'USER_STATUS_CHANGED',
    entityType: 'User',
    entityId: user._id,
    description: `${req.user.name} ${user.isActive ? 'activated' : 'deactivated'} user ${user.name}`,
    previousValues: { isActive: previousStatus },
    updatedValues: { isActive: user.isActive },
  });

  if (previousStatus !== user.isActive) {
    await triggerAccountStatusEmail({ user, changedBy: req.user });
  }

  res.json({ success: true, user });
});
