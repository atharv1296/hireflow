const { validationResult } = require('express-validator');
const ApiError = require('../utils/apiError');
const { removeUploadedFile } = require('./upload');

// Place after a list of express-validator rules.
const validate = async (req, res, next) => {
  const result = validationResult(req);
  if (result.isEmpty()) return next();

  if (req.file) {
    await removeUploadedFile(req.file);
  }
  const details = result.array().map((e) => ({ field: e.path, message: e.msg }));
  next(new ApiError(400, 'Validation failed', details));
};

module.exports = validate;
