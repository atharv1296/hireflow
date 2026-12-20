const router = require('express').Router();
const { body, query } = require('express-validator');
const ctrl = require('../controllers/user.controller');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/role');
const validate = require('../middleware/validate');
const { ROLES } = require('../models/User');
const {
  emailRule,
  mongoIdParam,
  paginationQueryRules,
  personNameRule,
  phoneRule,
  validateHttpUrl,
  validatePasswordStrength,
} = require('../utils/validators');

router.use(protect);

// Managers need the list to pick interviewers; only admin/HR can change users.
router.get(
  '/',
  authorize('admin', 'hr', 'manager'),
  [
    query('role').optional({ values: 'falsy' }).isIn(ROLES).withMessage(`Role must be one of: ${ROLES.join(', ')}`),
    query('isActive').optional({ values: 'falsy' }).isIn(['true', 'false']).withMessage('isActive filter must be true or false'),
    query('department').optional().trim().isLength({ max: 80 }),
    query('q').optional().trim().isLength({ max: 120 }),
    ...paginationQueryRules(),
  ],
  validate,
  ctrl.getUsers
);

router.post(
  '/',
  authorize('admin', 'hr'),
  [
    personNameRule('name', { min: 2, max: 80 }),
    emailRule('email'),
    body('sendInvite').optional().isBoolean().toBoolean(),
    body('password').custom((val, { req }) => {
      const isInvite = req.body.sendInvite === true || req.body.sendInvite === 'true';
      if (isInvite && !val) return true;
      if (!val && !isInvite) {
        throw new Error('Password is required when not sending an invitation link');
      }
      const check = validatePasswordStrength(val, 'Password');
      if (!check.valid) throw new Error(check.error);
      return true;
    }),
    body('confirmPassword').custom((val, { req }) => {
      const isInvite = req.body.sendInvite === true || req.body.sendInvite === 'true';
      if (isInvite && !req.body.password) return true;
      if (!val) throw new Error('Confirm password is required');
      if (val !== req.body.password) {
        throw new Error('Confirm password must match password');
      }
      return true;
    }),
    body('role').isIn(ROLES).withMessage(`Role must be one of: ${ROLES.join(', ')}`),
    body('department').optional().trim().isLength({ max: 80 }).withMessage('Department cannot exceed 80 characters'),
    phoneRule('phone', { required: false }),
    body('profileImage')
      .optional({ values: 'falsy' })
      .trim()
      .isLength({ max: 500 })
      .custom((v) => {
        const res = validateHttpUrl(v);
        if (!res.valid) throw new Error(res.error);
        return true;
      }),
  ],
  validate,
  ctrl.createUser
);

router.post(
  '/:id/resend-invite',
  authorize('admin', 'hr'),
  [mongoIdParam('id', 'user ID')],
  validate,
  ctrl.resendUserInvite
);

router.put(
  '/:id',
  authorize('admin', 'hr'),
  [
    mongoIdParam('id', 'user ID'),
    personNameRule('name', { min: 2, max: 80, optional: true }),
    emailRule('email', { optional: true }),
    body('role').optional().isIn(ROLES).withMessage(`Role must be one of: ${ROLES.join(', ')}`),
    body('department').optional().trim().isLength({ max: 80 }).withMessage('Department cannot exceed 80 characters'),
    phoneRule('phone', { required: false }),
    body('profileImage')
      .optional({ values: 'falsy' })
      .trim()
      .isLength({ max: 500 })
      .custom((v) => {
        const res = validateHttpUrl(v);
        if (!res.valid) throw new Error(res.error);
        return true;
      }),
  ],
  validate,
  ctrl.updateUser
);

router.patch(
  '/:id/status',
  authorize('admin', 'hr'),
  [
    mongoIdParam('id', 'user ID'),
    body('isActive').isBoolean().withMessage('isActive must be true or false').toBoolean(),
  ],
  validate,
  ctrl.setUserStatus
);

module.exports = router;
