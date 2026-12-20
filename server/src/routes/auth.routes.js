const router = require('express').Router();
const { body } = require('express-validator');
const {
  acceptInvite,
  changePassword,
  forgotPassword,
  login,
  logout,
  me,
  resetPassword,
  updateProfile,
} = require('../controllers/auth.controller');
const { protect } = require('../middleware/auth');
const { createRateLimiter } = require('../middleware/rateLimit');
const validate = require('../middleware/validate');
const {
  emailRule,
  personNameRule,
  phoneRule,
  validateHttpUrl,
  validatePasswordStrength,
} = require('../utils/validators');

const resetLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 12,
  message: 'Too many password reset requests. Please wait before trying again.',
});

router.post(
  '/login',
  [
    emailRule('email'),
    body('password').notEmpty().withMessage('Password is required'),
  ],
  validate,
  login
);

router.post(
  '/forgot-password',
  resetLimiter,
  [emailRule('email')],
  validate,
  forgotPassword
);

router.post(
  '/reset-password',
  resetLimiter,
  [
    body('token').trim().notEmpty().withMessage('Reset token is required'),
    body('newPassword').custom((val) => {
      const strength = validatePasswordStrength(val, 'New password');
      if (!strength.valid) throw new Error(strength.error);
      return true;
    }),
    body('confirmPassword')
      .notEmpty()
      .withMessage('Please confirm your new password')
      .custom((val, { req }) => {
        if (val !== req.body.newPassword) {
          throw new Error('Confirm password must match the new password');
        }
        return true;
      }),
  ],
  validate,
  resetPassword
);

router.post(
  '/accept-invite',
  resetLimiter,
  [
    body('token').trim().notEmpty().withMessage('Invitation token is required'),
    body('password').custom((val) => {
      const strength = validatePasswordStrength(val, 'Password');
      if (!strength.valid) throw new Error(strength.error);
      return true;
    }),
    body('confirmPassword')
      .notEmpty()
      .withMessage('Please confirm your password')
      .custom((val, { req }) => {
        if (val !== req.body.password) {
          throw new Error('Confirm password must match password');
        }
        return true;
      }),
  ],
  validate,
  acceptInvite
);

router.post('/logout', protect, logout);
router.get('/me', protect, me);

router.put(
  '/me',
  protect,
  [
    personNameRule('name', { min: 2, max: 80, optional: true }),
    body('department').optional().trim().isLength({ max: 80 }).withMessage('Department cannot exceed 80 characters'),
    phoneRule('phone', { required: false }),
    body('profileImage')
      .optional({ values: 'falsy' })
      .trim()
      .isLength({ max: 500 })
      .withMessage('Profile image URL cannot exceed 500 characters')
      .custom((v) => {
        const res = validateHttpUrl(v);
        if (!res.valid) throw new Error(res.error);
        return true;
      }),
  ],
  validate,
  updateProfile
);

router.put(
  '/password',
  protect,
  [
    body('currentPassword').notEmpty().withMessage('Current password is required'),
    body('newPassword').custom((val, { req }) => {
      const strength = validatePasswordStrength(val, 'New password');
      if (!strength.valid) throw new Error(strength.error);
      if (val === req.body.currentPassword) {
        throw new Error('New password must be different from your current password');
      }
      return true;
    }),
    body('confirmPassword')
      .notEmpty()
      .withMessage('Please confirm your new password')
      .custom((val, { req }) => {
        if (val !== req.body.newPassword) {
          throw new Error('Confirm password must match the new password');
        }
        return true;
      }),
  ],
  validate,
  changePassword
);

module.exports = router;
