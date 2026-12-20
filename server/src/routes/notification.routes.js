const router = require('express').Router();
const { query } = require('express-validator');
const ctrl = require('../controllers/notification.controller');
const { protect } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { mongoIdParam, paginationQueryRules } = require('../utils/validators');

router.use(protect);

router.get(
  '/',
  [
    query('unreadOnly').optional({ values: 'falsy' }).isIn(['true', 'false']).withMessage('unreadOnly must be true or false'),
    ...paginationQueryRules(),
  ],
  validate,
  ctrl.getNotifications
);
router.patch('/read-all', ctrl.markAllAsRead);
router.patch('/:id/read', [mongoIdParam('id', 'notification ID')], validate, ctrl.markAsRead);

module.exports = router;
