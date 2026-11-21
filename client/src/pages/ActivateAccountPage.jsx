import { useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { activateAccount } from '../features/auth/api';
import Button from '../components/ui/Button';
import { Input } from '../components/ui/Form';
import { getErrorMessage } from '../services/api';
import { toastSuccess } from '../components/ui/Toast';

/**
 * Account activation page. Public route reached from the emailed link
 * (/auth/activate/:token). User sets their password to activate the account.
 */
export default function ActivateAccountPage() {
  const navigate = useNavigate();
  const { token } = useParams();

  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!token) {
      setError('This activation link is missing its token. Contact support for help.');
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
      await activateAccount(token, newPassword);
      toastSuccess('Account activated successfully! You can now sign in.');
      navigate('/login', { replace: true });
    } catch (err) {
      const errMsg = getErrorMessage(err);
      if (errMsg.includes('expired')) {
        setError('This activation link has expired (24 hours). Please contact support to request a new activation email.');
      } else if (errMsg.includes('already activated')) {
        setError('This account is already activated. You can sign in below.');
      } else {
        setError(errMsg || 'The activation link could not be used. Please contact support.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <header className="text-center">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Activate your account</h1>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
          Welcome to UIMMS. Set a strong password, then sign in with your account.
        </p>
      </header>

      {error && (
        <div
          role="alert"
          className="mt-5 flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          <span aria-hidden="true">•</span>
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
        <Input
          label="Choose your password"
          type="password"
          name="newPassword"
          required
          minLength={8}
          autoComplete="new-password"
          autoFocus
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          placeholder="At least 8 characters"
        />

        <Input
          label="Confirm password"
          type="password"
          name="confirmPassword"
          required
          minLength={8}
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          placeholder="Repeat your password"
        />

        <p className="rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-xs leading-relaxed text-blue-800" role="note">
          <strong>Password requirements:</strong> Minimum 8 characters. Use a mix of uppercase,
          lowercase, numbers and symbols for security.
        </p>

        <Button type="submit" variant="brand" loading={submitting} size="lg" className="w-full">
          Activate account
        </Button>
      </form>

      <p className="mt-5 text-center text-sm text-slate-600">
        Already activated?{' '}
        <Link to="/login" className="font-medium text-brand-700 hover:text-brand-800 hover:underline ui-focus">
          Sign in here
        </Link>
      </p>

      <p className="mt-2 text-center text-xs text-slate-500">
        Need help? Contact your system administrator.
      </p>
    </div>
  );
}
