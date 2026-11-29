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
  const page = window.location.pathname.split('/').pop() || 'index.html';
  const current = (href) => (href === page ? ' aria-current="page"' : '');

  if (!getToken() || !user) {
    container.innerHTML = `
      <a href="login.html"${current('login.html')}>Log in</a>
      <a class="btn btn-secondary btn-sm" href="register.html">Register</a>
    `;
    return;
  }

  const adminLink =
    user.role === 'admin' ? `<a href="admin.html"${current('admin.html')}>Admin</a>` : '';
  const letters = String(user.name || '?')
    .trim()
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  container.innerHTML = `
    <a href="dashboard.html"${current('dashboard.html')}>My Dashboard</a>
    ${adminLink}
    <span class="nav-user" title="${escapeHtml(user.email)}">
      <span class="avatar" aria-hidden="true">${escapeHtml(letters)}</span>
      <span class="nav-user-name">${escapeHtml(user.name)}</span>
    </span>
    <button class="nav-logout" id="logout-button" type="button">Log out</button>
  `;

  const logoutButton = document.getElementById('logout-button');
  if (logoutButton) logoutButton.addEventListener('click', logout);
}

/** Wire up the mobile hamburger menu if the toggle button is present. */
function initMobileNav() {
  const toggle = document.getElementById('nav-toggle');
  const nav = document.getElementById('site-nav');
  if (!toggle || !nav || toggle.dataset.bound) return;

  toggle.dataset.bound = 'true';
  toggle.addEventListener('click', () => {
    const isOpen = nav.classList.toggle('is-open');
    toggle.setAttribute('aria-expanded', String(isOpen));
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && nav.classList.contains('is-open')) {
      nav.classList.remove('is-open');
      toggle.setAttribute('aria-expanded', 'false');
      toggle.focus();
    }
  });
}

/** Render immediately, then quietly verify the token and render again if needed. */
export async function initNav() {
  initMobileNav();
  renderNav();
  await refreshSession();
  renderNav();
}
