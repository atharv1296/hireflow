const router = require('express').Router();
const { body, query } = require('express-validator');
const ctrl = require('../controllers/job.controller');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/role');
const validate = require('../middleware/validate');
const { JOB_TYPES, JOB_STATUSES } = require('../models/Job');
const { collapseSpaces, mongoIdParam, paginationQueryRules } = require('../utils/validators');

const jobRules = (required) => {
  const opt = (chain) => (required ? chain : chain.optional());
  return [
    opt(
      body('title')
        .customSanitizer((v) => (typeof v === 'string' ? collapseSpaces(v) : v))
        .notEmpty()
        .withMessage('Job title is required')
        .isLength({ min: 2, max: 120 })
        .withMessage('Job title must be between 2 and 120 characters')
        .matches(/[A-Za-z]/)
        .withMessage('Job title must include alphabetic characters')
    ),
    opt(
      body('department')
        .customSanitizer((v) => (typeof v === 'string' ? collapseSpaces(v) : v))
        .notEmpty()
        .withMessage('Department is required')
        .isLength({ min: 2, max: 80 })
        .withMessage('Department must be between 2 and 80 characters')
    ),
    opt(
      body('location')
        .customSanitizer((v) => (typeof v === 'string' ? collapseSpaces(v) : v))
        .notEmpty()
        .withMessage('Location is required')
        .isLength({ min: 2, max: 120 })
        .withMessage('Location must be between 2 and 120 characters')
    ),
    body('description')
      .optional()
      .isString()
      .withMessage('Description must be a string')
      .trim()
      .isLength({ max: 5000 })
      .withMessage('Description cannot exceed 5000 characters')
      .custom((v) => {
        if (v && v.length < 10) {
          throw new Error('Job description must be at least 10 characters when provided');
        }
        return true;
      }),
    body('type').optional().isIn(JOB_TYPES).withMessage(`Type must be one of: ${JOB_TYPES.join(', ')}`),
    body('status').optional().isIn(JOB_STATUSES).withMessage(`Status must be one of: ${JOB_STATUSES.join(', ')}`),
    body('skills')
      .optional()
      .isArray({ max: 30 })
      .withMessage('Skills must be an array of at most 30 items'),
    body('openings')
      .optional()
      .isInt({ min: 1, max: 1000 })
      .withMessage('Openings must be a whole number between 1 and 1000')
      .toInt(),
    body('experienceMin')
      .optional({ values: 'falsy' })
      .isFloat({ min: 0, max: 60 })
      .withMessage('Minimum experience must be between 0 and 60 years')
      .toFloat(),
    body('experienceMax')
      .optional({ values: 'falsy' })
      .isFloat({ min: 0, max: 60 })
      .withMessage('Maximum experience must be between 0 and 60 years')
      .toFloat(),
    body('salaryMin')
      .optional({ values: 'falsy' })
      .isFloat({ min: 0, max: 1000000000 })
      .withMessage('Minimum salary must be a valid non-negative number')
      .toFloat(),
    body('salaryMax')
      .optional({ values: 'falsy' })
      .isFloat({ min: 0, max: 1000000000 })
      .withMessage('Maximum salary must be a valid non-negative number')
      .toFloat(),
  ];
};

router.use(protect);

router.get(
  '/',
  [
    query('status').optional({ values: 'falsy' }).isIn(JOB_STATUSES).withMessage(`Status must be one of: ${JOB_STATUSES.join(', ')}`),
    query('type').optional({ values: 'falsy' }).isIn(JOB_TYPES).withMessage(`Type must be one of: ${JOB_TYPES.join(', ')}`),
    query('department').optional().trim().isLength({ max: 80 }),
    query('location').optional().trim().isLength({ max: 120 }),
    query('q').optional().trim().isLength({ max: 120 }),
    ...paginationQueryRules(),
  ],
  validate,
  ctrl.getJobs
);

router.get('/:id', [mongoIdParam('id', 'job ID')], validate, ctrl.getJob);

router.get(
  '/:id/candidates/ranked',
  authorize('admin', 'hr', 'manager'),
  [mongoIdParam('id', 'job ID')],
  validate,
  ctrl.getRankedCandidates
);

router.post('/', authorize('admin', 'hr', 'manager'), jobRules(true), validate, ctrl.createJob);

router.put(
  '/:id',
  authorize('admin', 'hr', 'manager'),
  [mongoIdParam('id', 'job ID'), ...jobRules(false)],
  validate,
  ctrl.updateJob
);

router.patch(
  '/:id/status',
  authorize('admin', 'hr'),
  [
    mongoIdParam('id', 'job ID'),
    body('status').isIn(JOB_STATUSES).withMessage(`Status must be one of: ${JOB_STATUSES.join(', ')}`),
  ],
  validate,
  ctrl.setJobStatus
);

router.delete('/:id', authorize('admin', 'hr'), [mongoIdParam('id', 'job ID')], validate, ctrl.deleteJob);

module.exports = router;
