import { useEffect, useState } from 'react';
import { AlertCircle, ArrowRight, Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getErrorMessage } from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { extractApiFieldErrors, normalizeEmail, validateEmail } from '../../utils/validators';
import { FieldFeedback, getFieldClass } from '../ui/FormField';

const REMEMBER_EMAIL_KEY = 'hireflow_remember_email';

export default function EmployeeLogin({ onAuthenticated }) {
  const { login } = useAuth();
  const toast = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberEmail, setRememberEmail] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [touched, setTouched] = useState({});
  const [serverErrors, setServerErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    try {
      const saved = localStorage.getItem(REMEMBER_EMAIL_KEY);
      if (saved) {
        setEmail(saved);
        setRememberEmail(true);
      }
    } catch {
      // Ignore storage access restrictions
    }
  }, []);

  const fieldErrors = {
    email: validateEmail(email) || serverErrors.email || '',
    password: !password ? 'Password is required.' : serverErrors.password || '',
  };
  const canSubmit = !validateEmail(email) && Boolean(password);

  const handleBlur = (field) => () => {
    setTouched((prev) => ({ ...prev, [field]: true }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setTouched({ email: true, password: true });
    setError('');

    if (!canSubmit) {
      toast.error('Please provide a valid work email and password.');
      return;
    }

    const normalizedEmail = normalizeEmail(email);
    try {
      setSubmitting(true);
      const loggedInUser = await login(normalizedEmail, password);

      try {
        if (rememberEmail) {
          localStorage.setItem(REMEMBER_EMAIL_KEY, normalizedEmail);
        } else {
          localStorage.removeItem(REMEMBER_EMAIL_KEY);
        }
      } catch {
        // Ignore storage error
      }

      toast.success(`Welcome back, ${loggedInUser.name}`);
      onAuthenticated?.(loggedInUser);
    } catch (err) {
      const msg = getErrorMessage(err);
      setError(msg);
      const apiFields = extractApiFieldErrors(err);
      if (Object.keys(apiFields).length > 0) setServerErrors(apiFields);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-lg sm:p-8">
      <div className="flex items-center gap-3 border-b border-slate-100 pb-5">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#0A192F] text-white shadow-sm">
          <Lock className="h-5 w-5 text-blue-300" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-[#0A192F]">Employee Sign In</h1>
          <p className="text-xs text-slate-500">Access your role-based HireFlow ATS workspace</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs font-medium text-rose-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <label htmlFor="employee-email" className="label-text">
            Company Email *
          </label>
          <input
            id="employee-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setServerErrors((s) => ({ ...s, email: '' }));
              setError('');
            }}
            onBlur={handleBlur('email')}
            placeholder="name@hireflow.com"
            className={getFieldClass({ error: fieldErrors.email, touched: touched.email })}
            required
          />
          <FieldFeedback
            error={fieldErrors.email}
            valid={!fieldErrors.email && Boolean(email.trim())}
            touched={touched.email}
            validText="Valid email format"
          />
        </div>

        <div>
          <label htmlFor="employee-password" className="label-text">
            Password *
          </label>
          <div className="relative">
            <input
              id="employee-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setServerErrors((s) => ({ ...s, password: '' }));
                setError('');
              }}
              onBlur={handleBlur('password')}
              placeholder="Enter your password"
              className={getFieldClass({
                error: fieldErrors.password,
                touched: touched.password,
                className: 'pr-10',
              })}
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          <FieldFeedback error={fieldErrors.password} touched={touched.password} />
        </div>

        <div className="flex items-center justify-between pt-0.5">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-600">
            <input
              type="checkbox"
              checked={rememberEmail}
              onChange={(e) => setRememberEmail(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            Remember work email
          </label>
          <Link to="/employee/forgot-password" className="text-xs font-medium text-blue-600 hover:underline">
            Forgot password?
          </Link>
        </div>

        <button
          type="submit"
          disabled={submitting || !canSubmit}
          className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0A192F] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#132B4D] focus:outline-none focus:ring-2 focus:ring-blue-500/40 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting ? 'Signing In...' : 'Sign In to Workspace'}
          {!submitting && <ArrowRight className="h-4 w-4" />}
        </button>
      </form>

      <div className="mt-6 flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-[11px] leading-relaxed text-slate-600">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
        <span>
          Employee accounts are provisioned exclusively by Admin or HR. If your account is inactive or
          needs a password reset, contact your administrator.
        </span>
      </div>
    </div>
  );
}
