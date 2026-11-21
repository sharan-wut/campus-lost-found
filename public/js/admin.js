// public/js/admin.js
// Admin-only review queue. The server still checks the role; this page only hides it from others.

import { getClaims, reviewClaim } from './api.js';
import { initNav, refreshSession, requireLogin } from './auth.js';
import { escapeHtml } from './utils.js';
import { renderClaimsList, bindReviewButtons } from './claims.js';

const count = document.getElementById('claim-count');
const feedback = document.getElementById('admin-feedback');
const list = document.getElementById('pending-claims');

initNav();

function showState(title, message) {
  list.innerHTML = `
    <div class="state state-error">
      <h3>${escapeHtml(title)}</h3>
      <p>${escapeHtml(message)}</p>
    </div>
  `;
}

function showFeedback(message, kind = 'success') {
  feedback.replaceChildren();
  feedback.className = `form-feedback feedback-${kind}`;
  feedback.hidden = false;
  feedback.textContent = message;
}

async function loadClaims() {
  const claims = await getClaims('pending');
  count.textContent = `${claims.length} pending`;
  list.innerHTML = renderClaimsList(claims, { canReview: true, showClaimant: true });

  bindReviewButtons(list, async (claimId, status) => {
    await reviewClaim(claimId, status);
    await loadClaims();
    showFeedback(`Claim ${status}.`);
  });
}

const user = await refreshSession();

if (!user) {
  requireLogin('admin.html');
  count.textContent = 'Login required';
  showState('Please log in', 'Only admins can review claims.');
} else if (user.role !== 'admin') {
  count.textContent = 'Admins only';
  showState('No permission', 'Your account does not have the admin role.');
} else {
  try {
    await loadClaims();
  } catch (error) {
    count.textContent = 'Connection problem';
    showState('Could not load claims', error.message);
  }
}
