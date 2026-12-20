const TONE_MAP = {
  // Job statuses
  open: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  draft: 'bg-slate-100 text-slate-700 border-slate-200',
  hold: 'bg-amber-50 text-amber-700 border-amber-200',
  closed: 'bg-rose-50 text-rose-700 border-rose-200',
  // Candidate stages
  Applied: 'bg-slate-100 text-slate-700 border-slate-200',
  Screening: 'bg-sky-50 text-sky-700 border-sky-200',
  Interview: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  Offer: 'bg-amber-50 text-amber-700 border-amber-200',
  Hired: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Rejected: 'bg-rose-50 text-rose-700 border-rose-200',
  // Interviews & Offers & Recommendations
  Scheduled: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  Completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Cancelled: 'bg-slate-100 text-slate-600 border-slate-200',
  Pending: 'bg-amber-50 text-amber-700 border-amber-200',
  Accepted: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Declined: 'bg-rose-50 text-rose-700 border-rose-200',
  Withdrawn: 'bg-slate-100 text-slate-600 border-slate-200',
  Hire: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'No Hire': 'bg-rose-50 text-rose-700 border-rose-200',
  Hold: 'bg-amber-50 text-amber-700 border-amber-200',
  // Roles & Account state
  admin: 'bg-violet-50 text-violet-700 border-violet-200',
  hr: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  manager: 'bg-sky-50 text-sky-700 border-sky-200',
  interviewer: 'bg-slate-100 text-slate-700 border-slate-200',
  active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  inactive: 'bg-rose-50 text-rose-700 border-rose-200',
};

export default function Badge({ value, label, className = '' }) {
  const tone = TONE_MAP[value] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${tone} ${className}`}
    >
      {label ?? value}
    </span>
  );
}
