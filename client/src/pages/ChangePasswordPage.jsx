import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';
import { changePassword, clearLocalSession } from '../features/auth/api';
import Card, { CardBody, CardHeader } from '../components/ui/Card';
import PageHeader from '../components/ui/PageHeader';
import Button from '../components/ui/Button';
import { Input } from '../components/ui/Form';
import { getErrorMessage } from '../services/api';
import { toastSuccess } from '../components/ui/Toast';

/**
 * Change password (Phase 3). Authenticated + rate-limited. On success the
 * server revokes every refresh session for this account, so the user is
 * signed out locally and returned to the login page.
 */
export default function ChangePasswordPage() {
  const navigate = useNavigate();
  const logout = useAuthStore((s) => s.logout);
  const mustChangePassword = useAuthStore((s) => s.user?.mustChangePassword);

  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.newPassword !== form.confirm) {
      setError('New passwords do not match.');
      return;
    }
    if (form.newPassword.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    setSubmitting(true);
    try {
      await changePassword({ currentPassword: form.currentPassword, newPassword: form.newPassword });
      clearLocalSession();
      await logout().catch(() => {});
      toastSuccess('Password changed. Please sign in again.');
      navigate('/login', { replace: true });
    } catch (err) {
      setError(getErrorMessage(err) || 'Password change failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Change password"
        subtitle={mustChangePassword
          ? 'Your account uses a temporary password. Set a new password to continue.'
          : 'You will be signed out after a successful change.'}
      />

      <Card className="max-w-xl">
        <CardHeader title="Account security" subtitle="Pick a strong, unused password." />
        <CardBody>
          {error && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
            >
              <span aria-hidden="true">•</span>
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <Input
              label="Current password"
              type="password"
              name="currentPassword"
              required
              autoComplete="current-password"
              autoFocus
              value={form.currentPassword}
              onChange={(e) => setForm({ ...form, currentPassword: e.target.value })}
            />
            <Input
              label="New password"
              type="password"
              name="newPassword"
              required
              minLength={8}
              autoComplete="new-password"
              value={form.newPassword}
              onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
              placeholder="At least 8 characters"
              hint="Use a mix of letters, numbers and symbols."
            />
            <Input
              label="Confirm new password"
              type="password"
              name="confirmPassword"
              required
              minLength={8}
              autoComplete="new-password"
              value={form.confirm}
              onChange={(e) => setForm({ ...form, confirm: e.target.value })}
              placeholder="Repeat your new password"
            />
            <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
              <Button type="submit" variant="brand" loading={submitting}>
                Change password
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>
    </div>
  );
}
