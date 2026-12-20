import { useEffect, useRef, useState } from 'react';
import { Briefcase, CheckCircle2, MailCheck, RefreshCw, XCircle } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { resendVerificationEmail, verifyCandidateEmail } from '../../api/applications';
import { getErrorMessage } from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import { normalizeEmail, validateEmail } from '../../utils/validators';
import PageMeta from '../../components/common/PageMeta';
import Button from '../../components/common/Button';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import { FieldFeedback, getFieldClass } from '../../components/ui/FormField';

export default function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const toast = useToast();
  const startedRef = useRef(false);

  const [status, setStatus] = useState(token ? 'loading' : 'missing');
  const [message, setMessage] = useState('');
  const [candidate, setCandidate] = useState(null);

  const [resendEmail, setResendEmail] = useState('');
  const [resendTouched, setResendTouched] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendNotice, setResendNotice] = useState('');

  useEffect(() => {
    if (!token || startedRef.current) return;
    startedRef.current = true;

    verifyCandidateEmail(token)
      .then(({ data }) => {
        setStatus('verified');
        setMessage(data.message || 'Your email address has been verified.');
        setCandidate(data.candidate || null);
      })
      .catch((err) => {
        setStatus('error');
        setMessage(getErrorMessage(err, 'Invalid or expired verification link.'));
      });
  }, [token]);

  const emailErr = validateEmail(resendEmail);

  const handleResend = async (e) => {
    e.preventDefault();
    setResendTouched(true);
    setResendNotice('');
    if (emailErr) {
      toast.error(emailErr);
      return;
    }

    setResending(true);
    try {
      const { data } = await resendVerificationEmail({ email: normalizeEmail(resendEmail) });
      setResendNotice(data.message || 'A new verification email has been sent.');
      toast.success('Verification email sent');
    } catch (err) {
      const msg = getErrorMessage(err, 'Unable to resend verification email');
      setResendNotice(msg);
      toast.error(msg);
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6 sm:py-20">
      <PageMeta
        title="Verify Email"
        description="Verify your candidate email address for your HireFlow job application."
      />

      <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm sm:p-10 text-center">
        {status === 'loading' ? (
          <LoadingSpinner label="Verifying your email address..." />
        ) : status === 'verified' ? (
          <div className="space-y-4">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
              <MailCheck className="h-3.5 w-3.5" />
              Email Verified
            </span>
            <h1 className="text-2xl font-bold text-[#0A192F]">Email Verification Complete</h1>
            <p className="text-sm text-slate-600">{message}</p>

            {candidate && (
              <div className="mx-auto mt-4 max-w-md rounded-2xl border border-slate-200 bg-slate-50 p-4 text-left text-xs space-y-1.5">
                <p>
                  <span className="text-slate-500">Applicant:</span>{' '}
                  <strong className="text-slate-900">{candidate.name}</strong>
                </p>
                <p>
                  <span className="text-slate-500">Verified Email:</span>{' '}
                  <strong className="text-slate-900">{candidate.email}</strong>
                </p>
                {candidate.jobTitle && (
                  <p>
                    <span className="text-slate-500">Position:</span>{' '}
                    <strong className="text-slate-900">{candidate.jobTitle}</strong>
                  </p>
                )}
              </div>
            )}

            <div className="pt-4">
              <Button to="/careers" variant="primary">
                <Briefcase className="h-4 w-4" />
                Browse Open Positions
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 ring-1 ring-rose-200">
              <XCircle className="h-8 w-8" />
            </div>
            <h1 className="text-2xl font-bold text-[#0A192F]">
              {status === 'missing' ? 'Verification Link Incomplete' : 'Verification Link Unavailable'}
            </h1>
            <p className="text-sm text-slate-600">
              {message || 'Your verification token is missing, invalid, or expired.'}
            </p>

            <form
              onSubmit={handleResend}
              noValidate
              className="mx-auto mt-4 max-w-md rounded-2xl border border-slate-200 bg-slate-50 p-5 text-left space-y-3"
            >
              <p className="text-xs font-bold text-[#0A192F]">Request a New Verification Link</p>
              <div>
                <label htmlFor="verify-resend-email" className="label-text">
                  Application Email Address *
                </label>
                <input
                  id="verify-resend-email"
                  type="email"
                  value={resendEmail}
                  onChange={(e) => setResendEmail(e.target.value)}
                  onBlur={() => setResendTouched(true)}
                  placeholder="you@example.com"
                  className={getFieldClass({ error: emailErr, touched: resendTouched })}
                  required
                />
                <FieldFeedback
                  error={emailErr}
                  valid={!emailErr && Boolean(resendEmail.trim())}
                  touched={resendTouched}
                  validText="Valid email"
                />
              </div>
              {resendNotice && <p className="text-xs font-medium text-blue-700">{resendNotice}</p>}
              <button
                type="submit"
                disabled={resending || Boolean(emailErr)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0A192F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#132B4D] disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${resending ? 'animate-spin' : ''}`} />
                {resending ? 'Sending Link...' : 'Resend Verification Email'}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
