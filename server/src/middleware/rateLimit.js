const ApiError = require('../utils/apiError');

const stores = [];

/**
 * Lightweight in-memory sliding-window rate limiter keyed by client IP + route/entity.
 */
const createRateLimiter = ({
  windowMs = 15 * 60 * 1000,
  max = 20,
  message = 'Too many requests. Please wait a few minutes and try again.',
  keyGenerator = null,
} = {}) => {
  const hits = new Map();
  stores.push(hits);

  const timer = setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [key, timestamps] of hits.entries()) {
      const fresh = timestamps.filter((ts) => ts > cutoff);
      if (fresh.length === 0) hits.delete(key);
      else hits.set(key, fresh);
    }
  }, Math.min(windowMs, 5 * 60 * 1000));
  if (typeof timer.unref === 'function') timer.unref();

  return (req, res, next) => {
    const ip = req.headers['x-forwarded-for'] || req.ip || 'unknown';
    const key = keyGenerator ? keyGenerator(req, ip) : `${req.baseUrl}${req.path}:${ip}`;
    const now = Date.now();
    const cutoff = now - windowMs;

    const list = (hits.get(key) || []).filter((ts) => ts > cutoff);
    if (list.length >= max) {
      return next(new ApiError(429, message));
    }
    list.push(now);
    hits.set(key, list);
    next();
  };
};

const resetRateLimiters = () => {
  for (const store of stores) {
    store.clear();
  }
};

module.exports = { createRateLimiter, resetRateLimiters };
