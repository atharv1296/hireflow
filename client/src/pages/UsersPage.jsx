import { useEffect, useState } from 'react';
import { Edit3, Mail, Plus, Search, UserCheck, UserCog, UserX } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ROLE_LABELS, formatDate } from '../utils/formatters';
import {
  collapseSpaces,
  extractApiFieldErrors,
  normalizeEmail,
  parseIndianPhone,
  validateConfirmPassword,
  validateEmail,
  validateIndianPhone,
  validateOptionalText,
  validatePasswordStrength,
  validatePersonName,
} from '../utils/validators';
import Badge from '../components/ui/Badge';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import EmptyState from '../components/ui/EmptyState';
import { FieldFeedback, getFieldClass } from '../components/ui/FormField';
import Modal from '../components/ui/Modal';
import Pagination from '../components/ui/Pagination';
import { TableSkeleton } from '../components/ui/Skeleton';

const EMPTY_FORM = {
  name: '',
  email: '',
  sendInvite: true,
  password: '',
  confirmPassword: '',
  role: 'interviewer',
  department: '',
  phone: '',
};

export default function UsersPage() {
  const { user: currentUser } = useAuth();
  const toast = useToast();

  const [users, setUsers] = useState([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [activeFilter, setActiveFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [touched, setTouched] = useState({});
  const [serverErrors, setServerErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const [statusTarget, setStatusTarget] = useState(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [resendingInviteId, setResendingInviteId] = useState('');

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const params = { page, limit: 15 };
      if (q.trim()) params.q = q.trim();
      if (roleFilter) params.role = roleFilter;
      if (activeFilter !== '') params.isActive = activeFilter;
      const { data } = await api.get('/users', { params });
      setUsers(data.users || []);
      setTotal(data.total || 0);
      setPages(data.pages || 1);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to fetch users'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, [page, q, roleFilter, activeFilter]);

  const openCreate = () => {
    setEditingUser(null);
    setForm(EMPTY_FORM);
    setTouched({});
    setServerErrors({});
    setModalOpen(true);
  };

  const openEdit = (u) => {
    setEditingUser(u);
    setForm({
      name: u.name || '',
      email: u.email || '',
      sendInvite: false,
      password: '',
      confirmPassword: '',
      role: u.role || 'interviewer',
      department: u.department || '',
      phone: u.phone || '',
    });
    setTouched({});
    setServerErrors({});
    setModalOpen(true);
  };

  const skipPassword = Boolean(editingUser || form.sendInvite);
  const clientErrors = {
    name: validatePersonName(form.name, { label: 'Full name', min: 2, max: 80 }),
    email: validateEmail(form.email),
    password: skipPassword ? '' : validatePasswordStrength(form.password, { label: 'Initial password' }),
    confirmPassword: skipPassword
      ? ''
      : validateConfirmPassword(form.confirmPassword, form.password),
    department: validateOptionalText(form.department, { label: 'Department', max: 80 }),
    phone: validateIndianPhone(form.phone, { required: false }),
  };
  const errors = Object.keys(clientErrors).reduce(
    (acc, key) => ({ ...acc, [key]: clientErrors[key] || serverErrors[key] || '' }),
    {}
  );
  const canSave = Object.values(clientErrors).every((e) => !e);

  const handleFieldChange = (field) => (e) => {
    setForm((f) => ({ ...f, [field]: e.target.value }));
    setServerErrors((s) => ({ ...s, [field]: '' }));
  };

  const handleBlur = (field) => () => {
    setTouched((t) => ({ ...t, [field]: true }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setTouched({
      name: true,
      email: true,
      password: !skipPassword,
      confirmPassword: !skipPassword,
      department: true,
      phone: true,
    });
    if (!canSave) {
      toast.error('Please review the highlighted user fields.');
      return;
    }

    const parsedPhone = parseIndianPhone(form.phone, { required: false });
    const basePayload = {
      name: collapseSpaces(form.name),
      email: normalizeEmail(form.email),
      role: form.role,
      department: form.department.trim(),
      phone: parsedPhone.normalized,
    };

    setSaving(true);
    try {
      if (editingUser) {
        await api.put(`/users/${editingUser._id}`, basePayload);
        toast.success('User updated');
      } else if (form.sendInvite) {
        const { data } = await api.post('/users', {
          ...basePayload,
          sendInvite: true,
        });
        if (data?.emailWarning) {
          toast.error(data.emailWarning);
        } else {
          toast.success('Employee invitation sent by email');
        }
      } else {
        await api.post('/users', {
          ...basePayload,
          sendInvite: false,
          password: form.password,
          confirmPassword: form.confirmPassword,
        });
        toast.success('User account created');
      }
      setModalOpen(false);
      fetchUsers();
    } catch (err) {
      const apiFields = extractApiFieldErrors(err);
      if (Object.keys(apiFields).length > 0) setServerErrors(apiFields);
      toast.error(getErrorMessage(err, 'Failed to save user'));
    } finally {
      setSaving(false);
    }
  };

  const handleResendInvite = async (u) => {
    setResendingInviteId(u._id);
    try {
      const { data } = await api.post(`/users/${u._id}/resend-invite`);
      toast.success(data.message || 'Invitation link resent');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to resend invitation'));
    } finally {
      setResendingInviteId('');
    }
  };

  const handleStatusConfirm = async () => {
    if (!statusTarget) return;
    setUpdatingStatus(true);
    try {
      await api.patch(`/users/${statusTarget._id}/status`, { isActive: !statusTarget.isActive });
      toast.success(`User ${statusTarget.isActive ? 'deactivated' : 'activated'}`);
      setStatusTarget(null);
      fetchUsers();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to update account status'));
    } finally {
      setUpdatingStatus(false);
    }
  };

  const allowedRoles =
    currentUser?.role === 'admin' ? ['admin', 'hr', 'manager', 'interviewer'] : ['hr', 'manager', 'interviewer'];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500">Manage internal team accounts and role permissions</p>
        <button type="button" onClick={openCreate} className="btn-primary">
          <Plus className="h-4 w-4" />
          Add User
        </button>
      </div>

      <div className="card p-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={q}
            onChange={(e) => {
              setPage(1);
              setQ(e.target.value);
            }}
            placeholder="Search name, email, department..."
            className="input-field pl-9"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => {
            setPage(1);
            setRoleFilter(e.target.value);
          }}
          className="input-field"
        >
          <option value="">All Roles</option>
          {Object.entries(ROLE_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
        <select
          value={activeFilter}
          onChange={(e) => {
            setPage(1);
            setActiveFilter(e.target.value);
          }}
          className="input-field"
        >
          <option value="">All Statuses</option>
          <option value="true">Active</option>
          <option value="false">Inactive</option>
        </select>
      </div>

      {loading ? (
        <TableSkeleton rows={5} cols={6} />
      ) : users.length === 0 ? (
        <EmptyState icon={UserCog} title="No users found" description="Adjust filters or create a new user account." />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-5 py-3">User</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Joined</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => {
                  const isSelf = String(u._id) === String(currentUser?._id);
                  const adminProtected = u.role === 'admin' && currentUser?.role !== 'admin';
                  return (
                    <tr key={u._id} className="hover:bg-slate-50/60">
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-slate-900">{u.name}</p>
                        <p className="text-xs text-slate-500">{u.email}</p>
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge value={u.role} label={ROLE_LABELS[u.role] || u.role} />
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">{u.department || '—'}</td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-1">
                          <Badge value={u.isActive ? 'active' : 'inactive'} label={u.isActive ? 'Active' : 'Inactive'} />
                          {u.isInvitedPending && (
                            <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                              Invite Pending
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-500">{formatDate(u.createdAt)}</td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {u.isInvitedPending && u.isActive && (
                            <button
                              type="button"
                              disabled={resendingInviteId === u._id}
                              onClick={() => handleResendInvite(u)}
                              className="btn-secondary px-2.5 py-1 text-xs"
                              title="Resend account invitation email"
                            >
                              <Mail className="h-3.5 w-3.5 text-indigo-600" />
                              {resendingInviteId === u._id ? 'Sending...' : 'Resend Invite'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEdit(u)}
                            disabled={adminProtected}
                            className="btn-secondary px-2.5 py-1 text-xs"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setStatusTarget(u)}
                            disabled={isSelf || adminProtected}
                            className="btn-secondary px-2.5 py-1 text-xs"
                            title={isSelf ? 'Cannot deactivate yourself' : ''}
                          >
                            {u.isActive ? <UserX className="h-3.5 w-3.5 text-rose-600" /> : <UserCheck className="h-3.5 w-3.5 text-emerald-600" />}
                            {u.isActive ? 'Deactivate' : 'Activate'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination page={page} pages={pages} total={total} onPageChange={setPage} />
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editingUser ? 'Edit User' : 'Create User'}>
        <form onSubmit={handleSave} noValidate className="space-y-4">
          <div>
            <label htmlFor="user-name" className="label-text">
              Full Name *
            </label>
            <input
              id="user-name"
              type="text"
              value={form.name}
              onChange={handleFieldChange('name')}
              onBlur={handleBlur('name')}
              className={getFieldClass({ error: errors.name, touched: touched.name })}
              required
            />
            <FieldFeedback
              error={errors.name}
              valid={!errors.name && Boolean(form.name.trim())}
              touched={touched.name}
              validText="Valid name"
            />
          </div>
          <div>
            <label htmlFor="user-email" className="label-text">
              Work Email *
            </label>
            <input
              id="user-email"
              type="email"
              value={form.email}
              onChange={handleFieldChange('email')}
              onBlur={handleBlur('email')}
              className={getFieldClass({ error: errors.email, touched: touched.email })}
              required
            />
            <FieldFeedback
              error={errors.email}
              valid={!errors.email && Boolean(form.email.trim())}
              touched={touched.email}
              validText="Valid email address"
            />
          </div>
          {!editingUser && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
              <label className="flex items-start gap-2.5 cursor-pointer text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={form.sendInvite}
                  onChange={(e) => setForm((f) => ({ ...f, sendInvite: e.target.checked }))}
                  className="mt-0.5 rounded border-slate-300 text-indigo-600"
                />
                <span>
                  <strong className="text-slate-900">Send secure invitation email (recommended)</strong>
                  <span className="block text-[11px] text-slate-500">
                    Employee sets their own password via an expiring setup link — no plaintext passwords emailed.
                  </span>
                </span>
              </label>
            </div>
          )}
          {!editingUser && !form.sendInvite && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="user-password" className="label-text">
                  Initial Password *
                </label>
                <input
                  id="user-password"
                  type="password"
                  value={form.password}
                  onChange={handleFieldChange('password')}
                  onBlur={handleBlur('password')}
                  className={getFieldClass({ error: errors.password, touched: touched.password })}
                  required
                />
                <FieldFeedback
                  error={errors.password}
                  valid={!errors.password && Boolean(form.password)}
                  touched={touched.password}
                  validText="Strong password"
                  hint="8+ chars, upper, lower, digit, symbol"
                />
              </div>
              <div>
                <label htmlFor="user-confirm-password" className="label-text">
                  Confirm Password *
                </label>
                <input
                  id="user-confirm-password"
                  type="password"
                  value={form.confirmPassword}
                  onChange={handleFieldChange('confirmPassword')}
                  onBlur={handleBlur('confirmPassword')}
                  className={getFieldClass({
                    error: errors.confirmPassword,
                    touched: touched.confirmPassword,
                  })}
                  required
                />
                <FieldFeedback
                  error={errors.confirmPassword}
                  valid={!errors.confirmPassword && Boolean(form.confirmPassword)}
                  touched={touched.confirmPassword}
                  validText="Passwords match"
                />
              </div>
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="user-role" className="label-text">
                Role *
              </label>
              <select
                id="user-role"
                value={form.role}
                onChange={handleFieldChange('role')}
                className="input-field"
              >
                {allowedRoles.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="user-dept" className="label-text">
                Department
              </label>
              <input
                id="user-dept"
                type="text"
                value={form.department}
                onChange={handleFieldChange('department')}
                onBlur={handleBlur('department')}
                className={getFieldClass({ error: errors.department, touched: touched.department })}
              />
              <FieldFeedback error={errors.department} touched={touched.department} />
            </div>
          </div>
          <div>
            <label htmlFor="user-phone" className="label-text">
              Mobile Number (India)
            </label>
            <input
              id="user-phone"
              type="tel"
              value={form.phone}
              onChange={handleFieldChange('phone')}
              onBlur={handleBlur('phone')}
              placeholder="+91 98765 43210"
              className={getFieldClass({ error: errors.phone, touched: touched.phone })}
            />
            <FieldFeedback
              error={errors.phone}
              valid={!errors.phone && Boolean(form.phone.trim())}
              touched={touched.phone}
              validText="Valid 10-digit mobile number"
              hint="10 digits starting with 6–9 (optional +91 prefix)"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving || !canSave} className="btn-primary">
              {saving ? 'Saving...' : editingUser ? 'Save Changes' : 'Create Account'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        onConfirm={handleStatusConfirm}
        title={statusTarget?.isActive ? 'Deactivate User Account' : 'Activate User Account'}
        message={`Are you sure you want to ${statusTarget?.isActive ? 'deactivate' : 'activate'} ${statusTarget?.name}?`}
        confirmLabel={statusTarget?.isActive ? 'Deactivate' : 'Activate'}
        danger={Boolean(statusTarget?.isActive)}
        loading={updatingStatus}
      />
    </div>
  );
}
