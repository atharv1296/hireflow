import { useState } from 'react';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { acceptEmployeeInvite, resetPassword } from '../../api/auth';
import { getErrorMessage } from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import {
  extractApiFieldErrors,
  validateConfirmPassword,
  validatePasswordStrength,
} from '../../utils/validators';
import PageMeta from '../../components/common/PageMeta';
import Button from '../../components/common/Button';
import { FieldFeedback, getFieldClass } from '../../components/ui/FormField';

export default function ResetPasswordPage({ mode = 'reset' }) {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const toast = useToast();
  const isInvite = mode === 'invite';

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [touched, setTouched] = useState({});
  const [serverErrors, setServerErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [doneMessage, setDoneMessage] = useState('');
  const [error, setError] = useState('');

  const pwdFieldKey = isInvite ? 'password' : 'newPassword';
  const pwdErr =
    validatePasswordStrength(password, { label: isInvite ? 'Password' : 'New password' }) ||
    serverErrors[pwdFieldKey] ||
    '';
  const confirmErr =
    validateConfirmPassword(confirmPassword, password) || serverErrors.confirmPassword || '';
  const canSubmit = Boolean(token) && !pwdErr && !confirmErr;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setTouched({ password: true, confirmPassword: true });
    setError('');

    if (!canSubmit) {
      toast.error('Please enter a valid password and confirmation.');
      return;
    }

    setSubmitting(true);
    try {
      const { data } = isInvite
        ? await acceptEmployeeInvite({ token, password, confirmPassword })
        : await resetPassword({ token, newPassword: password, confirmPassword });
      setDoneMessage(data.message || 'Password updated successfully.');
      toast.success(isInvite ? 'Account setup complete!' : 'Password reset complete!');
    } catch (err) {
      const msg = getErrorMessage(err, 'Invalid or expired link. Please request a new one.');
      setError(msg);
      const apiFields = extractApiFieldErrors(err);
      if (Object.keys(apiFields).length > 0) setServerErrors(apiFields);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-1 items-center justify-center px-4 py-12 sm:px-6">
      <PageMeta
        title={isInvite ? 'Activate Employee Account' : 'Reset Password'}
        description="Set a strong password for your HireFlow employee account."
      />

      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-lg sm:p-8 space-y-5">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#0A192F] text-white">
              <ShieldCheck className="h-5 w-5 text-blue-300" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-[#0A192F]">
                {isInvite ? 'Complete Account Setup' : 'Set New Password'}
              </h1>
              <p className="text-xs text-slate-500">Create a strong password for your workspace</p>
            </div>
          </div>
          {!doneMessage && (
            <button
              type="button"
              onClick={() => setShowPwd((v) => !v)}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50"
              aria-label={showPwd ? 'Hide passwords' : 'Show passwords'}
            >
              {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          )}
        </div>

        {!token ? (
          <div className="space-y-4">
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs text-rose-800">
              Missing invitation or reset token in the URL. Please open the full link sent to your email.
            </p>
            <Button to="/employee/login" variant="secondary" className="w-full">
              Return to Employee Login
            </Button>
          </div>
        ) : doneMessage ? (
          <div className="space-y-4 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <p className="text-sm font-medium text-slate-700">{doneMessage}</p>
            <Button to="/employee/login" variant="primary" className="w-full">
              Sign In to Employee Workspace
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {error && (
              <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                {error}
              </div>
            )}

            <div>
              <label htmlFor="reset-password" className="label-text">
                {isInvite ? 'Create Password *' : 'New Password *'}
              </label>
              <input
                id="reset-password"
                type={showPwd ? 'text' : 'password'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setServerErrors((s) => ({ ...s, [pwdFieldKey]: '' }));
                }}
                onBlur={() => setTouched((t) => ({ ...t, password: true }))}
                className={getFieldClass({ error: pwdErr, touched: touched.password })}
                required
              />
              <FieldFeedback
                error={pwdErr}
                valid={!pwdErr && Boolean(password)}
                touched={touched.password}
                validText="Strong password"
                hint="8+ chars with uppercase, lowercase, number, and symbol"
              />
            </div>

            <div>
              <label htmlFor="reset-confirm" className="label-text">
                Confirm Password *
              </label>
              <input
                id="reset-confirm"
                type={showPwd ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  setServerErrors((s) => ({ ...s, confirmPassword: '' }));
                }}
                onBlur={() => setTouched((t) => ({ ...t, confirmPassword: true }))}
                className={getFieldClass({ error: confirmErr, touched: touched.confirmPassword })}
                required
              />
              <FieldFeedback
                error={confirmErr}
                valid={!confirmErr && Boolean(confirmPassword)}
                touched={touched.confirmPassword}
                validText="Passwords match"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || !canSubmit}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0A192F] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#132B4D] disabled:opacity-50"
            >
              {submitting ? 'Saving...' : isInvite ? 'Activate Account' : 'Reset Password'}
            </button>

            <div className="pt-1 text-center">
              <Link
                to="/employee/login"
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900"
              >
                <ArrowLeft className="h-3 w-3" />
                Back to login
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
