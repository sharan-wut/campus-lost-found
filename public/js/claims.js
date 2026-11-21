// public/js/claims.js
// Shared claim UI: submit a claim, review claims and mark items returned.

import { getMyClaims, getItemClaims, submitClaim, reviewClaim, markReturned } from './api.js';
import { getStoredUser, isLoggedIn } from './auth.js';
import { escapeHtml, formatDate } from './utils.js';

function claimStatusClass(status) {
  return ['pending', 'approved', 'rejected'].includes(status) ? `claim-${status}` : 'claim-pending';
}

function showFeedback(container, message, kind = 'error', details = []) {
  const box = container.querySelector('#claim-feedback');
  if (!box) return;

  box.replaceChildren();
  box.className = `form-feedback feedback-${kind}`;
  box.hidden = false;

  const heading = document.createElement('strong');
  heading.textContent = message;
  box.append(heading);

  if (details.length) {
    const list = document.createElement('ul');
    details.forEach((detail) => {
      const line = document.createElement('li');
      line.textContent = detail.message || detail;
      list.append(line);
    });
    box.append(list);
  }
}

/** Used by both item.html and admin.html so claim cards look identical. */
export function renderClaimsList(claims, { canReview = false, showClaimant = true } = {}) {
  if (!claims.length) {
    return '<div class="state"><h3>No claims yet</h3><p>Nobody has claimed this item.</p></div>';
  }

  return claims
    .map((claim) => {
      const claimant = claim.claimant && typeof claim.claimant === 'object' ? claim.claimant : null;
      const item = claim.item && typeof claim.item === 'object' ? claim.item : null;
      const itemId = String(item?._id || claim.item || '');
      const claimantName = claimant?.name || 'Unknown user';
      const claimantEmail = claimant?.email || '';
      const itemTitle = item?.title || 'Item';
      const reviewedBy = claim.reviewedBy && typeof claim.reviewedBy === 'object' ? claim.reviewedBy.name : '';

      const reviewButtons = canReview && claim.status === 'pending'
        ? `
          <div class="claim-actions">
            <button class="btn btn-primary btn-small" type="button" data-review-claim="${escapeHtml(claim._id)}" data-review-status="approved">Approve</button>
            <button class="btn btn-quiet btn-small" type="button" data-review-claim="${escapeHtml(claim._id)}" data-review-status="rejected">Reject</button>
          </div>
        `
        : '';

      return `
        <article class="claim-card">
          <div class="claim-card__top">
            <span class="claim-pill ${claimStatusClass(claim.status)}">${escapeHtml(claim.status)}</span>
            <time datetime="${escapeHtml(claim.createdAt)}">${escapeHtml(formatDate(claim.createdAt))}</time>
          </div>

          ${showClaimant ? `<h4>${escapeHtml(claimantName)}</h4><p class="claim-email">${escapeHtml(claimantEmail)}</p>` : ''}
          ${item ? `<a class="claim-item-link" href="item.html?id=${encodeURIComponent(itemId)}">${escapeHtml(itemTitle)}</a>` : ''}
          <p class="claim-message">${escapeHtml(claim.message)}</p>
          ${reviewedBy ? `<p class="claim-reviewed">Reviewed by ${escapeHtml(reviewedBy)}</p>` : ''}
          ${reviewButtons}
        </article>
      `;
    })
    .join('');
}

/** Wire approve/reject buttons after renderClaimsList() has been inserted. */
export function bindReviewButtons(root, onReview) {
  root.querySelectorAll('[data-review-claim]').forEach((button) => {
    button.addEventListener('click', async () => {
      button.disabled = true;
      try {
        await onReview(button.dataset.reviewClaim, button.dataset.reviewStatus);
      } catch (error) {
        showFeedback(root, error.message || 'Could not review this claim.', 'error', error.details);
        button.disabled = false;
      }
    });
  });
}

async function showMyClaimStatus(itemId, container) {
  try {
    const claims = await getMyClaims();
    const mine = claims.find((claim) => String(claim.item?._id || claim.item) === itemId);
    if (!mine) return '';

    return `
      <div class="my-claim-note">
        <strong>Your claim: <span class="claim-pill ${claimStatusClass(mine.status)}">${escapeHtml(mine.status)}</span></strong>
        <p>${escapeHtml(mine.message)}</p>
      </div>
    `;
  } catch (error) {
    showFeedback(container, error.message, 'error', error.details);
    return '';
  }
}

/**
 * Render the claim panel on the item details page.
 * The API is still the source of truth; this function only decides which UI to show.
 */
export async function setupClaimArea(item, container) {
  const itemId = String(item._id || '');
  const user = getStoredUser();
  const canReview =
    Boolean(user) && (user.role === 'admin' || String(item.reportedBy) === String(user.id));

  if (!isLoggedIn() || !user) {
    const next = encodeURIComponent(`item.html?id=${itemId}`);
    container.innerHTML = `
      <div class="claim-panel">
        <h3>Claim this item</h3>
        <p>Log in to submit a claim or follow its progress.</p>
        <a class="btn btn-primary btn-small" href="login.html?next=${next}">Log in to claim</a>
      </div>
      <div id="claim-feedback" class="form-feedback" hidden></div>
    `;
    return;
  }

  let myClaimNote = '';
  if (!canReview && item.status === 'open') {
    myClaimNote = await showMyClaimStatus(itemId, container);
  }

  let claimsHtml = '';
  if (canReview) {
    try {
      const claims = await getItemClaims(itemId);
      claimsHtml = `
        <div class="claim-review">
          <h3>Claims on this report</h3>
          ${renderClaimsList(claims, { canReview: true, showClaimant: true })}
        </div>
      `;
    } catch (error) {
      claimsHtml = `<div class="state state-error"><h3>Could not load claims</h3><p>${escapeHtml(error.message)}</p></div>`;
    }
  }

  const claimForm = !canReview && item.status === 'open'
    ? `
      <form id="claim-form" class="claim-form" novalidate>
        <label for="claim-message">Why does this item belong to you?</label>
        <textarea id="claim-message" name="message" rows="4" minlength="10" maxlength="500" placeholder="Mention colours, marks or where you lost it. At least 10 characters."></textarea>
        <button class="btn btn-primary btn-small" type="submit">Submit claim</button>
      </form>
    `
    : '';

  const adminReturnButton = user.role === 'admin' && item.status !== 'returned'
    ? '<button class="btn btn-quiet btn-small" id="mark-returned" type="button">Mark as returned</button>'
    : '';

  container.innerHTML = `
    <div class="claim-panel">
      <h3>Claim workflow</h3>
      ${item.status !== 'open' ? `<p>This item is <strong>${escapeHtml(item.status)}</strong>, so new claims are closed.</p>` : ''}
      ${String(item.reportedBy) === String(user.id) ? '<p>You reported this item. Review the claims below.</p>' : ''}
      ${myClaimNote}
      ${claimForm}
      ${adminReturnButton}
      <div id="claim-feedback" class="form-feedback" hidden></div>
      ${claimsHtml}
    </div>
  `;

  const form = container.querySelector('#claim-form');
  if (form) {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const message = form.elements.message.value.trim();
      if (message.length < 10 || message.length > 500) {
        showFeedback(container, 'Write between 10 and 500 characters.', 'error', []);
        return;
      }

      const button = form.querySelector('button[type="submit"]');
      button.disabled = true;
      button.textContent = 'Submitting...';

      try {
        await submitClaim(itemId, message);
        await setupClaimArea(item, container);
        showFeedback(container, 'Your claim was submitted. The reporter or an admin will review it.', 'success');
      } catch (error) {
        showFeedback(container, error.message || 'Could not submit the claim.', 'error', error.details);
        button.disabled = false;
        button.textContent = 'Submit claim';
      }
    });
  }

  bindReviewButtons(container, async (claimId, status) => {
    await reviewClaim(claimId, status);
    await setupClaimArea(item, container);
    showFeedback(container, `Claim ${status}.`, 'success');
  });

  const returnButton = container.querySelector('#mark-returned');
  if (returnButton) {
    returnButton.addEventListener('click', async () => {
      returnButton.disabled = true;
      try {
        const updated = await markReturned(itemId);
        await setupClaimArea(updated, container);
        showFeedback(container, 'Item marked as returned.', 'success');
      } catch (error) {
        showFeedback(container, error.message || 'Could not update the item.', 'error', error.details);
        returnButton.disabled = false;
      }
    });
  }
}
