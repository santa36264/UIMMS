import { useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { resetPassword } from '../features/auth/api';
import Button from '../components/ui/Button';
import { Input } from '../components/ui/Form';
import { getErrorMessage } from '../services/api';
import { toastSuccess } from '../components/ui/Toast';

/**
 * Reset password (Phase 3). Public route reached from the emailed link
 * (/reset-password?token=...). The token is single-use; success signs the
 * user in with the new password.
 */
export default function ResetPasswordPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';

  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!token) {
      setError('This reset link is missing its token. Request a new one.');
      return;
    }
    if (newPassword !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    if (newPassword.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    setSubmitting(true);
    try {
      await resetPassword(token, newPassword);
      toastSuccess('Password reset. Sign in with your new password.');
      navigate('/login', { replace: true });
    } catch (err) {
      setError(getErrorMessage(err) || 'The reset link could not be used.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <h1 className="text-center text-2xl font-bold tracking-tight text-slate-900">Set a new password</h1>
      <p className="mb-5 text-center text-sm text-slate-500">
        Choose a strong password you have not used before.
      </p>

      {error && (
        <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="New password"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          placeholder="At least 8 characters"
        />
        <Input
          label="Confirm new password"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          placeholder="Repeat your new password"
        />
        <Button type="submit" variant="brand" loading={submitting} size="lg" className="w-full">
          Reset password
        </Button>
      </form>

      <p className="mt-4 text-center text-sm">
        <Link to="/login" className="text-brand-600 hover:text-brand-700">Back to sign in</Link>
      </p>
    </div>
  );
}