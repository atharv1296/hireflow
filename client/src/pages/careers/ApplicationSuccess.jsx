import { useState } from 'react';
import { ArrowRight, Briefcase, CheckCircle2, Clock, Home, MailCheck, RefreshCw } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { resendVerificationEmail } from '../../api/applications';
import { getErrorMessage } from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import PageMeta from '../../components/common/PageMeta';
import Button from '../../components/common/Button';

export default function ApplicationSuccess() {
  const { state } = useLocation();
  const toast = useToast();
  const application = state?.application;
  const job = state?.job;

  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState('');

  const handleResend = async () => {
    if (!application?.email) return;
    setResending(true);
    setResendMessage('');
    try {
      const { data } = await resendVerificationEmail({
        email: application.email,
        applicationId: application.id,
      });
      const msg = data.message || 'Verification email resent. Please check your inbox.';
      setResendMessage(msg);
      toast.success(msg);
    } catch (err) {
      const msg = getErrorMessage(err, 'Unable to resend verification email right now.');
      setResendMessage(msg);
      toast.error(msg);
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6 sm:py-20">
      <PageMeta
        title="Application Submitted"
        description="Your job application has been received by the HireFlow recruitment team."
      />

      <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm sm:p-10 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200">
          <CheckCircle2 className="h-8 w-8" />
        </div>

        <span className="mt-5 inline-flex items-center rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
          Stage: {application?.stage || 'Applied'}
        </span>

        <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#0A192F] sm:text-3xl">
          Application Submitted Successfully
        </h1>

        <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-slate-600 sm:text-base">
          {application?.name ? (
            <>
              Thank you, <strong className="font-semibold text-slate-900">{application.name}</strong>! Your
              application{job?.title ? ` for ${job.title}` : ''} has been recorded in our recruitment
              system.
            </>
          ) : (
            'Thank you for applying to HireFlow. Your application has been recorded in our recruitment system.'
          )}
        </p>

        {application && (
          <div className="mt-7 rounded-2xl border border-slate-200 bg-slate-50 p-5 text-left text-sm">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Application Summary
            </h2>
            <dl className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {job?.title && (
                <div>
                  <dt className="text-xs text-slate-500">Position</dt>
                  <dd className="font-semibold text-slate-900">{job.title}</dd>
                </div>
              )}
              {job?.department && (
                <div>
                  <dt className="text-xs text-slate-500">Department</dt>
                  <dd className="font-semibold text-slate-900">{job.department}</dd>
                </div>
              )}
              {application.email && (
                <div>
                  <dt className="text-xs text-slate-500">Contact Email</dt>
                  <dd className="font-semibold text-slate-900">{application.email}</dd>
                </div>
              )}
              <div>
                <dt className="text-xs text-slate-500">Source & Stage</dt>
                <dd className="font-semibold text-slate-900">
                  {application.source || 'Careers Page'} · {application.stage || 'Applied'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Email Verification</dt>
                <dd className="font-semibold text-amber-700">
                  {application.isEmailVerified ? 'Verified' : 'Pending Verification (Check Inbox)'}
                </dd>
              </div>
            </dl>
          </div>
        )}

        {application?.email && !application?.isEmailVerified && (
          <div className="mt-5 rounded-2xl border border-blue-200 bg-blue-50/70 p-4 text-left text-xs text-slate-700 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-bold text-[#0A192F]">Please verify your email address</p>
              <p className="mt-0.5 text-slate-600">
                We sent a confirmation link and verification link to <strong>{application.email}</strong>.
              </p>
              {resendMessage && <p className="mt-1 font-medium text-blue-700">{resendMessage}</p>}
            </div>
            <button
              type="button"
              disabled={resending}
              onClick={handleResend}
              className="shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-blue-300 bg-white px-3.5 py-2 font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${resending ? 'animate-spin' : ''}`} />
              {resending ? 'Sending...' : 'Resend Verification'}
            </button>
          </div>
        )}

        <div className="mt-7 grid grid-cols-1 gap-4 text-left sm:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center gap-2 text-xs font-bold text-[#0A192F]">
              <MailCheck className="h-4 w-4 text-blue-600" />
              What Happens Next
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Our HR team reviews submitted resumes and shortlists candidates based on role skills and
              experience requirements.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center gap-2 text-xs font-bold text-[#0A192F]">
              <Clock className="h-4 w-4 text-blue-600" />
              Direct Interview Coordination
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              If shortlisted, a recruiter will contact you via email or phone to arrange screening and
              technical rounds.
            </p>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Button to="/careers" variant="primary">
            <Briefcase className="h-4 w-4" />
            Browse More Open Positions
            <ArrowRight className="h-4 w-4" />
          </Button>
          <Button to="/" variant="secondary">
            <Home className="h-4 w-4" />
            Company Home
          </Button>
        </div>
      </div>
    </div>
  );
}
