// public/js/item.js
// Loads and renders exactly one item using the id in the address bar.

import { getItem } from './api.js';
import { initNav } from './auth.js';
import { setupClaimArea } from './claims.js';
import {
  escapeHtml,
  formatDate,
  safeTypeClass,
  safeStatusClass
} from './utils.js';

const detail = document.getElementById('item-detail');
const id = new URLSearchParams(window.location.search).get('id');

initNav();

function renderState(title, message) {
  detail.className = 'detail-card';
  detail.innerHTML = `
    <div class="state state-error">
      <h3>${escapeHtml(title)}</h3>
      <p>${escapeHtml(message)}</p>
      <a class="btn btn-primary btn-small" href="index.html">Back to the board</a>
    </div>
  `;
}

function renderItem(item) {
  const itemId = String(item._id || '');
  const typeClass = safeTypeClass(item.type);
  const legendClass = item.type === 'found' ? 'legend-found' : 'legend-lost';
  const statusClass = safeStatusClass(item.status);
  const shortCode = itemId.slice(-6).toUpperCase() || 'NEW';

  const image = item.imageUrl
    ? `<img class="detail-image" src="${escapeHtml(item.imageUrl)}" alt="${escapeHtml(item.title)} photo" />`
    : '<div class="image-fallback">No photo added to this report</div>';

  detail.className = `detail-card ${typeClass}`;
  detail.innerHTML = `
    <div class="detail-top">
      <div>
        <p class="detail-id">NOTICE LF-${escapeHtml(shortCode)}</p>
        <h2>${escapeHtml(item.title)}</h2>
      </div>
      <div class="detail-actions">
        <span class="legend-chip ${legendClass}">${escapeHtml(item.type)}</span>
        <span class="status-pill ${statusClass}">${escapeHtml(item.status)}</span>
      </div>
    </div>

    <div class="detail-body">
      <div class="detail-grid">
        <div>
          ${image}
          <h3>Description</h3>
          <p class="detail-description">${escapeHtml(item.description)}</p>
        </div>

        <div>
          <h3>Report facts</h3>
          <dl class="fact-list">
            <div class="fact">
              <dt>Category</dt>
              <dd>${escapeHtml(item.category)}</dd>
            </div>
            <div class="fact">
              <dt>Campus location</dt>
              <dd>${escapeHtml(item.location)}</dd>
            </div>
            <div class="fact">
              <dt>Date of incident</dt>
              <dd>${escapeHtml(formatDate(item.date))}</dd>
            </div>
            <div class="fact">
              <dt>Posted on</dt>
              <dd>${escapeHtml(formatDate(item.createdAt))}</dd>
            </div>
          </dl>
        </div>
      </div>

      <section id="claim-area" aria-live="polite"></section>
    </div>
  `;

  document.title = `${item.title} | Campus Lost and Found`;
}

async function loadItem() {
  if (!id) {
    renderState('No report selected', 'Open a report from the board to see its details.');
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
