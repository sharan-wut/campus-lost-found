// public/js/admin.js
// Admin-only dashboard: live stats, Chart.js charts and management tables.

import {
  getAdminItems,
  updateAdminItemStatus,
  deleteAdminItem,
  getAdminClaims,
  getAdminUsers,
  getAdminStats,
  reviewClaim
} from './api.js';
import { initNav, refreshSession, requireLogin } from './auth.js';
import { renderClaimsList, bindReviewButtons } from './claims.js';
import { renderAdminCharts, showChartsUnavailable } from './charts.js';
import { icon } from './icons.js';
import { escapeHtml, formatDate, renderStatusPill, initials } from './utils.js';

const ITEM_STATUSES = ['open', 'claimed', 'returned'];

const feedback = document.getElementById('admin-feedback');
const statItems = document.getElementById('stat-items');
const statUsers = document.getElementById('stat-users');
const statClaims = document.getElementById('stat-claims');
const statPending = document.getElementById('stat-pending');
const itemsBody = document.getElementById('items-table-body');
const itemsPageInfo = document.getElementById('items-page-info');
const itemsPrev = document.getElementById('items-prev');
const itemsNext = document.getElementById('items-next');
const claimsContainer = document.getElementById('pending-claims');
const claimCount = document.getElementById('claim-count');
const claimFilter = document.getElementById('claim-status-filter');
const usersBody = document.getElementById('users-table-body');

let currentPage = 1;
let currentFilters = {};

initNav();

function showFeedback(message, kind = 'success') {
  if (!feedback) return;
  feedback.className = `form-feedback feedback-${kind}`;
  feedback.textContent = message;
  feedback.hidden = false;
}

function renderState(container, title, message, colspan = 1) {
  container.innerHTML = `
    <tr>
      <td colspan="${colspan}">
        <div class="state">
          <h3>${escapeHtml(title)}</h3>
          <p>${escapeHtml(message)}</p>
        </div>
      </td>
    </tr>
  `;
}

function titleCase(value) {
  return String(value || '').replace(/^./, (letter) => letter.toUpperCase());
}

/** Update the four numbers and hand the aggregation result to charts.js. */
async function loadStats() {
  try {
    // api.js already returns the parsed JSON body, so use it directly.
    const stats = await getAdminStats();
    const totals = stats.totals || {};
    statItems.textContent = totals.items ?? 0;
    statUsers.textContent = totals.users ?? 0;
    statClaims.textContent = totals.claims ?? 0;
    statPending.textContent = totals.pendingClaims ?? 0;
    // charts.js destroys old instances before redrawing, so refreshes never stack charts.
    renderAdminCharts(stats);
  } catch (error) {
    [statItems, statUsers, statClaims, statPending].forEach((node) => {
      node.textContent = '—';
    });
    showChartsUnavailable('Statistics are unavailable. Please try again.');
    showFeedback(error.message || 'Could not load statistics.', 'error');
  }
}

async function loadItems() {
  const params = { page: currentPage, limit: 10, ...currentFilters };
  Object.keys(params).forEach((key) => {
    if (params[key] === '') delete params[key];
  });

  try {
    const result = await getAdminItems(params);
    const items = result.items || [];
    const pagination = result.pagination || { page: 1, pages: 1, total: items.length };

    itemsPageInfo.textContent = `${items.length} of ${pagination.total} · page ${pagination.page}/${pagination.pages}`;
    itemsPrev.disabled = pagination.page <= 1;
    itemsNext.disabled = pagination.page >= pagination.pages;

    if (!items.length) {
      renderState(itemsBody, 'No items found', 'Try clearing the filters.', 6);
      return;
    }

    itemsBody.innerHTML = items
      .map((item) => {
        const itemId = String(item._id);
        const statusOptions = ITEM_STATUSES.map(
          (status) =>
            `<option value="${status}"${item.status === status ? ' selected' : ''}>${titleCase(status)}</option>`
        ).join('');

        return `
          <tr>
            <td>
              <a href="item.html?id=${encodeURIComponent(itemId)}">${escapeHtml(item.title)}</a>
              <small class="table-sub">${titleCase(item.type)} · ${escapeHtml(item.category)}</small>
            </td>
            <td>${escapeHtml(item.location)}</td>
            <td>${renderStatusPill(item.status)}</td>
            <td>${escapeHtml(formatDate(item.date))}</td>
            <td>
              <select data-item-status data-id="${escapeHtml(itemId)}" data-previous="${escapeHtml(item.status)}" aria-label="Change status for ${escapeHtml(item.title)}">
                ${statusOptions}
              </select>
            </td>
            <td>
              <div class="cell-actions">
                <button class="btn btn-danger btn-sm" type="button" data-delete-item data-id="${escapeHtml(itemId)}" aria-label="Delete ${escapeHtml(item.title)}">${icon('trash')}Delete</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');
  } catch (error) {
    renderState(itemsBody, 'Could not load items', error.message, 6);
  }
}

async function loadClaims() {
  try {
    const result = await getAdminClaims(claimFilter.value);
    // /api/admin/claims returns a bare array, not a { data } wrapper.
    const claims = Array.isArray(result) ? result : [];
    claimCount.textContent = `${claims.length} claim${claims.length === 1 ? '' : 's'}`;

    claimsContainer.innerHTML = renderClaimsList(claims, {
      canReview: true,
      showClaimant: true
    });

    bindReviewButtons(claimsContainer, async (claimId, status) => {
      await reviewClaim(claimId, status);
      showFeedback(`Claim ${status}.`);
      await Promise.all([loadClaims(), loadItems(), loadStats()]);
    });
  } catch (error) {
    claimCount.textContent = '—';
    claimsContainer.innerHTML = `<div class="state state-error"><h3>Could not load claims</h3><p>${escapeHtml(error.message)}</p></div>`;
  }
}

async function loadUsers() {
  try {
    const result = await getAdminUsers();
    // /api/admin/users also returns a bare array.
    const users = Array.isArray(result) ? result : [];

    if (!users.length) {
      renderState(usersBody, 'No users found', 'Registered users appear here.', 4);
      return;
    }

    usersBody.innerHTML = users
      .map(
        (user) => `
          <tr>
            <td><span class="cell-user"><span class="avatar" aria-hidden="true">${initials(user.name)}</span>${escapeHtml(user.name)}</span></td>
            <td>${escapeHtml(user.email)}</td>
            <td><span class="role-pill ${user.role === 'admin' ? 'role-pill--admin' : ''}">${escapeHtml(user.role)}</span></td>
            <td>${escapeHtml(formatDate(user.createdAt))}</td>
          </tr>
        `
      )
      .join('');
  } catch (error) {
    renderState(usersBody, 'Could not load users', error.message, 4);
  }
}

// One listener handles every status dropdown in the items table.
itemsBody.addEventListener('change', async (event) => {
  const select = event.target.closest('[data-item-status]');
  if (!select) return;

  const previous = select.dataset.previous || ITEM_STATUSES[0];
  select.disabled = true;

  try {
    await updateAdminItemStatus(select.dataset.id, select.value);
    showFeedback(`Item marked ${select.value}.`);
    await Promise.all([loadItems(), loadClaims(), loadStats()]);
  } catch (error) {
    select.value = previous;
    showFeedback(error.message || 'Could not change status.', 'error');
  } finally {
    select.disabled = false;
  }
});

// One listener handles every Delete button in the items table.
itemsBody.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-delete-item]');
  if (!button) return;
  if (!window.confirm('Delete this item and all claims on it? This cannot be undone.')) return;

  button.disabled = true;
  try {
    await deleteAdminItem(button.dataset.id);
    showFeedback('Item and its claims deleted.');
    await Promise.all([loadItems(), loadClaims(), loadStats()]);
  } catch (error) {
    showFeedback(error.message || 'Could not delete the item.', 'error');
    button.disabled = false;
  }
});

// Filters: submit button plus changing a dropdown/search directly.
const filterForm = document.getElementById('item-filter-form');
const searchInput = document.getElementById('item-search');
const statusFilter = document.getElementById('item-status-filter');
const typeFilter = document.getElementById('item-type-filter');

function applyFilters() {
  currentFilters = {
    q: searchInput.value.trim(),
    status: statusFilter.value,
    type: typeFilter.value
  };
  currentPage = 1;
  loadItems();
}

filterForm.addEventListener('submit', (event) => {
  event.preventDefault();
  applyFilters();
});
statusFilter.addEventListener('change', applyFilters);
typeFilter.addEventListener('change', applyFilters);
searchInput.addEventListener('change', applyFilters);

itemsPrev.addEventListener('click', () => {
  if (currentPage > 1) {
    currentPage -= 1;
    loadItems();
  }
});

itemsNext.addEventListener('click', () => {
  currentPage += 1;
  loadItems();
});

claimFilter.addEventListener('change', loadClaims);

const user = await refreshSession();

if (!user) {
  requireLogin('admin.html');
} else if (user.role !== 'admin') {
  showFeedback('Admin access is required to view this page.', 'error');
} else {
  await Promise.all([loadStats(), loadItems(), loadClaims(), loadUsers()]);
}
