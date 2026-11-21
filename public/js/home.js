// public/js/home.js
// Controls the home page: reads filters, fetches items and builds cards with the DOM.

import { getItems } from './api.js';
import { initNav } from './auth.js';
import {
  escapeHtml,
  formatDate,
  truncateText,
  debounce,
  safeTypeClass,
  safeStatusClass
} from './utils.js';

const form = document.getElementById('filters-form');
const grid = document.getElementById('items-grid');
const resultCount = document.getElementById('result-count');

initNav();

let activeRequest = 0;

/** Read the current form values into the query object expected by the API. */
function readFilters() {
  const data = new FormData(form);
  return {
    q: data.get('q') || '',
    category: data.get('category') || '',
    location: data.get('location') || '',
    type: data.get('type') || '',
    sort: data.get('sort') || 'newest'
  };
}

/** Build one <article> element as a string. Every API value is escaped first. */
function renderCard(item) {
  const id = String(item._id || '');
  const typeClass = safeTypeClass(item.type);
  const statusClass = safeStatusClass(item.status);
  const shortCode = id.slice(-6).toUpperCase() || 'NEW';
  const image = item.imageUrl
    ? `<img class="card-image" src="${escapeHtml(item.imageUrl)}" alt="${escapeHtml(item.title)} photo" loading="lazy" />`
    : '';

  return `
    <article class="item-card ${typeClass}">
      <div class="card-spine" aria-hidden="true">${escapeHtml(item.type)}</div>
      <div class="card-body">
        <div class="card-top">
          <p class="card-id">LF-${escapeHtml(shortCode)}</p>
          <span class="status-pill ${statusClass}">${escapeHtml(item.status)}</span>
        </div>
        ${image}
        <h3>${escapeHtml(item.title)}</h3>
        <p class="card-meta">${escapeHtml(item.category)} · ${escapeHtml(item.location)}</p>
        <p class="card-desc">${escapeHtml(truncateText(item.description, 130))}</p>
        <div class="card-foot">
          <time class="card-time" datetime="${escapeHtml(item.date)}">${escapeHtml(formatDate(item.date))}</time>
          <a class="card-link" href="item.html?id=${encodeURIComponent(id)}">
            View details <span aria-hidden="true">→</span>
          </a>
        </div>
      </div>
    </article>
  `;
}

/** Show a friendly message instead of cards for loading, empty or error situations. */
function renderState(title, message, kind = 'empty', showReportLink = false) {
  const link = showReportLink
    ? '<a class="btn btn-primary btn-small" href="report.html">Report an item</a>'
    : '';

  grid.innerHTML = `
    <div class="state state-${kind}">
      <h3>${escapeHtml(title)}</h3>
      <p>${escapeHtml(message)}</p>
      ${link}
    </div>
  `;
}

/** Fetch items and paint the grid. */
async function loadItems() {
  const requestId = ++activeRequest;
  resultCount.textContent = 'Loading reports...';

  try {
    const items = await getItems(readFilters());

    // If the user typed again while this request was running, ignore the old response.
    if (requestId !== activeRequest) return;

    if (!items.length) {
      renderState('No reports match those filters', 'Try a different keyword or clear a filter.', 'empty', true);
      resultCount.textContent = '0 reports found';
      return;
    }

    grid.innerHTML = items.map(renderCard).join('');
    resultCount.textContent = `${items.length} report${items.length === 1 ? '' : 's'} found`;
  } catch (error) {
    if (requestId !== activeRequest) return;

    renderState('Could not load reports', error.message, 'error');
    resultCount.textContent = 'Connection problem';
  }
}

// Event handling: submit, debounced typing, and immediate filter changes.
form.addEventListener('submit', (event) => {
  event.preventDefault(); // Stop the browser from reloading the page.
  loadItems();
});

const refreshWhileTyping = debounce(loadItems, 350);
document.getElementById('q').addEventListener('input', refreshWhileTyping);
document.getElementById('location').addEventListener('input', refreshWhileTyping);

['category', 'type', 'sort'].forEach((id) => {
  document.getElementById(id).addEventListener('change', loadItems);
});

// First paint.
loadItems();
