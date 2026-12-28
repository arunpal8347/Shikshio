const SESSION_ONLY_ROLES = new Set(['school_admin', 'super_admin']);
const KEYS = ['access_token', 'refresh_token', 'user', 'must_change_password'];
const WARNING_KEY = 'shikshio_session_warning';

function isSessionOnlyRole(role) {
  return SESSION_ONLY_ROLES.has(role);
}

export function getAuthItem(key) {
  return sessionStorage.getItem(key) ?? localStorage.getItem(key);
}

export function saveAuthSession({ accessToken, refreshToken, user, mustChangePassword }) {
  // Always clear both storages first so stale roles never collide
  clearAuthStorage();
  const target = isSessionOnlyRole(user?.role) ? sessionStorage : localStorage;
  if (accessToken) target.setItem('access_token', accessToken);
  if (refreshToken) target.setItem('refresh_token', refreshToken);
  if (user) target.setItem('user', JSON.stringify(user));
  target.setItem('must_change_password', mustChangePassword ? 'true' : 'false');
}

export function updateAuthTokens({ accessToken, refreshToken }) {
  const inSession = sessionStorage.getItem('user') !== null || sessionStorage.getItem('access_token') !== null;
  const target = inSession ? sessionStorage : localStorage;
  if (accessToken) target.setItem('access_token', accessToken);
  if (refreshToken) target.setItem('refresh_token', refreshToken);
}

export function setMustChangePasswordFlag(val) {
  const inSession = sessionStorage.getItem('user') !== null;
  const target = inSession ? sessionStorage : localStorage;
  target.setItem('must_change_password', val ? 'true' : 'false');
}

export function clearAuthStorage() {
  for (const k of KEYS) {
    sessionStorage.removeItem(k);
    localStorage.removeItem(k);
  }
}

export function setSessionWarning(message) {
  if (message) {
    sessionStorage.setItem(WARNING_KEY, message);
  }
}

export function consumeSessionWarning() {
  const msg = sessionStorage.getItem(WARNING_KEY);
  if (msg) sessionStorage.removeItem(WARNING_KEY);
  return msg || '';
}
