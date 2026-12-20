// Creates the first admin account: `npm run seed`
require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const User = require('./models/User');

(async () => {
  try {
    await connectDB();
    const email = (process.env.SEED_ADMIN_EMAIL || 'admin@hireflow.com').toLowerCase();

    if (await User.findOne({ email })) {
      console.log(`Admin already exists: ${email}`);
    } else {
      await User.create({
        name: process.env.SEED_ADMIN_NAME || 'Admin',
        email,
        password: process.env.SEED_ADMIN_PASSWORD || 'Admin@123',
        role: 'admin',
      });
      console.log(`Admin created: ${email}`);
    }
  } catch (err) {
    console.error('Seed failed:', err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
