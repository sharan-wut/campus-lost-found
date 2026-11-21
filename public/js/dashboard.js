// public/js/dashboard.js
// Private page: shows the logged-in user's reports and claims.

import { getItems, getMyClaims } from './api.js';
import { initNav, refreshSession, requireLogin } from './auth.js';
import {
  escapeHtml,
  formatDate,
  truncateText,
  safeTypeClass,
  safeStatusClass
} from './utils.js';
import { renderClaimsList } from './claims.js';

const summary = document.getElementById('user-summary');
const reportsGrid = document.getElementById('my-reports');
const claimsList = document.getElementById('my-claims');

initNav();

function renderState(container, title, message, link = '') {
  container.innerHTML = `
    <div class="state">
      <h3>${escapeHtml(title)}</h3>
      <p>${escapeHtml(message)}</p>
      ${link}
    </div>
  `;
}

function renderReportCard(item) {
  const itemId = String(item._id || '');
  return `
    <article class="item-card ${safeTypeClass(item.type)}">
      <div class="card-spine" aria-hidden="true">${escapeHtml(item.type)}</div>
      <div class="card-body">
        <div class="card-top">
          <p class="card-id">LF-${escapeHtml(itemId.slice(-6).toUpperCase())}</p>
          <span class="status-pill ${safeStatusClass(item.status)}">${escapeHtml(item.status)}</span>
        </div>
        <h3>${escapeHtml(item.title)}</h3>
        <p class="card-meta">${escapeHtml(item.category)} · ${escapeHtml(item.location)}</p>
        <p class="card-desc">${escapeHtml(truncateText(item.description, 110))}</p>
        <div class="card-foot">
          <time class="card-time" datetime="${escapeHtml(item.date)}">${escapeHtml(formatDate(item.date))}</time>
          <a class="card-link" href="item.html?id=${encodeURIComponent(itemId)}">View details →</a>
        </div>
      </div>
    </article>
  `;
}

const user = await refreshSession();

if (!user) {
  requireLogin('dashboard.html');
  summary.textContent = 'Please log in to view your dashboard.';
} else {
  summary.textContent = `Signed in as ${user.name} (${user.email}) · role: ${user.role}`;

  try {
    const items = await getItems();
    const mine = items.filter((item) => String(item.reportedBy) === String(user.id));

    if (!mine.length) {
      renderState(
        reportsGrid,
        'No reports yet',
        'Publish your first lost or found notice.',
        '<a class="btn btn-primary btn-small" href="report.html">Report an item</a>'
      );
    } else {
      reportsGrid.innerHTML = mine.map(renderReportCard).join('');
    }
  } catch (error) {
    renderState(reportsGrid, 'Could not load your reports', error.message);
  }

  try {
    const claims = await getMyClaims();
    claimsList.innerHTML = renderClaimsList(claims, { canReview: false, showClaimant: false });
  } catch (error) {
    renderState(claimsList, 'Could not load your claims', error.message);
  }
}
