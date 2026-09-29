import { useState } from 'react';
import { Link } from 'react-router-dom';
import { forgotPassword } from '../features/auth/api';
import Button from '../components/ui/Button';
import { Input } from '../components/ui/Form';
import { getErrorMessage } from '../services/api';

/**
 * Forgot password (Phase 3). Always shows a generic confirmation to prevent
 * account enumeration. In development the API echoes the reset link when no
 * SMTP host is configured — surfaced here as a convenience banner.
 */
export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [resetUrl, setResetUrl] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const data = await forgotPassword(email);
      setSent(true);
      if (data && data.resetUrl) setResetUrl(data.resetUrl);
    } catch (err) {
      setError(getErrorMessage(err) || 'Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (sent) {
    return (
      <div>
        <h1 className="text-center text-2xl font-bold tracking-tight text-slate-900">Check your email</h1>
        <p className="mt-1.5 text-center text-sm text-slate-500">
          If an account exists for <span className="font-medium text-slate-700">{email}</span>, a
          password reset link is on its way.
        </p>
        {resetUrl && (
          <div className="mb-4 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            Development build: no mail server is configured, so here is your reset link.
            <a href={resetUrl} className="ml-1 font-medium underline">{resetUrl}</a>
          </div>
        )}
        <p className="text-center text-sm">
          <Link to="/login" className="text-brand-600 hover:text-brand-700">Back to sign in</Link>
        </p>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-center text-2xl font-bold tracking-tight text-slate-900">Reset your password</h1>
      <p className="mb-5 text-center text-sm text-slate-500">
        Enter your account email and we will send you a reset link.
      </p>

      {error && (
        <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Email address"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@university.edu"
        />
        <Button type="submit" variant="brand" loading={submitting} size="lg" className="w-full">
          Send reset link
        </Button>
      </form>

      <p className="mt-4 text-center text-sm">
        Remembered it?{' '}
        <Link to="/login" className="text-brand-600 hover:text-brand-700">Sign in</Link>
      </p>
    </div>
  );
}