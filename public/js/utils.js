// public/js/utils.js
// Small shared helpers. Import these in other modules instead of copying the logic.

/** Turn any text into safe HTML by escaping characters that could create a tag. */
export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => {
    const replacements = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    };
    return replacements[character];
  });
}

/** Display a stored ISO date in a friendly, readable form. */
export function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date unknown';

  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  }).format(date);
}

/** Convert a Date object to yyyy-mm-dd for an <input type="date">. */
export function toDateInputValue(date) {
  const localTime = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return localTime.toISOString().slice(0, 10);
}

/** Shorten long descriptions on cards without changing the stored data. */
export function truncateText(value, maxLength = 140) {
  const text = String(value ?? '');
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength).trimEnd()}...`;
}

/** Delay a function call until typing pauses (used for live search). */
export function debounce(callback, delay = 350) {
  let timerId;

  return (...args) => {
    clearTimeout(timerId);
    timerId = setTimeout(() => callback(...args), delay);
  };
}

/** Map API values to fixed CSS classes so user data cannot inject class names. */
export function safeTypeClass(type) {
  return type === 'found' ? 'type-found' : 'type-lost';
}

export function safeStatusClass(status) {
  return ['open', 'claimed', 'returned'].includes(status) ? `status-${status}` : 'status-open';
}

const KNOWN_STATUSES = ['open', 'claimed', 'returned', 'pending', 'approved', 'rejected'];

/** Pill with a dot indicator for item (open/claimed/returned) and claim (pending/approved/rejected) states. */
export function renderStatusPill(status) {
  const safe = KNOWN_STATUSES.includes(status) ? status : 'open';
  return `<span class="status-pill status-${safe}">${escapeHtml(safe)}</span>`;
}

/** Uppercase LOST / FOUND badge. */
export function renderTypeBadge(type) {
  const safe = type === 'found' ? 'found' : 'lost';
  return `<span class="type-badge type-${safe}">${safe}</span>`;
}

/** Two-letter initials for avatar circles. */
export function initials(name) {
  const parts = String(name || '?').trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0] || '?').slice(0, 2);
  return escapeHtml(letters.toUpperCase());
}

const CATEGORY_ICONS = {
  Electronics:
    '<rect x="7" y="2" width="10" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/>',
  Books:
    '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  'ID Cards':
    '<rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="8" cy="12" r="2"/><line x1="13" y1="10" x2="18" y2="10"/><line x1="13" y1="14" x2="17" y2="14"/>',
  Clothing:
    '<path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z"/>',
  Keys:
    '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/>',
  Bags:
    '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/>',
  Other:
    '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>'
};

/** Render a flat category-coloured placeholder block when an item has no photo. */
export function renderCategoryPlaceholder(category, extraClass = '') {
  const safeCat = escapeHtml(category || 'Other');
  const paths = CATEGORY_ICONS[category] || CATEGORY_ICONS.Other;
  const cls = extraClass ? `category-placeholder ${extraClass}` : 'category-placeholder';

  return `
    <div class="${cls}" data-category="${safeCat}" aria-hidden="true">
      <svg class="category-placeholder__icon" viewBox="0 0 24 24">${paths}</svg>
      <span class="category-placeholder__label">${safeCat}</span>
    </div>
  `;
}
