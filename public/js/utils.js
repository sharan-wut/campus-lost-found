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
