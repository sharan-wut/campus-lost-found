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
import {
  escapeHtml,
  formatDate,
  toDateInputValue,
  truncateText,
  safeTypeClass,
  safeStatusClass
} from './utils.js';

const summary = document.getElementById('user-summary');
const reportsGrid = document.getElementById('my-reports');
const claimsList = document.getElementById('my-claims');
const feedback = document.getElementById('dashboard-feedback');

const CATEGORIES = [
  'Electronics',
  'Books',
  'ID Cards',
  'Clothing',
  'Keys',
  'Bags',
  'Other'
];

let editingId = null;

initNav();

function showFeedback(message, kind = 'success') {
  if (!feedback) return;
  feedback.className = `form-feedback feedback-${kind}`;
  feedback.textContent = message;
  feedback.hidden = false;
}

function renderState(container, title, message, link = '') {
  container.innerHTML = `
    <div class="state">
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
        <button class="btn btn-primary btn-small" type="submit">Save changes</button>
        <button class="btn btn-quiet btn-small" type="button" data-action="cancel-edit">Cancel</button>
      </div>
    </form>
  `;
}

function renderReportCard(item, pendingCount) {
  const itemId = String(item._id);
  const reviewButton = pendingCount
    ? `<button class="btn btn-primary btn-small" type="button" data-action="review" data-id="${escapeHtml(itemId)}">Review ${pendingCount} pending claim${pendingCount === 1 ? '' : 's'}</button>`
    : '';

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
        <div class="manage-actions">
          <button class="btn btn-quiet btn-small" type="button" data-action="edit" data-id="${escapeHtml(itemId)}">Edit</button>
          <button class="btn btn-quiet btn-small" type="button" data-action="delete" data-id="${escapeHtml(itemId)}">Delete</button>
          ${reviewButton}
        </div>
        <div class="review-panel" data-review-panel="${escapeHtml(itemId)}" hidden></div>
        ${editingId === itemId ? renderEditForm(item) : ''}
      </div>
    </article>
  `;
}

async function loadMyItems() {
  try {
    const items = await getMyItems();
    if (!items.length) {
      renderState(
        reportsGrid,
        'No listings yet',
        'Publish your first lost or found notice.',
        '<a class="btn btn-primary btn-small" href="report.html">Report an item</a>'
      );
      return;
    }

    // Ask for claims on each listing so owners can see a pending count and review button.
    const claimResults = await Promise.all(
      items.map(async (item) => {
        try {
          const claims = await getItemClaims(String(item._id));
          return [String(item._id), claims];
        } catch {
          return [String(item._id), []];
        }
      })
    );
    const claimsByItem = new Map(claimResults);

    reportsGrid.innerHTML = items
      .map((item) => {
        const pendingCount = (claimsByItem.get(String(item._id)) || []).filter(
          (claim) => claim.status === 'pending'
        ).length;
        return renderReportCard(item, pendingCount);
      })
      .join('');
  } catch (error) {
    renderState(reportsGrid, 'Could not load your listings', error.message);
  }
}

async function loadMyClaims() {
  try {
    const claims = await getMyClaims();
    claimsList.innerHTML = renderClaimsList(claims, { canReview: false, showClaimant: false });
  } catch (error) {
    renderState(claimsList, 'Could not load your claims', error.message);
  }
}

/** Load one item's claims into its hidden review panel. */
async function openReviewPanel(itemId, button) {
  const panel = reportsGrid.querySelector(`[data-review-panel="${itemId}"]`);
  if (!panel) return;

  if (!panel.hidden) {
    panel.hidden = true;
    button.textContent = 'Review claims';
    return;
  }

  panel.hidden = false;
  panel.innerHTML = '<div class="state"><h3>Loading claims...</h3></div>';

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
    panel.innerHTML = `<div class="state state-error"><h3>Could not load claims</h3><p>${escapeHtml(error.message)}</p></div>`;
  }
}

// Event delegation: one listener handles every Edit/Delete/Review button in the grid.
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
  summary.textContent = `Signed in as ${user.name} (${user.email}) · role: ${user.role}`;
  await Promise.all([loadMyItems(), loadMyClaims()]);
}
