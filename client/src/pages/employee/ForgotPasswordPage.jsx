import { useState } from 'react';
import { ArrowLeft, CheckCircle2, KeyRound, Mail } from 'lucide-react';
import { Link } from 'react-router-dom';
import { forgotPassword } from '../../api/auth';
import { getErrorMessage } from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import { normalizeEmail, validateEmail } from '../../utils/validators';
import PageMeta from '../../components/common/PageMeta';
import { FieldFeedback, getFieldClass } from '../../components/ui/FormField';

export default function ForgotPasswordPage() {
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [touched, setTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [sentMessage, setSentMessage] = useState('');
  const [error, setError] = useState('');

  const emailErr = validateEmail(email);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setTouched(true);
    setError('');
    if (emailErr) {
      toast.error(emailErr);
      return;
    }

    setSubmitting(true);
    try {
      const { data } = await forgotPassword(normalizeEmail(email));
      setSentMessage(data.message);
      toast.success('Reset instructions dispatched if account exists');
    } catch (err) {
      const msg = getErrorMessage(err, 'Unable to process password reset request');
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-1 items-center justify-center px-4 py-12 sm:px-6">
      <PageMeta
        title="Forgot Password"
        description="Request a secure password reset link for your HireFlow employee account."
      />

      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-lg sm:p-8 space-y-5">
        <Link
          to="/employee/login"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#0A192F]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Employee Login
        </Link>

        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#0A192F] text-white">
            <KeyRound className="h-5 w-5 text-blue-300" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#0A192F]">Forgot Password</h1>
            <p className="text-xs text-slate-500">Enter your work email for a timed reset link</p>
          </div>
        </div>

        {sentMessage ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-800 space-y-2">
            <div className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              Check Your Inbox
            </div>
            <p className="leading-relaxed">{sentMessage}</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {error && (
              <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                {error}
              </div>
            )}
            <div>
              <label htmlFor="forgot-email" className="label-text">
                Work Email *
              </label>
              <input
                id="forgot-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onBlur={() => setTouched(true)}
                placeholder="name@hireflow.com"
                className={getFieldClass({ error: emailErr, touched })}
                required
              />
              <FieldFeedback
                error={emailErr}
                valid={!emailErr && Boolean(email.trim())}
                touched={touched}
                validText="Valid work email"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || Boolean(emailErr)}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0A192F] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#132B4D] disabled:opacity-50"
            >
              <Mail className="h-4 w-4" />
              {submitting ? 'Sending Reset Link...' : 'Send Reset Link'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
