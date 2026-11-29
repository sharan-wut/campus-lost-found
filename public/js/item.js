// public/js/item.js
// Loads and renders exactly one item using the id in the address bar.

import { getItem } from './api.js';
import { initNav, getStoredUser } from './auth.js';
import { setupClaimArea } from './claims.js';
import { icon } from './icons.js';
import {
  escapeHtml,
  formatDate,
  renderStatusPill,
  renderTypeBadge,
  renderCategoryPlaceholder
} from './utils.js';

const detail = document.getElementById('item-detail');
const id = new URLSearchParams(window.location.search).get('id');

initNav();

function renderState(title, message) {
  detail.setAttribute('aria-busy', 'false');
  detail.innerHTML = `
    <div class="state state-error">
      <span class="state-icon">${icon('alert', 'icon-lg')}</span>
      <h3>${escapeHtml(title)}</h3>
      <p>${escapeHtml(message)}</p>
      <a class="btn btn-primary btn-sm" href="index.html">Back to listings</a>
    </div>
  `;
}

function fact(iconName, label, value) {
  return `
    <div class="fact">
      <dt>${icon(iconName)}${escapeHtml(label)}</dt>
      <dd>${value}</dd>
    </div>`;
}

function renderItem(item) {
  const itemId = String(item._id || '');
  const user = getStoredUser();
  const isOwner = user && String(item.reportedBy) === String(user.id);
  const reporter = isOwner ? 'You' : item.reporterName || 'Campus member';

  const media = item.imageUrl
    ? `<img src="${escapeHtml(item.imageUrl)}" alt="Photo of ${escapeHtml(item.title)}" />`
    : renderCategoryPlaceholder(item.category);

  detail.setAttribute('aria-busy', 'false');
  detail.innerHTML = `
    <div class="detail-main">
      <div class="detail-frame">
        ${renderTypeBadge(item.type)}
        ${media}
      </div>

      <article class="card detail-info">
        <div class="detail-top">
          ${renderStatusPill(item.status)}
          <span class="card-category">${escapeHtml(item.category)}</span>
          <span class="detail-id">REF #${escapeHtml(itemId.slice(-6).toUpperCase())}</span>
        </div>
        <h1>${escapeHtml(item.title)}</h1>
        <p class="detail-description">${escapeHtml(item.description)}</p>

        <dl class="fact-list">
          ${fact('tag', 'Category', escapeHtml(item.category))}
          ${fact('mapPin', 'Location', escapeHtml(item.location))}
          ${fact('calendar', item.type === 'found' ? 'Date found' : 'Date lost', escapeHtml(formatDate(item.date)))}
          ${fact('clock', 'Date reported', escapeHtml(formatDate(item.createdAt)))}
          ${fact('circleDot', 'Status', renderStatusPill(item.status))}
          ${fact('user', 'Reported by', escapeHtml(reporter))}
        </dl>
      </article>
    </div>

    <aside class="detail-aside" id="claim-area" aria-label="Claim actions" aria-live="polite"></aside>
  `;

  document.title = `${item.title} | SAI University Lost & Found`;
}

async function loadItem() {
  if (!id) {
    renderState('No report selected', 'Open a report from the listings to see its details.');
    return;
  }

  try {
    const item = await getItem(id);
    renderItem(item);
    await setupClaimArea(item, document.getElementById('claim-area'));
  } catch (error) {
    renderState('Could not load this report', error.message);
  }
}

loadItem();
