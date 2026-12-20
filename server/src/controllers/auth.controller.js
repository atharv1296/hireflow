const jwt = require('jsonwebtoken');
const User = require('../models/User');
const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');
const { pick } = require('../utils/helpers');
const { recordAuditLog } = require('../utils/auditLog');
const { generateSecureToken, hashToken } = require('../utils/tokenHelper');
const { getEmailConfigSummary } = require('../services/emailService');
const {
  triggerPasswordChangedSecurityEmail,
  triggerPasswordResetEmail,
} = require('../utils/emailTriggers');

const signToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });

// POST /api/auth/login
exports.login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email }).select('+password');
  // Same message for both cases so we don't reveal which emails exist.
  if (!user || !(await user.comparePassword(password))) {
    throw new ApiError(401, 'Invalid email or password');
  }
  if (!user.isActive) throw new ApiError(403, 'Your account has been deactivated.');
  if (user.isInvitedPending) {
    throw new ApiError(403, 'Please complete your account setup via the invitation link sent to your email.');
  }

  await recordAuditLog({
    actor: user,
    action: 'USER_LOGIN',
    entityType: 'Auth',
    entityId: user._id,
    description: `${user.name} logged in`,
  });

  res.json({ success: true, token: signToken(user._id), user });
});

// POST /api/auth/logout
exports.logout = asyncHandler(async (req, res) => {
  res.json({ success: true, message: 'Logged out successfully' });
});

// GET /api/auth/me
exports.me = asyncHandler(async (req, res) => {
  res.json({ success: true, user: req.user });
});

// PUT /api/auth/me
exports.updateProfile = asyncHandler(async (req, res) => {
  const updates = pick(req.body, ['name', 'department', 'phone', 'profileImage']);
  const previousValues = pick(req.user, Object.keys(updates));
  Object.assign(req.user, updates);
  await req.user.save();

  await recordAuditLog({
    actor: req.user,
    action: 'PROFILE_UPDATED',
    entityType: 'User',
    entityId: req.user._id,
    description: `${req.user.name} updated their profile`,
    previousValues,
    updatedValues: updates,
  });

  res.json({ success: true, user: req.user });
});

// PUT /api/auth/password
exports.changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  const user = await User.findById(req.user._id).select('+password');
  if (!(await user.comparePassword(currentPassword))) {
    throw new ApiError(400, 'Current password is incorrect');
  }

  user.password = newPassword; // hashed by the pre-save hook
  await user.save();

  await recordAuditLog({
    actor: req.user,
    action: 'PASSWORD_CHANGED',
    entityType: 'Auth',
    entityId: req.user._id,
    description: `${req.user.name} changed their account password`,
  });

  await triggerPasswordChangedSecurityEmail({ user, eventId: `change:${Date.now()}` });

  res.json({ success: true, message: 'Password updated successfully' });
});

// POST /api/auth/forgot-password
exports.forgotPassword = asyncHandler(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const user = await User.findOne({ email, isActive: true });

  if (user) {
    const config = getEmailConfigSummary();
    const tok = generateSecureToken(config.passwordResetTtlMinutes);
    user.resetPasswordTokenHash = tok.tokenHash;
    user.resetPasswordExpiresAt = tok.expiresAt;
    await user.save();

    await recordAuditLog({
      actor: user,
      action: 'PASSWORD_RESET_REQUESTED',
      entityType: 'Auth',
      entityId: user._id,
      description: `Password reset requested for ${user.email}`,
    });

    await triggerPasswordResetEmail({ user, rawResetToken: tok.rawToken });
  }

  res.json({
    success: true,
    message: 'If an active employee account exists for that email, a password reset link has been sent.',
  });
});

// POST /api/auth/reset-password
exports.resetPassword = asyncHandler(async (req, res) => {
  const { token, newPassword } = req.body;
  const tokenHash = hashToken(token);

  const user = await User.findOne({
    resetPasswordTokenHash: tokenHash,
    resetPasswordExpiresAt: { $gt: new Date() },
  }).select('+password +resetPasswordTokenHash +resetPasswordExpiresAt');

  if (!user) {
    throw new ApiError(400, 'Invalid or expired password reset link');
  }
  if (!user.isActive) {
    throw new ApiError(403, 'Account is deactivated. Contact your administrator.');
  }

  user.password = newPassword;
  user.resetPasswordTokenHash = '';
  user.resetPasswordExpiresAt = null;
  user.isInvitedPending = false;
  await user.save();

  await recordAuditLog({
    actor: user,
    action: 'PASSWORD_RESET_COMPLETED',
    entityType: 'Auth',
    entityId: user._id,
    description: `${user.name} reset their password via reset link`,
  });

  await triggerPasswordChangedSecurityEmail({ user, eventId: `reset:${tokenHash.slice(0, 16)}` });

  res.json({
    success: true,
    message: 'Password reset successfully. You may now sign in with your new password.',
  });
});

// POST /api/auth/accept-invite
exports.acceptInvite = asyncHandler(async (req, res) => {
  const { token, password } = req.body;
  const tokenHash = hashToken(token);

  const user = await User.findOne({
    inviteTokenHash: tokenHash,
    inviteExpiresAt: { $gt: new Date() },
  }).select('+password +inviteTokenHash +inviteExpiresAt');

  if (!user) {
    throw new ApiError(400, 'Invalid or expired employee invitation link');
  }
  if (!user.isActive) {
    throw new ApiError(403, 'This employee account has been deactivated.');
  }

  user.password = password;
  user.inviteTokenHash = '';
  user.inviteExpiresAt = null;
  user.isInvitedPending = false;
  await user.save();

  await recordAuditLog({
    actor: user,
    action: 'EMPLOYEE_INVITE_ACCEPTED',
    entityType: 'User',
    entityId: user._id,
    description: `${user.name} activated their employee account via invitation link`,
  });

  await triggerPasswordChangedSecurityEmail({ user, eventId: `invite:${tokenHash.slice(0, 16)}` });

  res.json({
    success: true,
    message: 'Account password set successfully. You can now sign in to the Employee Portal.',
  });
});
