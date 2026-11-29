// public/js/claims.js
// Shared claim UI: submit a claim, review claims and mark items returned.

import { getMyClaims, getItemClaims, submitClaim, reviewClaim, markReturned } from './api.js';
import { getStoredUser, isLoggedIn } from './auth.js';
import { icon } from './icons.js';
import { escapeHtml, formatDate, renderStatusPill, initials } from './utils.js';

function showFeedback(container, message, kind = 'error', details = []) {
  const box = container.querySelector('#claim-feedback');
  if (!box) return;

  box.replaceChildren();
  box.className = `form-feedback feedback-${kind}`;
  box.hidden = false;

  const heading = document.createElement('strong');
  heading.textContent = message;
  box.append(heading);

  if (details?.length) {
    const list = document.createElement('ul');
    details.forEach((detail) => {
      const line = document.createElement('li');
      line.textContent = detail.message || detail;
      list.append(line);
    });
    box.append(list);
  }
}

/** Three-step progress bar: Submitted → Under review → Decision. */
function renderTracker(status) {
  const decided = status === 'approved' || status === 'rejected';
  const decisionLabel = status === 'approved' ? 'Approved' : status === 'rejected' ? 'Rejected' : 'Decision';
  const decisionClass = decided ? `is-done is-${status}` : '';
  return `
    <ol class="tracker" aria-label="Claim progress: ${escapeHtml(status)}">
      <li class="is-done">Submitted</li>
      <li class="${decided || status === 'pending' ? 'is-done' : ''}">Under review</li>
      <li class="${decisionClass}">${decisionLabel}</li>
    </ol>`;
}

/** Used by item.html and dashboard.html so claim cards look identical. */
export function renderClaimsList(
  claims,
  { canReview = false, showClaimant = true, showTracker = false } = {}
) {
  if (!claims.length) {
    return `
      <div class="state state-compact">
        <span class="state-icon">${icon('inbox', 'icon-lg')}</span>
        <h3>No claims yet</h3>
        <p>Nobody has claimed this item so far.</p>
      </div>`;
  }

  return `<div class="claims-list">${claims
    .map((claim) => {
      const claimant = claim.claimant && typeof claim.claimant === 'object' ? claim.claimant : null;
      const item = claim.item && typeof claim.item === 'object' ? claim.item : null;
      const itemId = String(item?._id || claim.item || '');
      const claimantName = claimant?.name || 'Unknown user';
      const claimantEmail = claimant?.email || '';
      const reviewedBy = claim.reviewedBy && typeof claim.reviewedBy === 'object' ? claim.reviewedBy.name : '';
      const time = `<time datetime="${escapeHtml(claim.createdAt)}">${escapeHtml(formatDate(claim.createdAt))}</time>`;

      const who = showClaimant
        ? `
          <span class="avatar" aria-hidden="true">${initials(claimantName)}</span>
          <div class="claim-who">
            <h4>${escapeHtml(claimantName)}</h4>
            <span class="claim-email">${escapeHtml(claimantEmail)}</span>
          </div>`
        : `
          <div class="claim-who">
            ${item ? `<a class="claim-item-link" href="item.html?id=${encodeURIComponent(itemId)}">${escapeHtml(item.title || 'Item')}</a>` : '<h4>Your claim</h4>'}
            ${time}
          </div>`;

      const reviewButtons =
        canReview && claim.status === 'pending'
          ? `
          <div class="claim-actions">
            <button class="btn btn-success btn-sm" type="button" data-review-claim="${escapeHtml(claim._id)}" data-review-status="approved">${icon('check')}Approve</button>
            <button class="btn btn-danger btn-sm" type="button" data-review-claim="${escapeHtml(claim._id)}" data-review-status="rejected">${icon('x')}Reject</button>
          </div>`
          : '';

      return `
        <article class="claim-card">
          <div class="claim-card__top">
            ${who}
            ${renderStatusPill(claim.status)}
          </div>
          ${showClaimant && item ? `<a class="claim-item-link" href="item.html?id=${encodeURIComponent(itemId)}">${escapeHtml(item.title || 'Item')}</a>` : ''}
          <p class="claim-message">${escapeHtml(claim.message)}</p>
          ${showTracker ? renderTracker(claim.status) : ''}
          <p class="claim-reviewed">${showClaimant ? `Submitted ${time}` : ''}${reviewedBy ? `${showClaimant ? ' · ' : ''}Reviewed by ${escapeHtml(reviewedBy)}` : ''}</p>
          ${reviewButtons}
        </article>`;
    })
    .join('')}</div>`;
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
    if (!mine) return { html: '', hasClaim: false };

    return {
      hasClaim: true,
      html: `
        <div class="my-claim-note">
          <strong>Your claim ${renderStatusPill(mine.status)}</strong>
          <p>${escapeHtml(mine.message)}</p>
          ${renderTracker(mine.status)}
        </div>`
    };
  } catch (error) {
    showFeedback(container, error.message, 'error', error.details);
    return { html: '', hasClaim: false };
  }
}

function panelHead(iconName, title, text) {
  return `
    <div class="claim-panel-head">
      <span class="claim-panel-icon">${icon(iconName, 'icon-lg')}</span>
      <div>
        <h2>${escapeHtml(title)}</h2>
        <p>${text}</p>
      </div>
    </div>`;
}

/**
 * Render the claim panel on the item details page.
 * The API is still the source of truth; this function only decides which UI to show.
 */
export async function setupClaimArea(item, container) {
  const itemId = String(item._id || '');
  const user = getStoredUser();
  const isOwner = Boolean(user) && String(item.reportedBy) === String(user.id);
  const canReview = Boolean(user) && (user.role === 'admin' || isOwner);

  if (!isLoggedIn() || !user) {
    const next = encodeURIComponent(`item.html?id=${itemId}`);
    container.innerHTML = `
      <div class="claim-panel">
        ${panelHead('lock', 'Is this yours?', 'Log in with your university account to submit a claim and track its progress.')}
        <a class="btn btn-primary btn-block" href="login.html?next=${next}">Log in to claim</a>
        <p class="claim-hint">No account yet? <a href="register.html">Register in seconds</a>.</p>
        <div id="claim-feedback" class="form-feedback" hidden></div>
      </div>`;
    return;
  }

  let myClaim = { html: '', hasClaim: false };
  if (!canReview && item.status === 'open') {
    myClaim = await showMyClaimStatus(itemId, container);
  }

  let claimsHtml = '';
  if (canReview) {
    try {
      const claims = await getItemClaims(itemId);
      claimsHtml = `
        <div class="claim-review">
          <div class="claim-review-head">
            <h3>Submitted claims</h3>
            <span class="count-badge">${claims.length}</span>
          </div>
          ${renderClaimsList(claims, { canReview: true, showClaimant: true })}
        </div>`;
    } catch (error) {
      claimsHtml = `<div class="state state-error state-compact"><h3>Could not load claims</h3><p>${escapeHtml(error.message)}</p></div>`;
    }
  }

  const claimForm =
    !canReview && item.status === 'open' && !myClaim.hasClaim
      ? `
      <form id="claim-form" class="claim-form" novalidate>
        <label for="claim-message">Proof of ownership</label>
        <textarea id="claim-message" name="message" rows="5" minlength="10" maxlength="500" placeholder="Describe colours, marks, contents or where you lost it."></textarea>
        <p class="claim-hint">10–500 characters. Only the reporter and admins can read this.</p>
        <button class="btn btn-primary btn-block" type="submit">Submit claim</button>
      </form>`
      : '';

  const adminReturnButton =
    user.role === 'admin' && item.status !== 'returned'
      ? `<button class="btn btn-secondary btn-block" id="mark-returned" type="button">${icon('check')}Mark as returned</button>`
      : '';

  let head;
  if (canReview) {
    head = panelHead(
      'shield',
      isOwner ? 'Review claims' : 'Admin review',
      isOwner ? 'You reported this item. Approve the claimant who proves ownership.' : 'Moderate claims and close this report once returned.'
    );
  } else if (item.status !== 'open') {
    head = panelHead('lock', 'Claims closed', `This item is <strong>${escapeHtml(item.status)}</strong>, so new claims are no longer accepted.`);
  } else if (myClaim.hasClaim) {
    head = panelHead('clock', 'Claim submitted', 'We will notify the reporter. Track the decision below.');
  } else {
    head = panelHead('message', 'Claim this item', 'Tell the reporter something only the owner would know.');
  }

  container.innerHTML = `
    <div class="claim-panel">
      ${head}
      ${myClaim.html}
      ${claimForm}
      ${adminReturnButton}
      <div id="claim-feedback" class="form-feedback" role="status" hidden></div>
      ${claimsHtml}
    </div>`;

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
        await setupClaimArea({ ...item, ...updated }, container);
        showFeedback(container, 'Item marked as returned.', 'success');
      } catch (error) {
        showFeedback(container, error.message || 'Could not update the item.', 'error', error.details);
        returnButton.disabled = false;
      }
    });
  }
}
