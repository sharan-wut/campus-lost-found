// server/routes/claims.js
// All claim workflow endpoints. Mounted at /api in server.js.

import express from 'express';
import { body, query } from 'express-validator';
import Item from '../models/Item.js';
import Claim, { CLAIM_STATUSES } from '../models/Claim.js';
import { protect } from '../middleware/auth.js';
import { requireRole } from '../middleware/requireRole.js';
import { validate } from '../middleware/validate.js';

const router = express.Router();

function isValidObjectId(id) {
  return /^[0-9a-fA-F]{24}$/.test(id);
}

function fail(res, status, message, errors = []) {
  return res.status(status).json({ success: false, message, errors });
}

/** Owner of the report or any admin may review claims / mark returned. */
function isOwnerOrAdmin(req, item) {
  return req.user.role === 'admin' || String(item.reportedBy) === String(req.user.id);
}

// POST /api/items/:id/claims - submit a claim (protected)
router.post(
  '/items/:id/claims',
  protect,
  [body('message').trim().isLength({ min: 10, max: 500 }).withMessage('message must be 10-500 characters.')],
  validate,
  async (req, res, next) => {
    try {
      if (!isValidObjectId(req.params.id)) return fail(res, 400, 'Invalid item id.');
      if (!req.body.message || req.body.message.trim().length < 10) {
        return fail(res, 400, 'Please describe why the item belongs to you.', [
          { field: 'message', message: 'message must be 10-500 characters.' }
        ]);
      }

      const item = await Item.findById(req.params.id);
      if (!item) return fail(res, 404, 'Item not found.');

      if (item.status !== 'open') return fail(res, 400, 'This item is no longer open for claims.');
      if (String(item.reportedBy) === String(req.user.id)) {
        return fail(res, 400, 'You cannot claim an item you reported yourself.');
      }

      const duplicate = await Claim.findOne({
        item: item._id,
        claimant: req.user.id,
        status: 'pending'
      });
      if (duplicate) {
        return fail(res, 409, 'You already have a pending claim on this item.', [
          { field: 'item', message: 'Only one pending claim per item is allowed.' }
        ]);
      }

      const claim = await Claim.create({
        item: item._id,
        claimant: req.user.id,
        message: req.body.message.trim(),
        status: 'pending'
      });

      res.status(201).json(claim);
    } catch (error) {
      // The partial unique index is the final guard against racing duplicate requests.
      if (error.code === 11000) {
        return fail(res, 409, 'You already have a pending claim on this item.', [
          { field: 'item', message: 'Only one pending claim per item is allowed.' }
        ]);
      }
      next(error);
    }
  }
);

// GET /api/claims/mine - claims submitted by the logged-in user
router.get('/claims/mine', protect, async (req, res, next) => {
  try {
    const claims = await Claim.find({ claimant: req.user.id })
      .populate('item', 'title category location type status')
      .sort({ createdAt: -1 })
      .lean();

    res.json(claims);
  } catch (error) {
    next(error);
  }
});

// GET /api/claims - admin only, optional ?status=pending|approved|rejected
router.get(
  '/claims',
  protect,
  requireRole('admin'),
  [query('status').optional().isIn(CLAIM_STATUSES).withMessage('status filter is not recognised.')],
  validate,
  async (req, res, next) => {
    try {
      const filter = {};
      if (req.query.status) filter.status = req.query.status;

      const claims = await Claim.find(filter)
        .populate('item', 'title category location status')
        .populate('claimant', 'name email')
        .populate('reviewedBy', 'name email')
        .sort({ createdAt: -1 })
        .lean();

      res.json(claims);
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/items/:id/claims - owner or admin sees claims on one item
router.get('/items/:id/claims', protect, async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) return fail(res, 400, 'Invalid item id.');

    const item = await Item.findById(req.params.id);
    if (!item) return fail(res, 404, 'Item not found.');

    if (!isOwnerOrAdmin(req, item)) {
      return fail(res, 403, 'Only the item owner or an admin can view these claims.');
    }

    const claims = await Claim.find({ item: item._id })
      .populate('claimant', 'name email')
      .populate('reviewedBy', 'name email')
      .sort({ createdAt: -1 })
      .lean();

    res.json(claims);
  } catch (error) {
    next(error);
  }
});

// PATCH /api/claims/:id - approve or reject (owner or admin)
router.patch(
  '/claims/:id',
  protect,
  [body('status').isIn(['approved', 'rejected']).withMessage('status must be approved or rejected.')],
  validate,
  async (req, res, next) => {
    try {
      if (!isValidObjectId(req.params.id)) return fail(res, 400, 'Invalid claim id.');

      const claim = await Claim.findById(req.params.id);
      if (!claim) return fail(res, 404, 'Claim not found.');

      const item = await Item.findById(claim.item);
      if (!item) return fail(res, 404, 'The item for this claim no longer exists.');

      if (!isOwnerOrAdmin(req, item)) {
        return fail(res, 403, 'Only the item owner or an admin can review this claim.');
      }
      if (claim.status !== 'pending') {
        return fail(res, 409, 'This claim has already been reviewed.');
      }

      const decision = req.body.status;
      if (decision === 'approved' && item.status !== 'open') {
        return fail(res, 409, 'This item is no longer open for claims.');
      }

      claim.status = decision;
      claim.reviewedBy = req.user.id;
      claim.reviewedAt = new Date();
      await claim.save();

      if (decision === 'approved') {
        item.status = 'claimed';
        await item.save();

        // Other pending claims are rejected automatically so only one winner remains.
        await Claim.updateMany(
          { item: item._id, status: 'pending', _id: { $ne: claim._id } },
          { status: 'rejected', reviewedBy: req.user.id, reviewedAt: new Date() }
        );
      }

      // For production with replicas, these two saves could be wrapped in a transaction.
      res.json(claim);
    } catch (error) {
      next(error);
    }
  }
);

// PATCH /api/items/:id/returned - admin-only handover action
router.patch('/items/:id/returned', protect, requireRole('admin'), async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) return fail(res, 400, 'Invalid item id.');

    const item = await Item.findById(req.params.id);
    if (!item) return fail(res, 404, 'Item not found.');

    item.status = 'returned';
    await item.save();

    res.json(item);
  } catch (error) {
    next(error);
  }
});

export default router;
