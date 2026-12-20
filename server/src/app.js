const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();
app.set('trust proxy', 1);

const allowedOrigins = [
  ...(process.env.CLIENT_URL || 'http://localhost:5173,http://127.0.0.1:5173').split(','),
  ...(process.env.CORS_ORIGINS || '').split(','),
  process.env.RENDER_EXTERNAL_URL || '',
]
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
      return callback(null, false);
    },
  })
);
app.use(express.json({ limit: '1mb' }));
if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));

app.get('/api/health', (req, res) => res.json({ success: true, status: 'ok' }));

app.use('/api/public', require('./routes/public.routes'));
app.use('/api/auth', require('./routes/auth.routes'));
app.use('/api/users', require('./routes/user.routes'));
app.use('/api/jobs', require('./routes/job.routes'));
app.use('/api/candidates', require('./routes/candidate.routes'));
app.use('/api/interviews', require('./routes/interview.routes'));
app.use('/api/feedback', require('./routes/feedback.routes'));
app.use('/api/offers', require('./routes/offer.routes'));
app.use('/api/dashboard', require('./routes/dashboard.routes'));
app.use('/api/notifications', require('./routes/notification.routes'));
app.use('/api/audit-logs', require('./routes/audit.routes'));
app.use('/api/inquiries', require('./routes/inquiry.routes'));
app.use('/api/emails', require('./routes/email.routes'));

const clientDistPath = path.resolve(__dirname, '../../client/dist');
const clientIndexHtml = path.join(clientDistPath, 'index.html');
if (process.env.NODE_ENV !== 'test' && fs.existsSync(clientIndexHtml)) {
  app.use(express.static(clientDistPath));
  app.get('*', (req, res, next) => {
    if (req.path === '/api' || req.path.startsWith('/api/')) return next();
    return res.sendFile(clientIndexHtml);
  });
}

app.use(notFound);
app.use(errorHandler);

module.exports = app;
