require('dotenv').config();
const app = require('./app');
const connectDB = require('./config/db');
const { startEmailRetryWorker } = require('./services/emailService');

const PORT = process.env.PORT || 5000;

(async () => {
  try {
    if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is not defined');
    await connectDB();
    startEmailRetryWorker();
    app.listen(PORT, () => console.log(`HireFlow API running on http://localhost:${PORT}`));
  } catch (err) {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  }
})();
