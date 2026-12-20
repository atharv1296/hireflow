const { body, param, query } = require('express-validator');

const EMAIL_RE = /^[a-z0-9](?:[a-z0-9._%+-]*[a-z0-9])?@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;
const PERSON_NAME_RE = /^[A-Za-z](?:[A-Za-z\s'-]*[A-Za-z])?$/;
const INDIAN_MOBILE_RE = /^(?:\+?91)?([6-9]\d{9})$/;
const NOTICE_PERIOD_RE = /^(immediate|\d{1,3}\s*(?:day|days|week|weeks|month|months))$/i;
const PASSWORD_SPECIAL_RE = /[^A-Za-z0-9\s]/;
const OBJECT_ID_RE = /^[a-fA-F0-9]{24}$/;

const collapseSpaces = (value = '') => String(value).trim().replace(/\s+/g, ' ');

const normalizeEmail = (value = '') => String(value).trim().toLowerCase();

const validateEmailValue = (value = '') => {
  const email = normalizeEmail(value);
  if (!email) {
    return { valid: false, value: email, error: 'Email address is required' };
  }
  if (email.length > 160 || email.includes('..') || !EMAIL_RE.test(email)) {
    return { valid: false, value: email, error: 'Please provide a valid email address (e.g. name@company.com)' };
  }
  const tld = email.split('.').pop() || '';
  if (tld.length < 2) {
    return { valid: false, value: email, error: 'Please provide a valid email domain' };
  }
  return { valid: true, value: email, error: '' };
};

/**
 * Validates Indian mobile numbers (10 digits starting with 6–9, optional +91 or 91 prefix).
 * Rejects alphabetic characters and invalid lengths; normalizes to 10-digit string.
 */
const validateIndianPhone = (value = '', { required = true } = {}) => {
  const raw = String(value ?? '').trim();
  if (!raw) {
    return required
      ? { valid: false, value: '', error: 'Phone number is required' }
      : { valid: true, value: '', error: '' };
  }
  if (/[a-zA-Z]/.test(raw)) {
    return { valid: false, value: '', error: 'Phone number cannot contain alphabetic characters' };
  }
  if (/[^0-9+\s\-().]/.test(raw)) {
    return { valid: false, value: '', error: 'Phone number contains unsupported characters' };
  }
  const plusIndex = raw.indexOf('+');
  if (plusIndex > 0 || (plusIndex === 0 && raw.indexOf('+', 1) !== -1)) {
    return { valid: false, value: '', error: 'Invalid + prefix placement in phone number' };
  }

  const stripped = raw.replace(/[\s\-()]/g, '');
  const match = stripped.match(INDIAN_MOBILE_RE);
  if (!match) {
    return {
      valid: false,
      value: '',
      error: 'Enter a valid 10-digit Indian mobile number (starting with 6–9, optional +91 or 91 prefix)',
    };
  }
  return { valid: true, value: match[1], error: '' };
};

const normalizeIndianPhone = (value = '') => {
  const parsed = validateIndianPhone(value, { required: false });
  if (parsed.valid) return parsed.value;
  return String(value).replace(/[\s\-().+]/g, '').trim();
};

const validatePersonName = (value = '', { label = 'Name', min = 2, max = 100, required = true } = {}) => {
  const normalized = collapseSpaces(value);
  if (!normalized) {
    return required
      ? { valid: false, value: '', error: `${label} is required` }
      : { valid: true, value: '', error: '' };
  }
  if (normalized.length < min || normalized.length > max) {
    return { valid: false, value: normalized, error: `${label} must be between ${min} and ${max} characters` };
  }
  if (!PERSON_NAME_RE.test(normalized)) {
    return {
      valid: false,
      value: normalized,
      error: `${label} may contain only letters, spaces, hyphens, and apostrophes`,
    };
  }
  return { valid: true, value: normalized, error: '' };
};

const validatePasswordStrength = (value = '', label = 'Password') => {
  const pwd = String(value ?? '');
  if (!pwd) return { valid: false, error: `${label} is required` };
  if (/\s/.test(pwd)) return { valid: false, error: `${label} cannot contain spaces` };
  if (pwd.length < 8 || pwd.length > 128) {
    return { valid: false, error: `${label} must be between 8 and 128 characters` };
  }
  if (!/[A-Z]/.test(pwd) || !/[a-z]/.test(pwd) || !/\d/.test(pwd) || !PASSWORD_SPECIAL_RE.test(pwd)) {
    return {
      valid: false,
      error: `${label} must include uppercase, lowercase, number, and special character`,
    };
  }
  return { valid: true, error: '' };
};

const validateNoticePeriod = (value = '', { required = false } = {}) => {
  const trimmed = collapseSpaces(value);
  if (!trimmed) {
    return required
      ? { valid: false, value: '', error: 'Notice period is required' }
      : { valid: true, value: '', error: '' };
  }
  const match = trimmed.match(NOTICE_PERIOD_RE);
  if (!match) {
    return {
      valid: false,
      value: trimmed,
      error: 'Enter a valid notice period (e.g. Immediate, 15 days, 30 days, 2 months)',
    };
  }
  if (/^immediate$/i.test(trimmed)) {
    return { valid: true, value: 'Immediate', error: '' };
  }
  const numMatch = trimmed.match(/^(\d+)\s*([a-z]+)$/i);
  const count = Number(numMatch[1]);
  const unitRaw = numMatch[2].toLowerCase();
  const maxByUnit = unitRaw.startsWith('month') ? 12 : unitRaw.startsWith('week') ? 52 : 365;
  if (count <= 0 || count > maxByUnit) {
    return {
      valid: false,
      value: trimmed,
      error: `Notice period must be between 1 and ${maxByUnit} ${unitRaw}`,
    };
  }
  const normalizedUnit = unitRaw.endsWith('s') ? (count === 1 ? unitRaw.slice(0, -1) : unitRaw) : count === 1 ? unitRaw : `${unitRaw}s`;
  return { valid: true, value: `${count} ${normalizedUnit}`, error: '' };
};

const isValidCalendarDateInput = (value) => {
  const str = String(value ?? '').trim();
  if (!str) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    const [y, m, d] = str.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
      return null;
    }
    return { isoDate: str, dateObj: dt };
  }
  const dt = new Date(str);
  if (Number.isNaN(dt.getTime())) return null;
  return { isoDate: dt.toISOString().slice(0, 10), dateObj: dt };
};

const getLocalTodayIso = () => {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

const validateDateNotPast = (value, label = 'Date') => {
  const parsed = isValidCalendarDateInput(value);
  if (!parsed) {
    return { valid: false, error: `Please provide a valid ${label.toLowerCase()}` };
  }
  if (parsed.isoDate < getLocalTodayIso()) {
    return { valid: false, error: `${label} cannot be in the past` };
  }
  return { valid: true, parsed, error: '' };
};

const validateHttpUrl = (value = '') => {
  const raw = String(value ?? '').trim();
  if (!raw) return { valid: true, value: '', error: '' };
  try {
    const parsed = new URL(raw);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return { valid: false, value: raw, error: 'URL must start with http:// or https://' };
    }
    return { valid: true, value: raw, error: '' };
  } catch {
    return { valid: false, value: raw, error: 'Please enter a valid URL (e.g. https://meet.google.com/...)' };
  }
};

// Reusable express-validator chain builders
const emailRule = (field = 'email', { optional = false } = {}) => {
  let chain = body(field);
  if (optional) chain = chain.optional();
  return chain
    .customSanitizer((v) => normalizeEmail(v))
    .custom((v) => {
      const check = validateEmailValue(v);
      if (!check.valid) throw new Error(check.error);
      return true;
    });
};

const phoneRule = (field = 'phone', { required = true } = {}) => {
  let chain = body(field);
  if (!required) {
    chain = chain.optional({ values: 'falsy' });
  }
  return chain
    .custom((v) => {
      const check = validateIndianPhone(v, { required });
      if (!check.valid) throw new Error(check.error);
      return true;
    })
    .customSanitizer((v) => {
      const check = validateIndianPhone(v, { required: false });
      return check.valid ? check.value : v;
    });
};

const personNameRule = (field = 'name', { label = 'Name', min = 2, max = 100, optional = false } = {}) => {
  let chain = body(field);
  if (optional) chain = chain.optional();
  return chain
    .customSanitizer((v) => (typeof v === 'string' ? collapseSpaces(v) : v))
    .custom((v) => {
      const check = validatePersonName(v, { label, min, max, required: true });
      if (!check.valid) throw new Error(check.error);
      return true;
    });
};

const mongoIdParam = (name = 'id', label = 'record ID') =>
  param(name).matches(OBJECT_ID_RE).withMessage(`Invalid ${label}`);

const paginationQueryRules = () => [
  query('page').optional({ values: 'falsy' }).isInt({ min: 1, max: 10000 }).withMessage('Page must be a positive integer').toInt(),
  query('limit').optional({ values: 'falsy' }).isInt({ min: 1, max: 200 }).withMessage('Limit must be between 1 and 200').toInt(),
];

module.exports = {
  EMAIL_RE,
  PERSON_NAME_RE,
  INDIAN_MOBILE_RE,
  NOTICE_PERIOD_RE,
  OBJECT_ID_RE,
  collapseSpaces,
  normalizeEmail,
  validateEmailValue,
  validateIndianPhone,
  normalizeIndianPhone,
  validatePersonName,
  validatePasswordStrength,
  validateNoticePeriod,
  isValidCalendarDateInput,
  getLocalTodayIso,
  validateDateNotPast,
  validateHttpUrl,
  emailRule,
  phoneRule,
  personNameRule,
  mongoIdParam,
  paginationQueryRules,
};
