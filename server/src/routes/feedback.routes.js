const router = require('express').Router();
const { body, query } = require('express-validator');
const ctrl = require('../controllers/feedback.controller');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/role');
const validate = require('../middleware/validate');
const { RECOMMENDATIONS } = require('../models/Feedback');
const { mongoIdParam } = require('../utils/validators');

router.use(protect);

router.get(
  '/compare',
  authorize('admin', 'hr', 'manager'),
  [query('job').optional({ values: 'falsy' }).isMongoId().withMessage('Invalid job ID filter')],
  validate,
  ctrl.compareEvaluations
);

router.put(
  '/:id',
  [
    mongoIdParam('id', 'feedback ID'),
    body('ratings.technical').optional().isFloat({ min: 1, max: 5 }).withMessage('Technical rating must be between 1 and 5').toFloat(),
    body('ratings.communication').optional().isFloat({ min: 1, max: 5 }).withMessage('Communication rating must be between 1 and 5').toFloat(),
    body('ratings.problemSolving').optional().isFloat({ min: 1, max: 5 }).withMessage('Problem-solving rating must be between 1 and 5').toFloat(),
    body('ratings.cultureFit').optional().isFloat({ min: 1, max: 5 }).withMessage('Culture-fit rating must be between 1 and 5').toFloat(),
    body('recommendation').optional().isIn(RECOMMENDATIONS).withMessage(`Recommendation must be one of: ${RECOMMENDATIONS.join(', ')}`),
    body('strengths').optional().trim().isLength({ max: 2000 }).withMessage('Strengths cannot exceed 2000 characters'),
    body('weaknesses').optional().trim().isLength({ max: 2000 }).withMessage('Weaknesses cannot exceed 2000 characters'),
    body('comments').optional().trim().isLength({ max: 3000 }).withMessage('Comments cannot exceed 3000 characters'),
  ],
  validate,
  ctrl.updateFeedback
);

module.exports = router;
