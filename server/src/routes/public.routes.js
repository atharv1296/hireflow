const router = require('express').Router();
const { body, query } = require('express-validator');
const ctrl = require('../controllers/public.controller');
const inquiryCtrl = require('../controllers/inquiry.controller');
const validate = require('../middleware/validate');
const { uploadResume } = require('../middleware/upload');
const { createRateLimiter } = require('../middleware/rateLimit');
const { JOB_TYPES } = require('../models/Job');
const {
  OBJECT_ID_RE,
  collapseSpaces,
  emailRule,
  mongoIdParam,
  paginationQueryRules,
  personNameRule,
  phoneRule,
  validateNoticePeriod,
} = require('../utils/validators');

const verifyLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 25,
  message: 'Too many verification attempts. Please try again later.',
});

const resendLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 8,
  message: 'Too many verification email requests. Please try again later.',
});

const offerViewLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: 'Too many offer view requests. Please wait before trying again.',
});

router.get(
  '/jobs',
  [
    query('type').optional({ values: 'falsy' }).isIn(JOB_TYPES).withMessage(`Type must be one of: ${JOB_TYPES.join(', ')}`),
    query('department').optional().trim().isLength({ max: 80 }),
    query('location').optional().trim().isLength({ max: 120 }),
    query('q').optional().trim().isLength({ max: 120 }),
    ...paginationQueryRules(),
  ],
  validate,
  ctrl.getPublicJobs
);

router.get('/jobs/:id', [mongoIdParam('id', 'job ID')], validate, ctrl.getPublicJob);

router.get(
  '/verify-email',
  verifyLimiter,
  [query('token').trim().notEmpty().withMessage('Verification token is required')],
  validate,
  ctrl.verifyCandidateEmail
);

router.post(
  '/verify-email',
  verifyLimiter,
  [body('token').trim().notEmpty().withMessage('Verification token is required')],
  validate,
  ctrl.verifyCandidateEmail
);

router.post(
  '/resend-verification',
  resendLimiter,
  [
    emailRule('email'),
    body('applicationId').optional({ values: 'falsy' }).isMongoId().withMessage('Invalid application ID'),
    body('jobId').optional({ values: 'falsy' }).isMongoId().withMessage('Invalid job ID'),
    body('job').optional({ values: 'falsy' }).isMongoId().withMessage('Invalid job ID'),
  ],
  validate,
  ctrl.resendVerificationEmail
);

router.get(
  '/offers/:id',
  offerViewLimiter,
  [
    mongoIdParam('id', 'offer ID'),
    query('token').trim().notEmpty().withMessage('Offer access token is required'),
  ],
  validate,
  ctrl.getPublicOfferDocument
);

router.post('/email-webhook', ctrl.handleEmailWebhook);

router.post(
  '/parse-resume',
  uploadResume.single('resume'),
  [
    body().custom((val, { req }) => {
      if (!req.file) throw new Error('Resume PDF file is required');
      return true;
    }),
  ],
  validate,
  ctrl.parsePublicResume
);

router.post(
  '/contact',
  [
    personNameRule('name', { label: 'Full name', min: 2, max: 100 }),
    emailRule('email'),
    body('subject')
      .customSanitizer((v) => (typeof v === 'string' ? collapseSpaces(v) : v))
      .notEmpty()
      .withMessage('Subject is required')
      .isLength({ min: 3, max: 160 })
      .withMessage('Subject must be between 3 and 160 characters'),
    body('message')
      .trim()
      .notEmpty()
      .withMessage('Message is required')
      .isLength({ min: 10, max: 3000 })
      .withMessage('Message must be between 10 and 3000 characters'),
  ],
  validate,
  inquiryCtrl.submitPublicContact
);

router.post(
  '/apply',
  uploadResume.single('resume'),
  [
    body().custom((val, { req }) => {
      if (!req.file) {
        throw new Error('Resume PDF file is required');
      }
      const jobId = req.body.job || req.body.jobId;
      if (!jobId || !OBJECT_ID_RE.test(String(jobId))) {
        throw new Error('A valid job ID is required');
      }
      return true;
    }),
    personNameRule('name', { label: 'Full name', min: 2, max: 100 }),
    emailRule('email'),
    phoneRule('phone', { required: true }),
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
    body('education').optional().trim().isLength({ max: 500 }).withMessage('Education cannot exceed 500 characters'),
    body('coverNote').optional().trim().isLength({ max: 2000 }).withMessage('Cover note cannot exceed 2000 characters'),
  ],
  validate,
  ctrl.applyToJob
);

module.exports = router;
