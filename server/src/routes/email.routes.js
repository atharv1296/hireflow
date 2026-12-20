const router = require('express').Router();
const { query } = require('express-validator');
const ctrl = require('../controllers/email.controller');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/role');
const validate = require('../middleware/validate');
const { EMAIL_EVENT_TYPES, EMAIL_STATUSES } = require('../models/EmailLog');
const { mongoIdParam, paginationQueryRules } = require('../utils/validators');

router.use(protect);
router.use(authorize('admin'));

router.get('/stats', ctrl.getEmailStats);

router.get(
  '/',
  [
    query('status').optional({ values: 'falsy' }).isIn(EMAIL_STATUSES).withMessage('Invalid status filter'),
    query('eventType').optional({ values: 'falsy' }).isIn(EMAIL_EVENT_TYPES).withMessage('Invalid eventType filter'),
    query('candidate').optional({ values: 'falsy' }).isMongoId().withMessage('Invalid candidate filter'),
    query('q').optional().trim().isLength({ max: 120 }),
    ...paginationQueryRules(),
  ],
  validate,
  ctrl.getEmailLogs
);

router.post('/retry-failed', ctrl.retryAllFailed);
router.get('/:id', [mongoIdParam('id', 'email log ID')], validate, ctrl.getEmailLog);
router.post('/:id/retry', [mongoIdParam('id', 'email log ID')], validate, ctrl.retryEmail);

module.exports = router;
