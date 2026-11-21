// public/js/register.js
// Creates a normal 'user' account. Admin accounts are created by npm run seed.

import { registerUser } from './api.js';
import { setSession, getSafeNext, initNav } from './auth.js';

const form = document.getElementById('register-form');
const feedback = document.getElementById('form-feedback');
const submitButton = document.getElementById('submit-button');

initNav();

function setError(name, message) {
  const node = document.getElementById(`${name}-error`);
  if (node) node.textContent = message;

  const field = document.getElementById(name);
  if (field) {
    if (message) field.setAttribute('aria-invalid', 'true');
    else field.removeAttribute('aria-invalid');
  }
}

function showFeedback(message, details = []) {
  feedback.replaceChildren();
  feedback.className = 'form-feedback feedback-error';
  feedback.hidden = false;

  const heading = document.createElement('strong');
  heading.textContent = message;
  feedback.append(heading);

  if (details.length) {
    const list = document.createElement('ul');
    details.forEach((detail) => {
      const item = document.createElement('li');
      item.textContent = detail.message || detail;
      list.append(item);
    });
    feedback.append(list);
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  feedback.hidden = true;
  ['name', 'email', 'password', 'confirmPassword'].forEach((name) => setError(name, ''));

  const name = document.getElementById('name').value.trim();
  const email = document.getElementById('email').value.trim();
  const password = document.getElementById('password').value;
  const confirmPassword = document.getElementById('confirmPassword').value;

  if (password !== confirmPassword) {
    setError('confirmPassword', 'The two passwords do not match.');
    showFeedback('Please check the password fields.');
    return;
  }

  submitButton.disabled = true;
  submitButton.textContent = 'Creating account...';

  try {
    // confirmPassword is checked above and deliberately not sent to the API.
    const data = await registerUser({ name, email, password });
    setSession(data.token, data.user);
    window.location.href = getSafeNext();
  } catch (error) {
    if (Array.isArray(error.details)) {
      error.details.forEach((detail) => {
        if (detail.field) setError(String(detail.field), detail.message);
      });
    }
    showFeedback(error.message || 'Could not create the account.', error.details);
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = 'Create account';
  }
});
