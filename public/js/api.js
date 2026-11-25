// public/js/api.js
// One place for every fetch() call. Pages import functions from here.

import { getToken, clearSession } from './auth.js';

const API_BASE = '/api';

/**
 * Shared fetch wrapper:
 * - sends JSON and the Bearer token when available,
 * - throws a useful Error when the API returns 4xx/5xx,
 * - clears the session and redirects on 401,
 * - always returns parsed data for successful requests.
 */
async function request(path = '/', options = {}) {
  const token = getToken();

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {})
    }
  });

  // Parse JSON defensively in case the server returns an empty body.
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const error = new Error(data?.message || `Request failed with status ${response.status}`);
    error.status = response.status;
    error.details = data?.errors || [];

    if (response.status === 401 && !path.startsWith('/auth/login')) {
      clearSession();
      const page = window.location.pathname.split('/').pop() || 'index.html';
      if (page !== 'login.html') {
        window.location.href = `login.html?next=${encodeURIComponent(`${page}${window.location.search}`)}`;
      }
    }

    throw error;
  }

  return data;
}

/** Build a query string from an object, skipping empty filter values. */
function toQueryString(params) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== '' && value !== undefined && value !== null) {
      query.set(key, value);
    }
  });
  return query.toString();
}

/* ---------- Items ---------- */

export async function getItems(params = {}) {
  const query = toQueryString(params);
  return request(`/items${query ? `?${query}` : ''}`);
}

export async function getItem(id) {
  return request(`/items/${encodeURIComponent(id)}`);
}

export async function createItem(payload) {
  return request('/items', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export async function updateItem(id, payload) {
  return request(`/items/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(payload)
  });
}

export async function deleteItem(id) {
  return request(`/items/${encodeURIComponent(id)}`, {
    method: 'DELETE'
  });
}

export async function getMyItems() {
  return request('/items/mine');
}

/* ---------- Admin ---------- */

export async function getAdminItems(params = {}) {
  const query = toQueryString(params);
  return request(`/admin/items${query ? `?${query}` : ''}`);
}

export async function updateAdminItemStatus(id, status) {
  return request(`/admin/items/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status })
  });
}

export async function deleteAdminItem(id) {
  return request(`/admin/items/${encodeURIComponent(id)}`, {
    method: 'DELETE'
  });
}

export async function getAdminClaims(status = '') {
  const query = toQueryString({ status });
  return request(`/admin/claims${query ? `?${query}` : ''}`);
}

export async function getAdminUsers() {
  return request('/admin/users');
}

export async function getAdminStats() {
  return request('/admin/stats');
}

/* ---------- Authentication ---------- */

export async function registerUser(payload) {
  return request('/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export async function loginUser(payload) {
  return request('/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

/* ---------- Claims ---------- */

export async function submitClaim(itemId, message) {
  return request(`/items/${encodeURIComponent(itemId)}/claims`, {
    method: 'POST',
    body: JSON.stringify({ message })
  });
}

export async function getMyClaims() {
  return request('/claims/mine');
}

export async function getClaims(status = '') {
  const query = toQueryString({ status });
  return request(`/claims${query ? `?${query}` : ''}`);
}

export async function getItemClaims(itemId) {
  return request(`/items/${encodeURIComponent(itemId)}/claims`);
}

export async function reviewClaim(claimId, status) {
  return request(`/claims/${encodeURIComponent(claimId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ status })
  });
}

export async function markReturned(itemId) {
  return request(`/items/${encodeURIComponent(itemId)}/returned`, {
    method: 'PATCH',
    body: JSON.stringify({})
  });
}
