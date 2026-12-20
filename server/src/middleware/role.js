const ApiError = require('../utils/apiError');

// Usage: router.post('/', protect, authorize('admin', 'hr'), handler)
const authorize =
  (...roles) =>
  (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new ApiError(403, 'You do not have permission to perform this action.'));
    }
    next();
  };

module.exports = { authorize };
