const Notification = require('../models/Notification');
const User = require('../models/User');

/**
 * Sends an in-app notification to one or more active user IDs.
 */
const notifyUsers = async ({ userIds, message, type = 'general', relatedEntity, relatedEntityId }) => {
  const uniqueIds = [...new Set((Array.isArray(userIds) ? userIds : [userIds]).filter(Boolean).map(String))];
  if (uniqueIds.length === 0 || !message) return [];

  const docs = uniqueIds.map((user) => ({
    user,
    message,
    type,
    relatedEntity,
    relatedEntityId,
  }));

  return Notification.insertMany(docs);
};

/**
 * Sends an in-app notification to all active users matching the specified roles.
 */
const notifyRoles = async ({ roles, excludeUserId, message, type = 'general', relatedEntity, relatedEntityId }) => {
  const users = await User.find({ role: { $in: roles }, isActive: true }).select('_id');
  const targetIds = users
    .map((u) => String(u._id))
    .filter((id) => !excludeUserId || id !== String(excludeUserId));

  return notifyUsers({ userIds: targetIds, message, type, relatedEntity, relatedEntityId });
};

module.exports = { notifyUsers, notifyRoles };
