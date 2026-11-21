// public/js/auth.js
// Token storage, login redirects and the shared dynamic navigation.

import { escapeHtml } from './utils.js';

const TOKEN_KEY = 'clf_token';
const USER_KEY = 'clf_user';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setSession(token, user) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    clearSession();
    return null;
  }
}

export function isLoggedIn() {
  return Boolean(getToken());
}

/** JWT logout is client-side only: delete the saved token and go home. */
export function logout() {
  clearSession();
  window.location.href = 'index.html';
}

/**
 * Send a logged-out visitor to login.html and remember where to return.
 * Example: report.html?step=2 is restored after a successful login.
 */
export function requireLogin(returnTo = '') {
  if (getToken()) return true;

  const page = window.location.pathname.split('/').pop() || 'index.html';
  const next = returnTo || `${page}${window.location.search}`;
  window.location.href = `login.html?next=${encodeURIComponent(next)}`;
  return false;
}

/** Only allow a local .html page from ?next=, never an external URL. */
export function getSafeNext() {
  const next = new URLSearchParams(window.location.search).get('next') || 'index.html';
  return /^[\w.-]+\.html(?:\?[^#]*)?$/.test(next) && !next.startsWith('//') ? next : 'index.html';
}

/** Re-check the token with the server; returns the fresh user or null. */
export async function refreshSession() {
  const token = getToken();
  if (!token) return null;

  try {
    const response = await fetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${token}` }
    });

    if (response.status === 401 || response.status === 403) {
      clearSession();
      return null;
    }
    if (!response.ok) return getStoredUser();

    const data = await response.json();
    setSession(token, data.user);
    return data.user;
  } catch {
    // Network problem: keep the stored session so a temporary outage does not log users out.
    return getStoredUser();
  }
}

/** Replace the login placeholder in the header with real session links. */
export function renderNav() {
  const container = document.getElementById('nav-auth');
  if (!container) return;

  const user = getStoredUser();

  if (!getToken() || !user) {
    container.innerHTML = `
      <a href="login.html">Login</a>
      <a class="nav-register" href="register.html">Register</a>
    `;
    return;
  }

  const adminLink =
    user.role === 'admin' ? '<a href="admin.html">Admin</a>' : '';

  container.innerHTML = `
    <span class="nav-user" title="${escapeHtml(user.email)}">Hi, ${escapeHtml(user.name)}</span>
    <a href="dashboard.html">My Dashboard</a>
    ${adminLink}
    <button class="nav-logout" id="logout-button" type="button">Logout</button>
  `;

  const logoutButton = document.getElementById('logout-button');
  if (logoutButton) logoutButton.addEventListener('click', logout);
}

/** Render immediately, then quietly verify the token and render again if needed. */
export async function initNav() {
  renderNav();
  await refreshSession();
  renderNav();
}
