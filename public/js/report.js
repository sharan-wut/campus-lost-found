// public/js/report.js
// Handles client-side validation and submits a new report through the Fetch API.

import { createItem } from './api.js';
import { initNav, requireLogin } from './auth.js';
import { toDateInputValue } from './utils.js';

initNav();
requireLogin('report.html');

const form = document.getElementById('report-form');
const feedback = document.getElementById('form-feedback');
const submitButton = document.getElementById('submit-button');
const dateInput = document.getElementById('date');

const todayString = toDateInputValue(new Date());
dateInput.max = todayString; // HTML5 guard: the browser blocks future dates.
dateInput.value = todayString;

const CATEGORIES = [
  'Electronics',
  'Books',
  'ID Cards',
  'Clothing',
  'Keys',
  'Bags',
  'Other'
];

/** Write one inline error message (or clear it when message is empty). */
function setError(name, message) {
  const errorNode = document.getElementById(`${name}-error`);
  if (errorNode) errorNode.textContent = message;

  const field =
    name === 'type'
      ? form.querySelector('input[name="type"]')
      : document.getElementById(name);

  if (field) {
    if (message) field.setAttribute('aria-invalid', 'true');
    else field.removeAttribute('aria-invalid');
  }
}

function clearErrors() {
  ['type', 'title', 'category', 'description', 'location', 'date', 'imageUrl'].forEach((name) => {
    setError(name, '');
  });
}

/** Render success/failure feedback using DOM methods (no innerHTML needed). */
function showFeedback(message, kind, details = [], itemId = '') {
  feedback.replaceChildren();
  feedback.className = `form-feedback feedback-${kind}`;
  feedback.hidden = false;

  const heading = document.createElement('strong');
  heading.textContent = message;
  feedback.append(heading);

  if (details.length) {
    const list = document.createElement('ul');
    details.forEach((detail) => {
      const listItem = document.createElement('li');
      listItem.textContent = detail;
      list.append(listItem);
    });
    feedback.append(list);
  }

  if (itemId) {
    feedback.append(document.createElement('br'));
    const link = document.createElement('a');
    link.href = `item.html?id=${encodeURIComponent(itemId)}`;
    link.textContent = 'View the new report →';
    feedback.append(link);
  }
}

/** Our own readable checks mirror the server rules and produce inline messages. */
function validateForm() {
  const data = new FormData(form);
  const values = {
    type: data.get('type'),
    title: String(data.get('title') || '').trim(),
    category: String(data.get('category') || ''),
    description: String(data.get('description') || '').trim(),
    location: String(data.get('location') || '').trim(),
    date: String(data.get('date') || ''),
    imageUrl: String(data.get('imageUrl') || '').trim()
  };

  clearErrors();
  let isValid = true;

  if (!['lost', 'found'].includes(values.type)) {
    setError('type', 'Choose whether the item was lost or found.');
    isValid = false;
  }
  if (values.title.length < 3 || values.title.length > 100) {
    setError('title', 'Enter an item name between 3 and 100 characters.');
    isValid = false;
  }
  if (!CATEGORIES.includes(values.category)) {
    setError('category', 'Choose a category from the list.');
    isValid = false;
  }
  if (values.description.length < 10 || values.description.length > 1000) {
    setError('description', 'Write between 10 and 1000 characters.');
    isValid = false;
  }
  if (values.location.length < 2 || values.location.length > 120) {
    setError('location', 'Enter a campus location between 2 and 120 characters.');
    isValid = false;
  }
  if (!values.date) {
    setError('date', 'Choose the date this happened.');
    isValid = false;
  } else if (values.date > todayString) {
    setError('date', 'The date cannot be in the future.');
    isValid = false;
  }
  if (values.imageUrl) {
    if (!/^https?:\/\//i.test(values.imageUrl) || values.imageUrl.length > 500) {
      setError('imageUrl', 'Use a full http(s) link under 500 characters.');
      isValid = false;
    }
  }

  return { isValid, values };
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  feedback.hidden = true;

  // checkValidity() uses the HTML5 attributes (required, minlength, type=url...).
  const htmlValid = form.checkValidity();
  const { isValid, values } = validateForm();

  if (!htmlValid || !isValid) {
    showFeedback('Please fix the highlighted fields before publishing.', 'error');
    const firstInvalid = form.querySelector('[aria-invalid="true"]');
    if (firstInvalid) firstInvalid.focus();
    return;
  }

  submitButton.disabled = true;
  submitButton.textContent = 'Publishing...';

  try {
    const created = await createItem(values);
    form.reset();
    dateInput.value = todayString;
    clearErrors();
    showFeedback(`Published "${created.title}" on the board.`, 'success', [], created._id);
  } catch (error) {
    showFeedback(error.message || 'Could not publish the report.', 'error', error.details);
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = 'Publish report';
  }
});

// Clear a single inline message as soon as the user corrects that field.
['title', 'category', 'description', 'location', 'date', 'imageUrl'].forEach((id) => {
  const field = document.getElementById(id);
  const eventName = field.tagName === 'SELECT' ? 'change' : 'input';
  field.addEventListener(eventName, () => setError(id, ''));
});

form.querySelectorAll('input[name="type"]').forEach((radio) => {
  radio.addEventListener('change', () => setError('type', ''));
});
