export const ROLE_LABELS = {
  admin: 'Admin',
  hr: 'HR',
  manager: 'Hiring Manager',
  interviewer: 'Interviewer',
};

export const JOB_STATUS_LABELS = {
  draft: 'Draft',
  open: 'Open',
  hold: 'On Hold',
  closed: 'Closed',
};

export const JOB_TYPE_LABELS = {
  'full-time': 'Full-time',
  'part-time': 'Part-time',
  internship: 'Internship',
  contract: 'Contract',
};

export const CANDIDATE_STAGES = ['Applied', 'Screening', 'Interview', 'Offer', 'Hired', 'Rejected'];
export const APPLICATION_SOURCES = ['LinkedIn', 'Referral', 'Careers Page', 'Company Website', 'Job Portal', 'Other'];
export const INTERVIEW_ROUNDS = ['HR Round', 'Technical Round', 'Managerial Round', 'Final Round'];
export const INTERVIEW_MODES = ['Online', 'Offline'];
export const INTERVIEW_STATUSES = ['Scheduled', 'Completed', 'Cancelled'];
export const OFFER_STATUSES = ['Pending', 'Accepted', 'Declined', 'Withdrawn'];
export const RECOMMENDATIONS = ['Hire', 'No Hire', 'Hold'];

export const formatDate = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

export const formatDateTime = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
};

export const formatTime = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
};

export const formatCurrency = (amount) => {
  if (amount === null || amount === undefined || amount === '') return '—';
  const num = Number(amount);
  if (Number.isNaN(num)) return '—';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(num);
};

export const formatSalaryRange = (min, max) => {
  if (min == null && max == null) return 'Competitive';
  if (min != null && max != null) return `${formatCurrency(min)} – ${formatCurrency(max)}`;
  if (min != null) return `From ${formatCurrency(min)}`;
  return `Up to ${formatCurrency(max)}`;
};

export const toDatetimeLocalValue = (dateInput) => {
  if (!dateInput) return '';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export const toDateInputValue = (dateInput) => {
  if (!dateInput) return '';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().split('T')[0];
};
