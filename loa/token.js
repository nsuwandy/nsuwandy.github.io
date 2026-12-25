// The saved lostark.bible login, shared by every page here.
export const BIBLE = 'https://lostark.bible';
const TOKEN_KEY = 'loa.token';

export const saveToken = (token, seconds) =>
  localStorage.setItem(TOKEN_KEY, JSON.stringify({ token, expiresAt: Date.now() + seconds * 1000 }));
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

export function readToken() {
  try {
    const saved = JSON.parse(localStorage.getItem(TOKEN_KEY));
    if (saved?.expiresAt > Date.now()) return saved.token;
  } catch {}
  clearToken();
  return null;
}

export const callApi = (path) =>
  fetch(`${BIBLE}/api/oauth/${path}`, { headers: { Authorization: `Bearer ${readToken()}` } });
