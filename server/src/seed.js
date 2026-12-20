// Creates the first admin account: `npm run seed`
require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const ensureSeedAdmin = require('./utils/seedAdmin');

(async () => {
  try {
    await connectDB();
    const res = await ensureSeedAdmin();
    if (res?.created) {
      console.log(`Admin created: ${res.email}`);
    } else if (res?.email) {
      console.log(`Admin already exists: ${res.email}`);
    }
  } catch (err) {
    console.error('Seed failed:', err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
