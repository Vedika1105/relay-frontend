import { useState } from 'react';
import { Link } from 'react-router-dom';
import client from '../api/client';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await client.post('/users/forgot-password/', { email });
      setSent(true);
    } catch {
      setError('Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-base-100 flex items-center justify-center px-4 font-body">
      <div className="w-full max-w-sm card bg-base-200 border border-base-300">
        <div className="card-body p-6">
          <h2 className="font-display text-xl font-semibold mb-1">Reset password</h2>
          {sent ? (
            <p className="text-sm text-base-content/70">
              If that email exists, a reset link has been sent. Check your inbox (or your terminal, in dev mode).
            </p>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-3 mt-2">
              <input
                type="email"
                placeholder="Your email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="input input-bordered w-full"
              />
              {error && <p className="text-error text-xs">{error}</p>}
              <button type="submit" disabled={busy} className="btn btn-secondary w-full">
                {busy ? 'Sending…' : 'Send reset link'}
              </button>
            </form>
          )}
          <Link to="/" className="text-sm text-secondary mt-3 inline-block">Back to login</Link>
        </div>
      </div>
    </div>
  );
}