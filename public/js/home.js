// public/js/home.js
// Controls the home page: reads filters, fetches items and renders the card grid.

import { getItems } from './api.js';
import { initNav } from './auth.js';
import { icon } from './icons.js';
import {
  escapeHtml,
  formatDate,
  truncateText,
  debounce,
  renderStatusPill,
  renderTypeBadge,
  renderCategoryPlaceholder
} from './utils.js';

const form = document.getElementById('filters-form');
const grid = document.getElementById('items-grid');
const resultCount = document.getElementById('result-count');
const locationSelect = document.getElementById('location');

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

function renderSkeletons(count = 6) {
  const card = `
    <div class="item-card" aria-hidden="true">
      <div class="skeleton skeleton-media"></div>
      <div class="card-body">
        <div class="skeleton skeleton-line skeleton-line--short"></div>
        <div class="skeleton skeleton-line skeleton-line--title"></div>
        <div class="skeleton skeleton-line skeleton-line--med"></div>
        <div class="skeleton skeleton-line skeleton-line--short"></div>
      </div>
    </div>`;
  grid.setAttribute('aria-busy', 'true');
  grid.innerHTML = card.repeat(count);
}

function renderCard(item) {
  const id = String(item._id || '');
  const href = `item.html?id=${encodeURIComponent(id)}`;
  const media = item.imageUrl
    ? `<img src="${escapeHtml(item.imageUrl)}" alt="${escapeHtml(item.title)}" loading="lazy" />`
    : renderCategoryPlaceholder(item.category);

  return `
    <article class="item-card">
      <a class="card-media" href="${href}" tabindex="-1" aria-hidden="true">
        ${renderTypeBadge(item.type)}
        ${media}
      </a>
      <div class="card-body">
        <div class="card-row">
          <span class="card-category">${escapeHtml(item.category)}</span>
          ${renderStatusPill(item.status)}
        </div>
        <h3 class="card-title"><a href="${href}">${escapeHtml(item.title)}</a></h3>
        <p class="card-desc">${escapeHtml(truncateText(item.description, 140))}</p>
        <ul class="meta-list">
          <li>${icon('mapPin')}<span>${escapeHtml(item.location)}</span></li>
          <li>${icon('calendar')}<time datetime="${escapeHtml(item.date)}">${escapeHtml(formatDate(item.date))}</time></li>
        </ul>
        <div class="card-foot">
          <a class="btn btn-secondary btn-block" href="${href}">
            View details ${icon('arrowRight')}
            <span class="sr-only">for ${escapeHtml(item.title)}</span>
          </a>
        </div>
      </div>
    </article>
  `;
}

function renderState(title, message, kind = 'empty', showReportLink = false) {
  const link = showReportLink
    ? '<a class="btn btn-primary btn-sm" href="report.html">Report an item</a>'
    : '';

  grid.innerHTML = `
    <div class="state state-${kind}">
      <span class="state-icon">${icon(kind === 'error' ? 'alert' : 'inbox', 'icon-lg')}</span>
      <h3>${escapeHtml(title)}</h3>
      <p>${escapeHtml(message)}</p>
      ${link}
    </div>
  `;
}

/** Fill the location dropdown from the locations that actually have reports. */
function populateLocations(items) {
  const locations = [...new Set(items.map((item) => String(item.location || '').trim()).filter(Boolean))].sort(
    (a, b) => a.localeCompare(b)
  );
  const fragment = document.createDocumentFragment();
  locations.forEach((name) => {
    const option = document.createElement('option');
    option.value = name;
    option.textContent = name;
    fragment.append(option);
  });
  locationSelect.append(fragment);
}

async function loadItems() {
  const requestId = ++activeRequest;
  resultCount.textContent = 'Loading reports...';
  renderSkeletons();

  try {
    const filters = readFilters();
    const items = await getItems(filters);

    // If the user changed filters while this request was running, ignore the old response.
    if (requestId !== activeRequest) return;
    grid.setAttribute('aria-busy', 'false');

    if (locationSelect.options.length === 1 && !filters.q && !filters.category && !filters.type && !filters.location) {
      populateLocations(items);
    }

    if (!items.length) {
      renderState('Nothing matches that search', 'Try a different keyword or clear one of the filters.', 'empty', true);
      resultCount.textContent = '0 reports found';
      return;
    }

    grid.innerHTML = items.map(renderCard).join('');
    resultCount.textContent = `${items.length} report${items.length === 1 ? '' : 's'} found`;
  } catch (error) {
    if (requestId !== activeRequest) return;
    grid.setAttribute('aria-busy', 'false');
    renderState('Could not load listings', error.message, 'error');
    resultCount.textContent = 'Connection problem';
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  loadItems();
});

document.getElementById('q').addEventListener('input', debounce(loadItems, 350));

// The type control is a fieldset; radio change events bubble up to it.
['category', 'location', 'type', 'sort'].forEach((id) => {
  document.getElementById(id).addEventListener('change', loadItems);
});

loadItems();
