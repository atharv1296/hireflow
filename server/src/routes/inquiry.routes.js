const router = require('express').Router();
const { body, query } = require('express-validator');
const ctrl = require('../controllers/inquiry.controller');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/role');
const validate = require('../middleware/validate');
const { INQUIRY_STATUSES } = require('../models/ContactInquiry');
const { mongoIdParam, paginationQueryRules } = require('../utils/validators');

router.use(protect);
router.use(authorize('admin', 'hr'));

router.get(
  '/',
  [
    query('status').optional({ values: 'falsy' }).isIn(INQUIRY_STATUSES).withMessage(`Status must be one of: ${INQUIRY_STATUSES.join(', ')}`),
    query('q').optional().trim().isLength({ max: 120 }),
    ...paginationQueryRules(),
  ],
  validate,
  ctrl.getInquiries
);

router.patch(
  '/:id/status',
  [
    mongoIdParam('id', 'enquiry ID'),
    body('status').isIn(INQUIRY_STATUSES).withMessage(`Status must be one of: ${INQUIRY_STATUSES.join(', ')}`),
  ],
  validate,
  ctrl.updateInquiryStatus
);

module.exports = router;
