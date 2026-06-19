import axios from 'axios';

// Reads from .env (VITE_API_URL) so the same code works against your local
// Django server during development and your deployed Railway backend in
// production — just one env var changes, no code changes, same pattern as
// the backend's own Redis/email switches.
export const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';

const client = axios.create({
  baseURL: `${API_URL}/api`,
});

// Attach the access token to every outgoing request automatically,
// instead of repeating this in every single API call.
client.interceptors.request.use((config) => {
  const token = localStorage.getItem('access_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default client;

// Django returns avatar paths as relative URLs (e.g. /media/avatars/x.png)
// since the backend doesn't build absolute URIs for them. The browser
// would try to load that from the frontend's own origin otherwise, so
// this prefixes it with the backend's actual origin instead.
export function avatarUrl(path) {
  if (!path) return null;
  return path.startsWith('http') ? path : `${API_URL}${path}`;
}

// Converts the same base URL into a ws:// or wss:// URL for the chat
// WebSocket connection, since http(s) and ws(s) only differ by protocol.
export function buildWsUrl(channelId) {
  const token = localStorage.getItem('access_token');
  const wsProtocol = API_URL.startsWith('https') ? 'wss' : 'ws';
  const host = API_URL.replace(/^https?:\/\//, '');
  return `${wsProtocol}://${host}/ws/chat/${channelId}/?token=${token}`;
}