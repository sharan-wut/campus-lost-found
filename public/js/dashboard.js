// public/js/dashboard.js
// Private User Dashboard: manage personal listings and review claims on them.

import {
  getMyItems,
  getMyClaims,
  getItemClaims,
  updateItem,
  deleteItem,
  reviewClaim
} from './api.js';
import { initNav, refreshSession, requireLogin } from './auth.js';
import { renderClaimsList, bindReviewButtons } from './claims.js';
import { icon } from './icons.js';
import {
  escapeHtml,
  formatDate,
  toDateInputValue,
  renderStatusPill,
  renderTypeBadge,
  renderCategoryPlaceholder,
  initials
} from './utils.js';

const greeting = document.getElementById('dashboard-greeting');
const summary = document.getElementById('user-summary');
const avatar = document.getElementById('user-avatar');
const reportsGrid = document.getElementById('my-reports');
const claimsList = document.getElementById('my-claims');
const feedback = document.getElementById('dashboard-feedback');
const reportsCount = document.getElementById('reports-count');
const claimsCount = document.getElementById('claims-count');

const CATEGORIES = ['Electronics', 'Books', 'ID Cards', 'Clothing', 'Keys', 'Bags', 'Other'];

let editingId = null;

initNav();

/* ---------- Tabs ---------- */

const tabs = [...document.querySelectorAll('[role="tab"]')];

function selectTab(tab, focus = false) {
  tabs.forEach((other) => {
    const selected = other === tab;
    other.setAttribute('aria-selected', String(selected));
    other.tabIndex = selected ? 0 : -1;
    document.getElementById(other.getAttribute('aria-controls')).hidden = !selected;
  });
  if (focus) tab.focus();
}

tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => selectTab(tab));
  tab.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    const step = event.key === 'ArrowRight' ? 1 : -1;
    selectTab(tabs[(index + step + tabs.length) % tabs.length], true);
  });
});

/* ---------- Rendering ---------- */

function showFeedback(message, kind = 'success') {
  if (!feedback) return;
  feedback.className = `form-feedback feedback-${kind}`;
  feedback.textContent = message;
  feedback.hidden = false;
}

function renderState(container, title, message, link = '', kind = 'empty') {
  container.innerHTML = `
    <div class="state state-${kind}">
      <span class="state-icon">${icon(kind === 'error' ? 'alert' : 'inbox', 'icon-lg')}</span>
      <h3>${escapeHtml(title)}</h3>
      <p>${escapeHtml(message)}</p>
      ${link}
    </div>
  `;
}

/** Inline edit form. It is only created for the listing currently being edited. */
function renderEditForm(item) {
  const itemId = String(item._id);
  const selectedType = item.type === 'found' ? 'found' : 'lost';
  const categoryOptions = CATEGORIES.map(
    (category) =>
      `<option value="${escapeHtml(category)}"${item.category === category ? ' selected' : ''}>${escapeHtml(category)}</option>`
  ).join('');

  return `
    <form class="edit-form" data-edit-form="${escapeHtml(itemId)}">
      <div class="edit-form__grid">
        <label>Item name
          <input name="title" type="text" required minlength="3" maxlength="100" value="${escapeHtml(item.title)}" />
        </label>
        <label>Category
          <select name="category" required>${categoryOptions}</select>
        </label>
        <label>Type
          <select name="type" required>
            <option value="lost"${selectedType === 'lost' ? ' selected' : ''}>Lost</option>
            <option value="found"${selectedType === 'found' ? ' selected' : ''}>Found</option>
          </select>
        </label>
        <label>Date
          <input name="date" type="date" required max="${toDateInputValue(new Date())}" value="${toDateInputValue(item.date)}" />
        </label>
        <label class="field-wide">Description
          <textarea name="description" rows="3" required minlength="10" maxlength="1000">${escapeHtml(item.description)}</textarea>
        </label>
        <label class="field-wide">Location
          <input name="location" type="text" required maxlength="120" value="${escapeHtml(item.location)}" />
        </label>
        <label class="field-wide">Photo link (optional)
          <input name="imageUrl" type="url" maxlength="500" value="${escapeHtml(item.imageUrl)}" />
        </label>
      </div>
      <div class="edit-form__actions">
        <button class="btn btn-primary btn-sm" type="submit">Save changes</button>
        <button class="btn btn-secondary btn-sm" type="button" data-action="cancel-edit">Cancel</button>
      </div>
    </form>
  `;
}

function renderReportRow(item, claims) {
  const itemId = String(item._id);
  const href = `item.html?id=${encodeURIComponent(itemId)}`;
  const pendingCount = claims.filter((claim) => claim.status === 'pending').length;
  const thumb = item.imageUrl
    ? `<img src="${escapeHtml(item.imageUrl)}" alt="" loading="lazy" />`
    : renderCategoryPlaceholder(item.category);
  const countLabel = `${claims.length} claim${claims.length === 1 ? '' : 's'}${pendingCount ? ` · ${pendingCount} pending` : ''}`;

  return `
    <article class="manage-row">
      <div class="manage-main">
        <a class="manage-thumb" href="${href}" tabindex="-1" aria-hidden="true">${thumb}</a>
        <div class="manage-info">
          <div class="manage-badges">
            ${renderTypeBadge(item.type)}
            ${renderStatusPill(item.status)}
          </div>
          <h3><a href="${href}">${escapeHtml(item.title)}</a></h3>
          <ul class="meta-list">
            <li>${icon('mapPin')}<span>${escapeHtml(item.location)}</span></li>
            <li>${icon('calendar')}<span>${escapeHtml(formatDate(item.date))}</span></li>
            <li class="claim-count${pendingCount ? ' has-pending' : ''}">${icon('message')}<span>${countLabel}</span></li>
          </ul>
        </div>
        <div class="manage-actions">
          ${claims.length ? `<button class="btn btn-${pendingCount ? 'primary' : 'secondary'} btn-sm" type="button" data-action="review" data-id="${escapeHtml(itemId)}" aria-expanded="false">Review claims</button>` : ''}
          <button class="btn btn-secondary btn-sm" type="button" data-action="edit" data-id="${escapeHtml(itemId)}">${icon('pencil')}Edit</button>
          <button class="btn btn-danger btn-sm" type="button" data-action="delete" data-id="${escapeHtml(itemId)}">${icon('trash')}<span class="sr-only">Delete ${escapeHtml(item.title)}</span><span aria-hidden="true">Delete</span></button>
        </div>
      </div>
      <div class="review-panel" data-review-panel="${escapeHtml(itemId)}" hidden></div>
      ${editingId === itemId ? renderEditForm(item) : ''}
    </article>
  `;
}

async function loadMyItems() {
  try {
    const items = await getMyItems();
    reportsCount.textContent = String(items.length);
    if (!items.length) {
      renderState(
        reportsGrid,
        'No listings yet',
        'Publish your first lost or found notice and it will appear here.',
        '<a class="btn btn-primary btn-sm" href="report.html">Report an item</a>'
      );
      return;
    }

    // Ask for claims on each listing so owners can see a claim count and review button.
    const claimResults = await Promise.all(
      items.map(async (item) => {
        try {
          return [String(item._id), await getItemClaims(String(item._id))];
        } catch {
          return [String(item._id), []];
        }
      })
    );
    const claimsByItem = new Map(claimResults);

    reportsGrid.innerHTML = items
      .map((item) => renderReportRow(item, claimsByItem.get(String(item._id)) || []))
      .join('');
  } catch (error) {
    renderState(reportsGrid, 'Could not load your listings', error.message, '', 'error');
  }
}

async function loadMyClaims() {
  try {
    const claims = await getMyClaims();
    claimsCount.textContent = String(claims.length);
    if (!claims.length) {
      renderState(
        claimsList,
        'No claims submitted yet',
        'When you claim an item, you can follow its review status here.',
        '<a class="btn btn-secondary btn-sm" href="index.html">Browse items</a>'
      );
      return;
    }
    claimsList.innerHTML = renderClaimsList(claims, { canReview: false, showClaimant: false, showTracker: true });
  } catch (error) {
    renderState(claimsList, 'Could not load your claims', error.message, '', 'error');
  }
}

/** Load one item's claims into its hidden review panel. */
async function openReviewPanel(itemId, button) {
  const panel = reportsGrid.querySelector(`[data-review-panel="${itemId}"]`);
  if (!panel) return;

  if (!panel.hidden) {
    panel.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    return;
  }

  panel.hidden = false;
  button.setAttribute('aria-expanded', 'true');
  panel.innerHTML = '<p class="muted">Loading claims...</p>';

  try {
    const claims = await getItemClaims(itemId);
    panel.innerHTML = `
      <h4>Claims on this listing</h4>
      ${renderClaimsList(claims, { canReview: true, showClaimant: true })}
    `;

    bindReviewButtons(panel, async (claimId, status) => {
      await reviewClaim(claimId, status);
      await loadMyItems();
      showFeedback(`Claim ${status}.`);
    });
  } catch (error) {
    panel.innerHTML = `<div class="state state-error state-compact"><h3>Could not load claims</h3><p>${escapeHtml(error.message)}</p></div>`;
  }
}

// Event delegation: one listener handles every Edit/Delete/Review button in the list.
reportsGrid.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;

  const action = button.dataset.action;
  const itemId = button.dataset.id;

  if (action === 'edit') {
    editingId = editingId === itemId ? null : itemId;
    await loadMyItems();
  }

  if (action === 'cancel-edit') {
    editingId = null;
    await loadMyItems();
  }

  if (action === 'delete') {
    if (!window.confirm('Delete this listing? Its claims will remain in the database.')) return;
    try {
      await deleteItem(itemId);
      showFeedback('Listing deleted.');
      await loadMyItems();
    } catch (error) {
      showFeedback(error.message || 'Could not delete the listing.', 'error');
    }
  }

  if (action === 'review') {
    await openReviewPanel(itemId, button);
  }
});

// One submit listener for every inline edit form.
reportsGrid.addEventListener('submit', async (event) => {
  const form = event.target.closest('[data-edit-form]');
  if (!form) return;

  event.preventDefault();
  const data = new FormData(form);
  const payload = {
    title: String(data.get('title') || '').trim(),
    category: String(data.get('category') || ''),
    type: String(data.get('type') || ''),
    description: String(data.get('description') || '').trim(),
    location: String(data.get('location') || '').trim(),
    date: String(data.get('date') || ''),
    imageUrl: String(data.get('imageUrl') || '').trim()
  };

  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  button.textContent = 'Saving...';

  try {
    await updateItem(form.dataset.editForm, payload);
    editingId = null;
    showFeedback('Listing updated.');
    await loadMyItems();
  } catch (error) {
    showFeedback(error.message || 'Could not update the listing.', 'error');
    button.disabled = false;
    button.textContent = 'Save changes';
  }
});

const user = await refreshSession();

if (!user) {
  requireLogin('dashboard.html');
  summary.textContent = 'Please log in to view your dashboard.';
} else {
  const firstName = String(user.name || '').split(/\s+/)[0] || 'there';
  const hour = new Date().getHours();
  const timeOfDay = hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
  greeting.textContent = `Good ${timeOfDay}, ${firstName}`;
  summary.textContent = `${user.email} · ${user.role === 'admin' ? 'Administrator' : 'Student account'}`;
  avatar.innerHTML = initials(user.name);
  await Promise.all([loadMyItems(), loadMyClaims()]);
}
