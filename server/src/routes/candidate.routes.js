const router = require('express').Router();
const { body, query } = require('express-validator');
const ctrl = require('../controllers/candidate.controller');
const feedbackCtrl = require('../controllers/feedback.controller');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/role');
const validate = require('../middleware/validate');
const { uploadResume } = require('../middleware/upload');
const { CANDIDATE_STAGES, APPLICATION_SOURCES } = require('../models/Candidate');
const {
  collapseSpaces,
  emailRule,
  mongoIdParam,
  paginationQueryRules,
  personNameRule,
  phoneRule,
  validateNoticePeriod,
} = require('../utils/validators');

const candidateRules = (required) => {
  const opt = (chain) => (required ? chain : chain.optional());
  return [
    personNameRule('name', { min: 2, max: 100, optional: !required }),
    emailRule('email', { optional: !required }),
    phoneRule('phone', { required }),
    ...(required ? [body('job').isMongoId().withMessage('A valid job ID is required')] : []),
    body('experience')
      .optional({ values: 'falsy' })
      .isFloat({ min: 0, max: 60 })
      .withMessage('Experience must be between 0 and 60 years')
      .toFloat(),
    body('currentSalary')
      .optional({ values: 'falsy' })
      .isFloat({ min: 0, max: 1000000000 })
      .withMessage('Current salary must be a valid non-negative number')
      .toFloat(),
    body('expectedSalary')
      .optional({ values: 'falsy' })
      .isFloat({ min: 0, max: 1000000000 })
      .withMessage('Expected salary must be a valid non-negative number')
      .toFloat(),
    body('source').optional().isIn(APPLICATION_SOURCES).withMessage(`Source must be one of: ${APPLICATION_SOURCES.join(', ')}`),
    body('education').optional().trim().isLength({ max: 500 }).withMessage('Education cannot exceed 500 characters'),
    body('currentCompany').optional().trim().isLength({ max: 120 }).withMessage('Current company cannot exceed 120 characters'),
    body('noticePeriod')
      .optional({ values: 'falsy' })
      .customSanitizer((v) => {
        const res = validateNoticePeriod(v, { required: false });
        return res.valid ? res.value : v;
      })
      .custom((v) => {
        const res = validateNoticePeriod(v, { required: false });
        if (!res.valid) throw new Error(res.error);
        return true;
      }),
    body('coverNote').optional().trim().isLength({ max: 2000 }).withMessage('Cover note cannot exceed 2000 characters'),
  ];
};

router.use(protect);

router.get(
  '/',
  [
    query('job').optional({ values: 'falsy' }).isMongoId().withMessage('Invalid job ID filter'),
    query('stage').optional({ values: 'falsy' }).isIn(CANDIDATE_STAGES).withMessage(`Stage must be one of: ${CANDIDATE_STAGES.join(', ')}`),
    query('source').optional({ values: 'falsy' }).isIn(APPLICATION_SOURCES).withMessage(`Source must be one of: ${APPLICATION_SOURCES.join(', ')}`),
    query('minExperience').optional({ values: 'falsy' }).isFloat({ min: 0, max: 60 }).withMessage('minExperience must be between 0 and 60'),
    query('maxExperience').optional({ values: 'falsy' }).isFloat({ min: 0, max: 60 }).withMessage('maxExperience must be between 0 and 60'),
    query('minScore').optional({ values: 'falsy' }).isFloat({ min: 1, max: 5 }).withMessage('minScore must be between 1 and 5'),
    query('inTalentPool').optional({ values: 'falsy' }).isIn(['true', 'false']).withMessage('inTalentPool must be true or false'),
    query('dateFrom').optional({ values: 'falsy' }).isISO8601().withMessage('Invalid dateFrom filter'),
    query('dateTo').optional({ values: 'falsy' }).isISO8601().withMessage('Invalid dateTo filter'),
    query('q').optional().trim().isLength({ max: 120 }),
    ...paginationQueryRules(),
  ],
  validate,
  ctrl.getCandidates
);

router.get('/compare', authorize('admin', 'hr', 'manager'), ctrl.compareCandidates);
router.get('/export', authorize('admin', 'hr'), ctrl.exportCandidates);

router.post(
  '/parse-resume',
  authorize('admin', 'hr'),
  uploadResume.single('resume'),
  [
    body().custom((val, { req }) => {
      if (!req.file) throw new Error('Resume PDF file is required');
      return true;
    }),
  ],
  validate,
  ctrl.parseResume
);

router.post(
  '/bulk-reject',
  authorize('admin', 'hr'),
  [
    body('candidateIds').isArray({ min: 1, max: 100 }).withMessage('Select between 1 and 100 candidates'),
    body('candidateIds.*').isMongoId().withMessage('Invalid candidate ID in list'),
    body('rejectionReason')
      .customSanitizer((v) => (typeof v === 'string' ? collapseSpaces(v) : v))
      .notEmpty()
      .withMessage('Rejection reason is required')
      .isLength({ min: 3, max: 500 })
      .withMessage('Rejection reason must be between 3 and 500 characters'),
  ],
  validate,
  ctrl.bulkReject
);

router.post(
  '/',
  authorize('admin', 'hr'),
  uploadResume.single('resume'),
  candidateRules(true),
  validate,
  ctrl.createCandidate
);

router.get('/:id', [mongoIdParam('id', 'candidate ID')], validate, ctrl.getCandidate);
router.get('/:id/resume', [mongoIdParam('id', 'candidate ID')], validate, ctrl.downloadResume);

router.put(
  '/:id',
  authorize('admin', 'hr'),
  uploadResume.single('resume'),
  [mongoIdParam('id', 'candidate ID'), ...candidateRules(false)],
  validate,
  ctrl.updateCandidate
);

router.patch(
  '/:id/stage',
  authorize('admin', 'hr'),
  [
    mongoIdParam('id', 'candidate ID'),
    body('stage').isIn(CANDIDATE_STAGES).withMessage(`Stage must be one of: ${CANDIDATE_STAGES.join(', ')}`),
    body('rejectionReason')
      .optional()
      .trim()
      .isLength({ max: 500 })
      .withMessage('Rejection reason cannot exceed 500 characters')
      .custom((val, { req }) => {
        if (req.body.stage === 'Rejected' && (!val || val.trim().length < 3)) {
          throw new Error('Rejection reason must be at least 3 characters when rejecting a candidate');
        }
        return true;
      }),
  ],
  validate,
  ctrl.updateCandidateStage
);

router.post(
  '/:id/notes',
  [
    mongoIdParam('id', 'candidate ID'),
    body('content')
      .trim()
      .notEmpty()
      .withMessage('Note content is required')
      .isLength({ min: 2, max: 2000 })
      .withMessage('Note must be between 2 and 2000 characters'),
  ],
  validate,
  ctrl.addNote
);

router.get(
  '/:id/feedback',
  [mongoIdParam('id', 'candidate ID')],
  validate,
  (req, res, next) => feedbackCtrl.getCandidateFeedback(req, res, next)
);

router.delete('/:id', authorize('admin', 'hr'), [mongoIdParam('id', 'candidate ID')], validate, ctrl.deleteCandidate);

module.exports = router;
