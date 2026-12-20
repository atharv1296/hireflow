const User = require('../models/User');

/**
 * Ensures an initial admin account exists without overwriting existing admins.
 */
const ensureSeedAdmin = async ({ onlyIfNoAdmins = false } = {}) => {
  const email = (process.env.SEED_ADMIN_EMAIL || 'admin@hireflow.com').trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD || 'Admin@123';
  const name = (process.env.SEED_ADMIN_NAME || 'Admin').trim();

  if (!email || !password) return null;

  if (onlyIfNoAdmins && (await User.exists({ role: 'admin' }))) {
    return null;
  }

  const existing = await User.findOne({ email });
  if (existing) {
    return { created: false, email };
  }

  await User.create({ name, email, password, role: 'admin' });
  return { created: true, email };
};

module.exports = ensureSeedAdmin;
