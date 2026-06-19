import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const USERNAME_REGEX = /^[a-zA-Z][a-zA-Z0-9_-]{2,29}$/;
const BRAND_TAGLINE = 'Real-time chat, voice, and video for the communities that matter to you.';

function getPasswordStrength(pw) {
  if (!pw) return null;
  let score = 0;
  if (pw.length >= 8) score++;
  if (/[A-Z]/.test(pw)) score++;
  if (/[a-z]/.test(pw)) score++;
  if (/[0-9]/.test(pw) || /[^A-Za-z0-9]/.test(pw)) score++;
  if (score <= 1) return { pct: 30, bar: 'bg-error', text: 'text-error', label: 'Weak' };
  if (score <= 3) return { pct: 65, bar: 'bg-warning', text: 'text-warning', label: 'Medium strength' };
  return { pct: 100, bar: 'bg-success', text: 'text-success', label: 'Strong' };
}

export default function AuthPage() {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ username: '', email: '', password: '', confirm_password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { login, register } = useAuth();
  const navigate = useNavigate();

  function update(field) {
    return (e) => setForm((f) => ({ ...f, [field]: e.target.value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'login') {
        await login(form.email, form.password);
      } else {
        await register(form.username, form.email, form.password, form.confirm_password);
      }
      navigate('/dashboard');
    } catch (err) {
      const data = err?.response?.data;
      const message = typeof data === 'object' ? Object.values(data).flat().join(' ') : 'Something went wrong.';
      setError(message || 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  }

  const usernameValid = mode === 'register' && form.username ? USERNAME_REGEX.test(form.username) : null;
  const strength = mode === 'register' ? getPasswordStrength(form.password) : null;

  return (
    <div className="min-h-screen flex font-body">
      <div
        className="hidden md:flex flex-1 flex-col justify-center px-16"
        style={{ background: 'linear-gradient(135deg, #3C3489 0%, #72243E 55%, #1A1730 100%)' }}
      >
        <span
          className="font-display text-4xl font-semibold mb-4 opacity-0"
          style={{ color: 'white', animation: 'logoPop 0.7s cubic-bezier(0.34, 1.56, 0.64, 1) forwards' }}
        >
          Relay
        </span>
        <p className="leading-relaxed max-w-md text-lg" style={{ color: 'rgba(255,255,255,0.8)' }}>
          {BRAND_TAGLINE.split(' ').map((w, i) => (
            <span
              key={i}
              className="inline-block opacity-0"
              style={{ animation: 'wordIn 0.6s ease forwards', animationDelay: `${0.4 + i * 0.06}s`, marginRight: '0.3em' }}
            >
              {w}
            </span>
          ))}
        </p>
      </div>

      <div
        className="flex-1 flex items-center justify-center px-4 bg-base-100 opacity-0"
        style={{ animation: 'panelIn 0.6s ease forwards' }}
      >
        <div className="w-full max-w-md">
          <div className="mb-8 text-center md:hidden">
            <span className="font-display text-3xl font-semibold">Relay</span>
            <p className="text-base-content/60 text-base mt-1">Servers, channels, and real-time chat.</p>
          </div>

          <div className="card bg-base-200 border border-base-300">
            <div className="card-body p-8">
              <div className="flex gap-6 mb-6 border-b border-base-300">
                <button
                  onClick={() => setMode('login')}
                  className="pb-3 text-base font-medium"
                  style={{
                    color: mode === 'login' ? 'white' : 'rgba(255,255,255,0.45)',
                    borderBottom: mode === 'login' ? '2px solid #AFA9EC' : '2px solid transparent',
                  }}
                >
                  Log in
                </button>
                <button
                  onClick={() => setMode('register')}
                  className="pb-3 text-base font-medium"
                  style={{
                    color: mode === 'register' ? 'white' : 'rgba(255,255,255,0.45)',
                    borderBottom: mode === 'register' ? '2px solid #AFA9EC' : '2px solid transparent',
                  }}
                >
                  Sign up
                </button>
              </div>

              <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                {mode === 'register' && (
                  <div>
                    <input
                      placeholder="Username"
                      value={form.username}
                      onChange={update('username')}
                      required
                      className="input input-bordered input-lg w-full text-base"
                    />
                    {usernameValid !== null && (
                      <p className={`text-sm mt-1.5 ${usernameValid ? 'text-success' : 'text-error'}`}>
                        {usernameValid ? 'Looks good' : 'Must start with a letter, 3-30 characters'}
                      </p>
                    )}
                  </div>
                )}
                <input
                  type="email"
                  placeholder="Email"
                  value={form.email}
                  onChange={update('email')}
                  required
                  className="input input-bordered input-lg w-full text-base"
                />
                <div>
                  <input
                    type="password"
                    placeholder="Password"
                    value={form.password}
                    onChange={update('password')}
                    required
                    className="input input-bordered input-lg w-full text-base"
                  />
                  {strength && (
                    <>
                      <div className="h-1.5 bg-base-300 rounded-full overflow-hidden mt-2">
                        <div
                          className={`h-full ${strength.bar} transition-all duration-300`}
                          style={{ width: `${strength.pct}%` }}
                        />
                      </div>
                      <p className={`text-sm mt-1 ${strength.text}`}>{strength.label}</p>
                    </>
                  )}
                </div>
                {mode === 'register' && (
                  <input
                    type="password"
                    placeholder="Confirm password"
                    value={form.confirm_password}
                    onChange={update('confirm_password')}
                    required
                    className="input input-bordered input-lg w-full text-base"
                  />
                )}

                {error && <p className="text-error text-sm">{error}</p>}

                <button
                  type="submit"
                  disabled={busy}
                  className="btn border-none w-full mt-2"
                  style={{
                    background: 'linear-gradient(90deg, #7F77DD, #D4537E)',
                    color: 'white',
                    padding: '14px',
                    height: 'auto',
                    fontSize: '17px',
                  }}
                >
                  {busy ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Create account'}
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}