import { useEffect, useState } from 'react';
import { resendActivationEmail } from './api';
import Button from '../../components/ui/Button';
import { getErrorMessage } from '../../services/api';
import { toastSuccess } from '../../components/ui/Toast';

export default function ActivationEmailNotice({ email, accountType, onSent }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setError('');
  }, [email]);

  if (!email) return null;

  const resend = async () => {
    setBusy(true);
    setError('');
    try {
      await resendActivationEmail(email);
      onSent();
      toastSuccess('Activation email sent.');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
      <div>
        <p>{accountType} created, but its activation email could not be delivered to {email}.</p>
        {error && <p className="mt-1 text-red-700">{error}</p>}
      </div>
      <Button variant="secondary" size="sm" onClick={resend} loading={busy}>
        Resend activation email
      </Button>
    </div>
  );
}
