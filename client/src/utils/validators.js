export const EMAIL_RE =
  /^[a-z0-9](?:[a-z0-9._%+-]*[a-z0-9])?@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;
export const PERSON_NAME_RE = /^[A-Za-z](?:[A-Za-z\s'-]*[A-Za-z])?$/;
export const INDIAN_MOBILE_RE = /^(?:\+?91)?([6-9]\d{9})$/;
export const NOTICE_PERIOD_RE = /^(immediate|\d{1,3}\s*(?:day|days|week|weeks|month|months))$/i;
export const PASSWORD_SPECIAL_RE = /[^A-Za-z0-9\s]/;

export const NOTICE_PERIOD_OPTIONS = [
  'Immediate',
  '7 days',
  '15 days',
  '30 days',
  '45 days',
  '60 days',
  '90 days',
];

export const MAX_RESUME_BYTES = 5 * 1024 * 1024;

export const collapseSpaces = (value = '') => String(value).trim().replace(/\s+/g, ' ');

export const normalizeEmail = (value = '') => String(value).trim().toLowerCase();

export const validateEmail = (value = '', { required = true } = {}) => {
  const normalized = normalizeEmail(value);
  if (!normalized) return required ? 'Email address is required.' : '';
  if (normalized.length > 160 || normalized.includes('..') || !EMAIL_RE.test(normalized)) {
    return 'Please enter a valid email address (e.g. name@company.com).';
  }
  const tld = normalized.split('.').pop() || '';
  if (tld.length < 2) return 'Please enter a valid email domain.';
  return '';
};

export const parseIndianPhone = (value = '', { required = true } = {}) => {
  const raw = String(value ?? '').trim();
  if (!raw) {
    return { valid: !required, normalized: '', error: required ? 'Phone number is required.' : '' };
  }
  if (/[a-zA-Z]/.test(raw)) {
    return { valid: false, normalized: '', error: 'Phone number cannot contain alphabetic characters.' };
  }
  if (/[^0-9+\s\-().]/.test(raw)) {
    return { valid: false, normalized: '', error: 'Phone number contains unsupported characters.' };
  }
  const plusIndex = raw.indexOf('+');
  if (plusIndex > 0 || (plusIndex === 0 && raw.indexOf('+', 1) !== -1)) {
    return { valid: false, normalized: '', error: 'Invalid + prefix placement in phone number.' };
  }

  const stripped = raw.replace(/[\s\-()]/g, '');
  const match = stripped.match(INDIAN_MOBILE_RE);
  if (!match) {
    return {
      valid: false,
      normalized: '',
      error: 'Enter a valid 10-digit Indian mobile number (starting with 6–9, optional +91 or 91 prefix).',
    };
  }
  return { valid: true, normalized: match[1], error: '' };
};

export const validateIndianPhone = (value = '', { required = true } = {}) =>
  parseIndianPhone(value, { required }).error;

export const validatePersonName = (
  value = '',
  { label = 'Full name', min = 2, max = 100, required = true } = {}
) => {
  const normalized = collapseSpaces(value);
  if (!normalized) return required ? `${label} is required.` : '';
  if (normalized.length < min || normalized.length > max) {
    return `${label} must be between ${min} and ${max} characters.`;
  }
  if (!PERSON_NAME_RE.test(normalized)) {
    return `${label} may contain only letters, spaces, hyphens, and apostrophes.`;
  }
  return '';
};

export const validatePasswordStrength = (value = '', { label = 'Password', required = true } = {}) => {
  const pwd = String(value ?? '');
  if (!pwd) return required ? `${label} is required.` : '';
  if (/\s/.test(pwd)) return `${label} cannot contain spaces.`;
  if (pwd.length < 8 || pwd.length > 128) {
    return `${label} must be between 8 and 128 characters.`;
  }
  if (!/[A-Z]/.test(pwd) || !/[a-z]/.test(pwd) || !/\d/.test(pwd) || !PASSWORD_SPECIAL_RE.test(pwd)) {
    return `${label} must include uppercase, lowercase, number, and special character.`;
  }
  return '';
};

export const validateConfirmPassword = (confirmValue = '', passwordValue = '', { required = true } = {}) => {
  if (!confirmValue) return required ? 'Please confirm your password.' : '';
  if (confirmValue !== passwordValue) return 'Passwords do not match.';
  return '';
};

export const validateRequiredText = (
  value = '',
  { label = 'Field', min = 2, max = 120, requireLetter = false } = {}
) => {
  const trimmed = collapseSpaces(value);
  if (!trimmed) return `${label} is required.`;
  if (trimmed.length < min || trimmed.length > max) {
    return `${label} must be between ${min} and ${max} characters.`;
  }
  if (requireLetter && !/[A-Za-z]/.test(trimmed)) {
    return `${label} must include alphabetic characters.`;
  }
  return '';
};

export const validateOptionalText = (value = '', { label = 'Field', min = 0, max = 2000 } = {}) => {
  const trimmed = String(value ?? '').trim();
  if (!trimmed) return '';
  if (min > 0 && trimmed.length < min) {
    return `${label} must be at least ${min} characters.`;
  }
  if (trimmed.length > max) {
    return `${label} cannot exceed ${max} characters.`;
  }
  return '';
};

export const validateNonNegativeNumber = (
  value,
  { label = 'Value', required = false, min = 0, max = 1000000000 } = {}
) => {
  if (value === '' || value === null || value === undefined) {
    return required ? `${label} is required.` : '';
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num < min || num > max) {
    return `${label} must be a valid number between ${min} and ${max.toLocaleString('en-IN')}.`;
  }
  return '';
};

export const validateNoticePeriod = (value = '', { required = false } = {}) => {
  const trimmed = collapseSpaces(value);
  if (!trimmed) return required ? 'Notice period is required.' : '';
  if (!NOTICE_PERIOD_RE.test(trimmed)) {
    return 'Enter a valid notice period (e.g. Immediate, 15 days, 30 days, 2 months).';
  }
  if (!/^immediate$/i.test(trimmed)) {
    const m = trimmed.match(/^(\d+)\s*([a-z]+)$/i);
    const count = Number(m[1]);
    const unit = m[2].toLowerCase();
    const maxByUnit = unit.startsWith('month') ? 12 : unit.startsWith('week') ? 52 : 365;
    if (count <= 0 || count > maxByUnit) {
      return `Notice period must be between 1 and ${maxByUnit} ${unit}.`;
    }
  }
  return '';
};

export const validateHttpUrl = (value = '', { label = 'URL', required = false } = {}) => {
  const raw = String(value ?? '').trim();
  if (!raw) return required ? `${label} is required.` : '';
  try {
    const parsed = new URL(raw);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return `${label} must start with http:// or https://.`;
    }
    return '';
  } catch {
    return `Please enter a valid ${label.toLowerCase()} (e.g. https://meet.google.com/...).`;
  }
};

export const getLocalTodayIso = () => {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

export const validateDateNotPast = (value = '', { label = 'Date', required = true } = {}) => {
  const str = String(value ?? '').trim();
  if (!str) return required ? `${label} is required.` : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return `Please select a valid ${label.toLowerCase()}.`;
  const [y, m, d] = str.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    return `Please select a valid calendar ${label.toLowerCase()}.`;
  }
  if (str < getLocalTodayIso()) {
    return `${label} cannot be in the past.`;
  }
  return '';
};

export const validatePdfFile = (file, { required = true, maxBytes = MAX_RESUME_BYTES } = {}) => {
  if (!file) return required ? 'Please upload your resume in PDF format (max 5 MB).' : '';
  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
    return 'Only PDF resumes (.pdf) are accepted.';
  }
  if (file.size <= 0) return 'Uploaded PDF file appears to be empty.';
  if (file.size > maxBytes) return 'Resume file size must be 5 MB or smaller.';
  return '';
};

export const validateFields = (rulesMap) => {
  const errors = {};
  Object.entries(rulesMap).forEach(([field, errMsg]) => {
    if (errMsg) errors[field] = errMsg;
  });
  return { errors, isValid: Object.keys(errors).length === 0 };
};

export const extractApiFieldErrors = (err) => {
  const details = err?.response?.data?.details;
  if (!Array.isArray(details)) return {};
  return details.reduce((acc, item) => {
    if (item?.field && item?.message && !acc[item.field]) {
      acc[item.field] = item.message;
    }
    return acc;
  }, {});
};
