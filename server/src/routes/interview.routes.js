const router = require('express').Router();
const { body, query } = require('express-validator');
const ctrl = require('../controllers/interview.controller');
const feedbackCtrl = require('../controllers/feedback.controller');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/role');
const validate = require('../middleware/validate');
const { INTERVIEW_ROUNDS, INTERVIEW_MODES, INTERVIEW_STATUSES } = require('../models/Interview');
const { RECOMMENDATIONS } = require('../models/Feedback');
const { mongoIdParam, paginationQueryRules, validateHttpUrl } = require('../utils/validators');

router.use(protect);

router.get(
  '/',
  [
    query('interviewer').optional({ values: 'falsy' }).isMongoId().withMessage('Invalid interviewer ID filter'),
    query('candidate').optional({ values: 'falsy' }).isMongoId().withMessage('Invalid candidate ID filter'),
    query('job').optional({ values: 'falsy' }).isMongoId().withMessage('Invalid job ID filter'),
    query('status').optional({ values: 'falsy' }).isIn(INTERVIEW_STATUSES).withMessage('Invalid status filter'),
    query('round').optional({ values: 'falsy' }).isIn(INTERVIEW_ROUNDS).withMessage('Invalid round filter'),
    query('mode').optional({ values: 'falsy' }).isIn(INTERVIEW_MODES).withMessage('Invalid mode filter'),
    query('date').optional({ values: 'falsy' }).isISO8601().withMessage('Invalid date filter'),
    query('dateFrom').optional({ values: 'falsy' }).isISO8601().withMessage('Invalid dateFrom filter'),
    query('dateTo').optional({ values: 'falsy' }).isISO8601().withMessage('Invalid dateTo filter'),
    ...paginationQueryRules(),
  ],
  validate,
  ctrl.getInterviews
);

router.get(
  '/availability',
  authorize('admin', 'hr'),
  [
    query('interviewer').isMongoId().withMessage('A valid interviewer ID is required'),
    query('date').matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('Valid date in YYYY-MM-DD format is required'),
    query('duration').optional({ values: 'falsy' }).isInt({ min: 15, max: 240 }).withMessage('Duration must be between 15 and 240 minutes'),
  ],
  validate,
  ctrl.getAvailability
);

router.get('/:id', [mongoIdParam('id', 'interview ID')], validate, ctrl.getInterview);

router.post(
  '/',
  authorize('admin', 'hr'),
  [
    body('candidate').isMongoId().withMessage('A valid candidate ID is required'),
    body('job').optional({ values: 'falsy' }).isMongoId().withMessage('Invalid job ID'),
    body('interviewer').isMongoId().withMessage('A valid interviewer ID is required'),
    body('round').isIn(INTERVIEW_ROUNDS).withMessage(`Round must be one of: ${INTERVIEW_ROUNDS.join(', ')}`),
    body('mode').isIn(INTERVIEW_MODES).withMessage(`Mode must be one of: ${INTERVIEW_MODES.join(', ')}`),
    body('startTime').isISO8601().withMessage('Valid start time is required'),
    body('endTime').isISO8601().withMessage('Valid end time is required'),
    body('meetingLink')
      .optional({ values: 'falsy' })
      .trim()
      .isLength({ max: 500 })
      .withMessage('Meeting link cannot exceed 500 characters')
      .custom((v) => {
        const res = validateHttpUrl(v);
        if (!res.valid) throw new Error(res.error);
        return true;
      }),
    body('location').optional().trim().isLength({ max: 300 }).withMessage('Location cannot exceed 300 characters'),
    body('notes').optional().trim().isLength({ max: 2000 }).withMessage('Notes cannot exceed 2000 characters'),
  ],
  validate,
  ctrl.scheduleInterview
);

router.put(
  '/:id',
  authorize('admin', 'hr'),
  [
    mongoIdParam('id', 'interview ID'),
    body('interviewer').optional().isMongoId().withMessage('Invalid interviewer ID'),
    body('round').optional().isIn(INTERVIEW_ROUNDS).withMessage(`Round must be one of: ${INTERVIEW_ROUNDS.join(', ')}`),
    body('mode').optional().isIn(INTERVIEW_MODES).withMessage(`Mode must be one of: ${INTERVIEW_MODES.join(', ')}`),
    body('startTime').optional().isISO8601().withMessage('Invalid start time'),
    body('endTime').optional().isISO8601().withMessage('Invalid end time'),
    body('meetingLink')
      .optional({ values: 'falsy' })
      .trim()
      .isLength({ max: 500 })
      .withMessage('Meeting link cannot exceed 500 characters')
      .custom((v) => {
        const res = validateHttpUrl(v);
        if (!res.valid) throw new Error(res.error);
        return true;
      }),
    body('location').optional().trim().isLength({ max: 300 }).withMessage('Location cannot exceed 300 characters'),
    body('notes').optional().trim().isLength({ max: 2000 }).withMessage('Notes cannot exceed 2000 characters'),
  ],
  validate,
  ctrl.rescheduleInterview
);

router.patch('/:id/cancel', authorize('admin', 'hr'), [mongoIdParam('id', 'interview ID')], validate, ctrl.cancelInterview);
router.patch(
  '/:id/complete',
  authorize('admin', 'hr', 'interviewer', 'manager'),
  [mongoIdParam('id', 'interview ID')],
  validate,
  ctrl.completeInterview
);

router.post(
  '/:id/feedback',
  [
    mongoIdParam('id', 'interview ID'),
    body('ratings.technical').isFloat({ min: 1, max: 5 }).withMessage('Technical rating must be between 1 and 5').toFloat(),
    body('ratings.communication').isFloat({ min: 1, max: 5 }).withMessage('Communication rating must be between 1 and 5').toFloat(),
    body('ratings.problemSolving').isFloat({ min: 1, max: 5 }).withMessage('Problem-solving rating must be between 1 and 5').toFloat(),
    body('ratings.cultureFit').isFloat({ min: 1, max: 5 }).withMessage('Culture-fit rating must be between 1 and 5').toFloat(),
    body('recommendation').isIn(RECOMMENDATIONS).withMessage(`Recommendation must be one of: ${RECOMMENDATIONS.join(', ')}`),
    body('strengths').optional().trim().isLength({ max: 2000 }).withMessage('Strengths cannot exceed 2000 characters'),
    body('weaknesses').optional().trim().isLength({ max: 2000 }).withMessage('Weaknesses cannot exceed 2000 characters'),
    body('comments').optional().trim().isLength({ max: 3000 }).withMessage('Comments cannot exceed 3000 characters'),
  ],
  validate,
  feedbackCtrl.submitFeedback
);

module.exports = router;
