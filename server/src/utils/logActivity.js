const Activity = require('../models/Activity');

/**
 * Records an immutable candidate activity timeline event.
 */
const logActivity = async ({ candidate, user = null, action, description, metadata = {} }) => {
  if (!candidate || !action || !description) return null;
  return Activity.create({ candidate, user, action, description, metadata });
};

module.exports = logActivity;
