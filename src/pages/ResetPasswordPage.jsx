import { useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import client from '../api/client';

export default function ResetPasswordPage() {
  const { uid, token } = useParams();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await client.post('/users/reset-password/', { uid, token, password });
      navigate('/');
    } catch {
      setError('This link may have expired. Request a new one.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-base-100 flex items-center justify-center px-4 font-body">
      <div className="w-full max-w-sm card bg-base-200 border border-base-300">
        <div className="card-body p-6">
          <h2 className="font-display text-xl font-semibold mb-3">Set a new password</h2>
          <form onSubmit={handleSubmit} className="flex flex-col gap-3">
            <input
              type="password"
              placeholder="New password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="input input-bordered w-full"
            />
            <input
              type="password"
              placeholder="Confirm new password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              required
              className="input input-bordered w-full"
            />
            {error && <p className="text-error text-xs">{error}</p>}
            <button type="submit" disabled={busy} className="btn btn-secondary w-full">
              {busy ? 'Saving…' : 'Save new password'}
            </button>
          </form>
          <Link to="/" className="text-sm text-secondary mt-3 inline-block">Back to login</Link>
        </div>
      </div>
    </div>
  );
}