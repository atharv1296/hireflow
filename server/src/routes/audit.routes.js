const router = require('express').Router();
const { query } = require('express-validator');
const ctrl = require('../controllers/audit.controller');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/role');
const validate = require('../middleware/validate');
const { AUDIT_ENTITY_TYPES } = require('../models/AuditLog');
const { mongoIdParam, paginationQueryRules } = require('../utils/validators');

router.use(protect);
router.use(authorize('admin'));

router.get(
  '/',
  [
    query('entityType').optional({ values: 'falsy' }).isIn(AUDIT_ENTITY_TYPES).withMessage('Invalid entityType filter'),
    query('actor').optional({ values: 'falsy' }).isMongoId().withMessage('Invalid actor ID filter'),
    query('dateFrom').optional({ values: 'falsy' }).isISO8601().withMessage('Invalid dateFrom filter'),
    query('dateTo').optional({ values: 'falsy' }).isISO8601().withMessage('Invalid dateTo filter'),
    query('q').optional().trim().isLength({ max: 120 }),
    ...paginationQueryRules(),
  ],
  validate,
  ctrl.getAuditLogs
);
router.get('/:id', [mongoIdParam('id', 'audit log ID')], validate, ctrl.getAuditLog);

module.exports = router;
