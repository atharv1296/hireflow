const router = require('express').Router();
const { body, query } = require('express-validator');
const ctrl = require('../controllers/offer.controller');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/role');
const validate = require('../middleware/validate');
const { OFFER_STATUSES } = require('../models/Offer');
const { mongoIdParam, paginationQueryRules, validateDateNotPast } = require('../utils/validators');

router.use(protect);
router.use(authorize('admin', 'hr'));

router.get(
  '/',
  [
    query('status').optional({ values: 'falsy' }).isIn(OFFER_STATUSES).withMessage(`Status must be one of: ${OFFER_STATUSES.join(', ')}`),
    query('job').optional({ values: 'falsy' }).isMongoId().withMessage('Invalid job ID filter'),
    query('candidate').optional({ values: 'falsy' }).isMongoId().withMessage('Invalid candidate ID filter'),
    query('q').optional().trim().isLength({ max: 120 }),
    ...paginationQueryRules(),
  ],
  validate,
  ctrl.getOffers
);

router.get('/:id', [mongoIdParam('id', 'offer ID')], validate, ctrl.getOffer);

router.post(
  '/',
  [
    body('candidate').isMongoId().withMessage('A valid candidate ID is required'),
    body('job').optional({ values: 'falsy' }).isMongoId().withMessage('Invalid job ID'),
    body('salary').isFloat({ min: 0, max: 1000000000 }).withMessage('Offered salary must be a valid non-negative number').toFloat(),
    body('joiningDate').custom((v) => {
      const check = validateDateNotPast(v, 'Joining date');
      if (!check.valid) throw new Error(check.error);
      return true;
    }),
    body('expiryDate').custom((v) => {
      const check = validateDateNotPast(v, 'Offer expiry date');
      if (!check.valid) throw new Error(check.error);
      return true;
    }),
    body('notes').optional().trim().isLength({ max: 2000 }).withMessage('Notes cannot exceed 2000 characters'),
    body('authorizeSalary').optional().isBoolean().toBoolean(),
  ],
  validate,
  ctrl.createOffer
);

router.put(
  '/:id',
  [
    mongoIdParam('id', 'offer ID'),
    body('salary').optional().isFloat({ min: 0, max: 1000000000 }).withMessage('Offered salary must be a valid non-negative number').toFloat(),
    body('joiningDate').optional().custom((v) => {
      const check = validateDateNotPast(v, 'Joining date');
      if (!check.valid) throw new Error(check.error);
      return true;
    }),
    body('expiryDate').optional().custom((v) => {
      const check = validateDateNotPast(v, 'Offer expiry date');
      if (!check.valid) throw new Error(check.error);
      return true;
    }),
    body('notes').optional().trim().isLength({ max: 2000 }).withMessage('Notes cannot exceed 2000 characters'),
    body('authorizeSalary').optional().isBoolean().toBoolean(),
  ],
  validate,
  ctrl.updateOffer
);

router.patch(
  '/:id/status',
  [
    mongoIdParam('id', 'offer ID'),
    body('status').isIn(OFFER_STATUSES).withMessage(`Status must be one of: ${OFFER_STATUSES.join(', ')}`),
  ],
  validate,
  ctrl.updateOfferStatus
);

module.exports = router;
