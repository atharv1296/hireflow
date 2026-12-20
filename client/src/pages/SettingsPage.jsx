import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ROLE_LABELS } from '../utils/formatters';
import {
  collapseSpaces,
  extractApiFieldErrors,
  parseIndianPhone,
  validateConfirmPassword,
  validateIndianPhone,
  validateOptionalText,
  validatePasswordStrength,
  validatePersonName,
} from '../utils/validators';
import Badge from '../components/ui/Badge';
import { FieldFeedback, getFieldClass } from '../components/ui/FormField';

export default function SettingsPage() {
  const { user, updateUserState } = useAuth();
  const toast = useToast();

  const [profile, setProfile] = useState({
    name: user?.name || '',
    department: user?.department || '',
    phone: user?.phone || '',
  });
  const [profileTouched, setProfileTouched] = useState({});
  const [profileServerErrors, setProfileServerErrors] = useState({});
  const [savingProfile, setSavingProfile] = useState(false);

  const [passwords, setPasswords] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [pwdTouched, setPwdTouched] = useState({});
  const [pwdServerErrors, setPwdServerErrors] = useState({});
  const [showPwds, setShowPwds] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const profileClientErrors = {
    name: validatePersonName(profile.name, { label: 'Full name', min: 2, max: 80 }),
    department: validateOptionalText(profile.department, { label: 'Department', max: 80 }),
    phone: validateIndianPhone(profile.phone, { required: false }),
  };
  const profileErrors = {
    name: profileClientErrors.name || profileServerErrors.name || '',
    department: profileClientErrors.department || profileServerErrors.department || '',
    phone: profileClientErrors.phone || profileServerErrors.phone || '',
  };
  const canSaveProfile = Object.values(profileClientErrors).every((e) => !e);

  const newPwdErr =
    validatePasswordStrength(passwords.newPassword, { label: 'New password' }) ||
    (passwords.newPassword && passwords.newPassword === passwords.currentPassword
      ? 'New password must differ from current password.'
      : '');

  const pwdClientErrors = {
    currentPassword: !passwords.currentPassword ? 'Current password is required.' : '',
    newPassword: newPwdErr,
    confirmPassword: validateConfirmPassword(passwords.confirmPassword, passwords.newPassword),
  };
  const pwdErrors = {
    currentPassword: pwdClientErrors.currentPassword || pwdServerErrors.currentPassword || '',
    newPassword: pwdClientErrors.newPassword || pwdServerErrors.newPassword || '',
    confirmPassword: pwdClientErrors.confirmPassword || pwdServerErrors.confirmPassword || '',
  };
  const canSavePassword = Object.values(pwdClientErrors).every((e) => !e);

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setProfileTouched({ name: true, department: true, phone: true });
    if (!canSaveProfile) {
      toast.error('Please fix the highlighted profile fields.');
      return;
    }

    const parsedPhone = parseIndianPhone(profile.phone, { required: false });
    setSavingProfile(true);
    try {
      const { data } = await api.put('/auth/me', {
        name: collapseSpaces(profile.name),
        department: profile.department.trim(),
        phone: parsedPhone.normalized,
      });
      updateUserState(data.user);
      setProfile({
        name: data.user.name || '',
        department: data.user.department || '',
        phone: data.user.phone || '',
      });
      setProfileTouched({});
      setProfileServerErrors({});
      toast.success('Profile updated');
    } catch (err) {
      const apiFields = extractApiFieldErrors(err);
      if (Object.keys(apiFields).length > 0) setProfileServerErrors(apiFields);
      toast.error(getErrorMessage(err, 'Failed to update profile'));
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setPwdTouched({ currentPassword: true, newPassword: true, confirmPassword: true });
    if (!canSavePassword) {
      toast.error('Please review password requirements before updating.');
      return;
    }

    setSavingPassword(true);
    try {
      await api.put('/auth/password', {
        currentPassword: passwords.currentPassword,
        newPassword: passwords.newPassword,
        confirmPassword: passwords.confirmPassword,
      });
      toast.success('Password updated successfully');
      setPasswords({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPwdTouched({});
      setPwdServerErrors({});
    } catch (err) {
      const apiFields = extractApiFieldErrors(err);
      if (Object.keys(apiFields).length > 0) setPwdServerErrors(apiFields);
      toast.error(getErrorMessage(err, 'Failed to change password'));
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div className="card p-6">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4 mb-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Account Profile</h2>
            <p className="text-xs text-slate-500">Update your personal contact details</p>
          </div>
          <Badge value={user?.role} label={ROLE_LABELS[user?.role]} />
        </div>

        <form onSubmit={handleProfileSave} noValidate className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="settings-name" className="label-text">
              Full Name *
            </label>
            <input
              id="settings-name"
              type="text"
              value={profile.name}
              onChange={(e) => {
                setProfile((p) => ({ ...p, name: e.target.value }));
                setProfileServerErrors((s) => ({ ...s, name: '' }));
              }}
              onBlur={() => setProfileTouched((t) => ({ ...t, name: true }))}
              className={getFieldClass({ error: profileErrors.name, touched: profileTouched.name })}
              required
            />
            <FieldFeedback
              error={profileErrors.name}
              valid={!profileErrors.name && Boolean(profile.name.trim())}
              touched={profileTouched.name}
              validText="Valid name"
            />
          </div>
          <div>
            <label htmlFor="settings-email" className="label-text">
              Email Address
            </label>
            <input id="settings-email" type="email" value={user?.email || ''} className="input-field" disabled />
          </div>
          <div>
            <label htmlFor="settings-dept" className="label-text">
              Department
            </label>
            <input
              id="settings-dept"
              type="text"
              value={profile.department}
              onChange={(e) => {
                setProfile((p) => ({ ...p, department: e.target.value }));
                setProfileServerErrors((s) => ({ ...s, department: '' }));
              }}
              onBlur={() => setProfileTouched((t) => ({ ...t, department: true }))}
              placeholder="e.g. Engineering"
              className={getFieldClass({
                error: profileErrors.department,
                touched: profileTouched.department,
              })}
            />
            <FieldFeedback error={profileErrors.department} touched={profileTouched.department} />
          </div>
          <div>
            <label htmlFor="settings-phone" className="label-text">
              Mobile Number (India)
            </label>
            <input
              id="settings-phone"
              type="tel"
              value={profile.phone}
              onChange={(e) => {
                setProfile((p) => ({ ...p, phone: e.target.value }));
                setProfileServerErrors((s) => ({ ...s, phone: '' }));
              }}
              onBlur={() => setProfileTouched((t) => ({ ...t, phone: true }))}
              placeholder="+91 98765 43210"
              className={getFieldClass({ error: profileErrors.phone, touched: profileTouched.phone })}
            />
            <FieldFeedback
              error={profileErrors.phone}
              valid={!profileErrors.phone && Boolean(profile.phone.trim())}
              touched={profileTouched.phone}
              validText="Valid 10-digit mobile number"
              hint="10 digits starting with 6–9 (optional +91 prefix)"
            />
          </div>
          <div className="sm:col-span-2 flex justify-end pt-2">
            <button type="submit" disabled={savingProfile || !canSaveProfile} className="btn-primary">
              {savingProfile ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>
      </div>

      <div className="card p-6">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4 mb-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Change Password</h2>
            <p className="text-xs text-slate-500">
              Minimum 8 characters with uppercase, lowercase, number, and special character
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowPwds((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            {showPwds ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {showPwds ? 'Hide' : 'Show'}
          </button>
        </div>

        <form onSubmit={handlePasswordChange} noValidate className="space-y-4 max-w-md">
          <div>
            <label htmlFor="pwd-current" className="label-text">
              Current Password *
            </label>
            <input
              id="pwd-current"
              type={showPwds ? 'text' : 'password'}
              value={passwords.currentPassword}
              onChange={(e) => {
                setPasswords((p) => ({ ...p, currentPassword: e.target.value }));
                setPwdServerErrors((s) => ({ ...s, currentPassword: '' }));
              }}
              onBlur={() => setPwdTouched((t) => ({ ...t, currentPassword: true }))}
              className={getFieldClass({
                error: pwdErrors.currentPassword,
                touched: pwdTouched.currentPassword,
              })}
              required
            />
            <FieldFeedback error={pwdErrors.currentPassword} touched={pwdTouched.currentPassword} />
          </div>
          <div>
            <label htmlFor="pwd-new" className="label-text">
              New Password *
            </label>
            <input
              id="pwd-new"
              type={showPwds ? 'text' : 'password'}
              value={passwords.newPassword}
              onChange={(e) => {
                setPasswords((p) => ({ ...p, newPassword: e.target.value }));
                setPwdServerErrors((s) => ({ ...s, newPassword: '' }));
              }}
              onBlur={() => setPwdTouched((t) => ({ ...t, newPassword: true }))}
              className={getFieldClass({ error: pwdErrors.newPassword, touched: pwdTouched.newPassword })}
              required
            />
            <FieldFeedback
              error={pwdErrors.newPassword}
              valid={!pwdErrors.newPassword && Boolean(passwords.newPassword)}
              touched={pwdTouched.newPassword}
              validText="Strong password"
            />
          </div>
          <div>
            <label htmlFor="pwd-confirm" className="label-text">
              Confirm New Password *
            </label>
            <input
              id="pwd-confirm"
              type={showPwds ? 'text' : 'password'}
              value={passwords.confirmPassword}
              onChange={(e) => {
                setPasswords((p) => ({ ...p, confirmPassword: e.target.value }));
                setPwdServerErrors((s) => ({ ...s, confirmPassword: '' }));
              }}
              onBlur={() => setPwdTouched((t) => ({ ...t, confirmPassword: true }))}
              className={getFieldClass({
                error: pwdErrors.confirmPassword,
                touched: pwdTouched.confirmPassword,
              })}
              required
            />
            <FieldFeedback
              error={pwdErrors.confirmPassword}
              valid={!pwdErrors.confirmPassword && Boolean(passwords.confirmPassword)}
              touched={pwdTouched.confirmPassword}
              validText="Passwords match"
            />
          </div>
          <button type="submit" disabled={savingPassword || !canSavePassword} className="btn-primary">
            {savingPassword ? 'Updating...' : 'Update Password'}
          </button>
        </form>
      </div>
    </div>
  );
}
