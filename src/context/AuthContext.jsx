import { createContext, useContext, useState, useEffect } from 'react';
import client from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Runs once when the app first loads — if a token exists from a
  // previous session, try to restore who the user is automatically.
  useEffect(() => {
    const token = localStorage.getItem('access_token');
    if (!token) {
      setLoading(false);
      return;
    }
    client.get('/users/profile/')
      .then((res) => setUser(res.data))
      .catch(() => {
        localStorage.removeItem('access_token');
        localStorage.removeItem('refresh_token');
      })
      .finally(() => setLoading(false));
  }, []);

  async function login(email, password) {
    const res = await client.post('/users/login/', { email, password });
    localStorage.setItem('access_token', res.data.tokens.access);
    localStorage.setItem('refresh_token', res.data.tokens.refresh);
    setUser(res.data.user);
  }

  async function register(username, email, password, confirm_password) {
    await client.post('/users/register/', { username, email, password, confirm_password });
    // backend sends a verification email rather than tokens on register,
    // so we log in right after instead of expecting tokens back here.
    await login(email, password);
  }

  async function logout() {
    const refresh = localStorage.getItem('refresh_token');
    try {
      await client.post('/users/logout/', { refresh });
    } catch {
      // even if the request fails, still clear the local session
    }
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    setUser(null);
  }

  // Lets any component update the cached user object directly after a
  // successful profile edit, without re-fetching the whole profile again.
  function updateUser(updates) {
    setUser((u) => ({ ...u, ...updates }));
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
}
export function useAuth() {
  return useContext(AuthContext);
}