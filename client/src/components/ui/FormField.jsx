import { AlertCircle, CheckCircle2 } from 'lucide-react';

export function getFieldClass({ error = '', touched = false, base = 'input-field', className = '' }) {
  if (touched && error) {
    return `${base} !border-rose-500 bg-rose-50/30 focus:!border-rose-500 focus:!ring-rose-500/20 ${className}`.trim();
  }
  return `${base} ${className}`.trim();
}

export function FieldFeedback({ error = '', valid = false, touched = false, validText = '', hint = '' }) {
  if (touched && error) {
    return (
      <p role="alert" className="mt-1 flex items-start gap-1 text-xs font-medium text-rose-600">
        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>{error}</span>
      </p>
    );
  }
  if (touched && !error && valid && validText) {
    return (
      <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-emerald-600">
        <CheckCircle2 className="h-3 w-3 shrink-0" />
        <span>{validText}</span>
      </p>
    );
  }
  if (hint) {
    return <p className="mt-1 text-[11px] text-slate-500">{hint}</p>;
  }
  return null;
}
