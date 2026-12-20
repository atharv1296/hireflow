const router = require('express').Router();
const ctrl = require('../controllers/dashboard.controller');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/role');

router.use(protect);

router.get('/stats', ctrl.getStats);
router.get('/funnel', authorize('admin', 'hr', 'manager'), ctrl.getFunnel);
router.get('/sources', authorize('admin', 'hr', 'manager'), ctrl.getSources);
router.get('/interviews', ctrl.getInterviewStats);
router.get('/bottlenecks', authorize('admin', 'hr', 'manager'), ctrl.getBottlenecks);

module.exports = router;
