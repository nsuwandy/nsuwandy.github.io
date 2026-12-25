// "Login with lostark.bible": OAuth 2.0 authorization code flow with PKCE.
// Docs: https://lostark.bible/help/oauth-api
//
// Client IDs come from https://lostark.bible/me/apps. Register the app as
// "public", so there is no client secret. Never put a secret in this file.
const PRODUCTION_CLIENT_ID = '';
const DEVELOPMENT_CLIENT_ID = '';

const BIBLE = 'https://lostark.bible';
const SCOPE = 'identify';
const TOKEN_KEY = 'loa.token';
const PENDING_KEY = 'loa.pendingLogin';

const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
const clientId = isLocal ? DEVELOPMENT_CLIENT_ID : PRODUCTION_CLIENT_ID;
// Must exactly match a redirect URI registered for the client.
const redirectUri = `${location.origin}/loa/`;

const loginButton = document.getElementById('login');
const logoutButton = document.getElementById('logout');
const userLabel = document.getElementById('user');
const statusLine = document.getElementById('status');

const base64url = (bytes) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const randomString = () => base64url(crypto.getRandomValues(new Uint8Array(32)));

function postForm(path, fields) {
  return fetch(BIBLE + path, { method: 'POST', body: new URLSearchParams(fields) });
}

function readToken() {
  try {
    const saved = JSON.parse(localStorage.getItem(TOKEN_KEY));
    if (saved?.expiresAt > Date.now()) return saved.token;
  } catch {}
  localStorage.removeItem(TOKEN_KEY);
  return null;
}

async function startLogin() {
  if (!clientId) {
    statusLine.textContent = "Login isn't set up yet.";
    return;
  }
  loginButton.disabled = true;
  const verifier = randomString();
  const state = randomString();
  sessionStorage.setItem(PENDING_KEY, JSON.stringify({ verifier, state }));
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  location.assign(`${BIBLE}/oauth/authorize?${new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: SCOPE,
    state,
    code_challenge: base64url(new Uint8Array(digest)),
    code_challenge_method: 'S256',
  })}`);
}

// Handles the redirect back from lostark.bible, if this page load is one.
async function finishLogin() {
  const params = new URLSearchParams(location.search);
  if (!params.has('code') && !params.has('error')) return;

  const pending = JSON.parse(sessionStorage.getItem(PENDING_KEY));
  sessionStorage.removeItem(PENDING_KEY);
  history.replaceState(null, '', location.pathname);

  if (!pending || params.get('state') !== pending.state) throw new Error('State mismatch');
  if (params.get('error') === 'access_denied') {
    statusLine.textContent = 'Login canceled.';
    return;
  }
  if (params.has('error')) throw new Error(params.get('error'));

  const response = await postForm('/oauth/token', {
    grant_type: 'authorization_code',
    code: params.get('code'),
    redirect_uri: redirectUri,
    client_id: clientId,
    code_verifier: pending.verifier,
  });
  if (!response.ok) throw new Error(`Token request failed: ${response.status}`);
  const { access_token: token, expires_in: seconds } = await response.json();
  localStorage.setItem(TOKEN_KEY, JSON.stringify({ token, expiresAt: Date.now() + seconds * 1000 }));
}

async function showUser() {
  const token = readToken();
  if (!token) return;
  const response = await fetch(`${BIBLE}/api/oauth/user`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (response.status === 401) {
    localStorage.removeItem(TOKEN_KEY);
    statusLine.textContent = 'Your login expired. Please log in again.';
    return;
  }
  if (!response.ok) throw new Error(`User request failed: ${response.status}`);
  const user = await response.json();
  // The docs list these fields without giving their exact spelling.
  userLabel.textContent = user.globalName || user.global_name || user.username || 'Logged in';
  userLabel.hidden = logoutButton.hidden = false;
  loginButton.hidden = true;
}

function logOut() {
  const token = readToken();
  localStorage.removeItem(TOKEN_KEY);
  userLabel.hidden = logoutButton.hidden = true;
  loginButton.hidden = false;
  if (token) postForm('/oauth/revoke', { token, client_id: clientId }).catch(console.error);
}

loginButton.addEventListener('click', startLogin);
logoutButton.addEventListener('click', logOut);

try {
  await finishLogin();
  await showUser();
} catch (error) {
  console.error(error);
  statusLine.textContent = 'Login failed. Please try again.';
}
