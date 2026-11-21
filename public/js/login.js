// public/js/login.js
// Sends credentials to /api/auth/login and saves the returned JWT.

import { loginUser } from './api.js';
import { setSession, getSafeNext, initNav } from './auth.js';

const form = document.getElementById('login-form');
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
  setError('email', '');
  setError('password', '');

  const email = document.getElementById('email').value.trim();
  const password = document.getElementById('password').value;

  if (!email || !password) {
    if (!email) setError('email', 'Enter your email.');
    if (!password) setError('password', 'Enter your password.');
    showFeedback('Please complete both fields.');
    return;
  }

  submitButton.disabled = true;
  submitButton.textContent = 'Logging in...';

  try {
    const data = await loginUser({ email, password });
    setSession(data.token, data.user);
    window.location.href = getSafeNext();
  } catch (error) {
    showFeedback(error.message || 'Could not log in.', error.details);
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = 'Log in';
  }
});
