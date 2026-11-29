// server/routes/admin.js
// Admin-only management routes and dashboard statistics.
// Every route in this file first runs protect() then requireRole('admin').

import express from 'express';
import { body, query } from 'express-validator';
import Item, { ITEM_STATUSES, ITEM_TYPES } from '../models/Item.js';
import Claim, { CLAIM_STATUSES } from '../models/Claim.js';
import User from '../models/User.js';
import { protect } from '../middleware/auth.js';
import { requireRole } from '../middleware/requireRole.js';
import { validate } from '../middleware/validate.js';

const router = express.Router();

// The server is the real protection. Hiding links in the browser is only cosmetic.
router.use(protect, requireRole('admin'));

function isValidObjectId(id) {
  return /^[0-9a-fA-F]{24}$/.test(id);
}

function fail(res, status, message, errors = []) {
  return res.status(status).json({ success: false, message, errors });
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Return the last 14 UTC dates as yyyy-mm-dd strings, oldest first. */
function lastFourteenDates() {
  const today = new Date();
  const dates = [];

  for (let offset = 13; offset >= 0; offset -= 1) {
    const day = new Date(
      Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - offset)
    );
    dates.push(day.toISOString().slice(0, 10));
  }

  return dates;
}

/** Small helper around MongoDB's $count aggregation stage. */
async function countDocuments(model, match = {}) {
  const rows = await model.aggregate([{ $match: match }, { $count: 'count' }]);
  return rows.length ? rows[0].count : 0;
}

/** Count documents grouped by one field and rename _id back to that field. */
async function groupByField(model, field, match = {}) {
  return model.aggregate([
    { $match: match },
    { $group: { _id: `$${field}`, count: { $sum: 1 } } },
    { $project: { _id: 0, [field]: '$_id', count: 1 } },
    { $sort: { count: -1 } }
  ]);
}

/** Make sure fixed labels such as "lost"/"found" always appear, even with zero count. */
function fillFixedLabels(rows, field, labels) {
  return labels.map((label) => ({
    [field]: label,
    count: rows.find((row) => row[field] === label)?.count || 0
  }));
}

// GET /api/admin/items?status=&type=&q=&page=1&limit=10
router.get(
  '/items',
  [
    query('status').optional().isIn(ITEM_STATUSES).withMessage('status filter is not recognised.'),
    query('type').optional().isIn(ITEM_TYPES).withMessage('type filter must be lost or found.'),
    query('q').optional().isLength({ max: 120 }).withMessage('search text cannot be longer than 120 characters.'),
    query('page').optional().isInt({ min: 1 }).withMessage('page must be a positive whole number.'),
    query('limit').optional().isInt({ min: 1, max: 50 }).withMessage('limit must be between 1 and 50.')
  ],
  validate,
  async (req, res, next) => {
    try {
      const page = Number(req.query.page) || 1;
      const limit = Number(req.query.limit) || 10;
      const filter = {};

      if (req.query.status) filter.status = req.query.status;
      if (req.query.type) filter.type = req.query.type;

      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      if (q) {
        const safeQ = escapeRegExp(q);
        filter.$or = [
          { title: { $regex: safeQ, $options: 'i' } },
          { description: { $regex: safeQ, $options: 'i' } },
          { location: { $regex: safeQ, $options: 'i' } }
        ];
      }

      const total = await Item.countDocuments(filter);
      const items = await Item.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean();

      res.json({
        items,
        pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) }
      });
    } catch (error) {
      next(error);
    }
  }
);

// PATCH /api/admin/items/:id/status
router.patch(
  '/items/:id/status',
  [body('status').isIn(ITEM_STATUSES).withMessage('status must be open, claimed or returned.')],
  validate,
  async (req, res, next) => {
    try {
      if (!isValidObjectId(req.params.id)) return fail(res, 400, 'Invalid item id.');

      const item = await Item.findById(req.params.id);
      if (!item) return fail(res, 404, 'Item not found.');

      item.status = req.body.status;
      await item.save();

      res.json(item);
    } catch (error) {
      next(error);
    }
  }
);

// DELETE /api/admin/items/:id - remove the item and claims attached to it.
router.delete('/items/:id', async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) return fail(res, 400, 'Invalid item id.');

    const item = await Item.findById(req.params.id);
    if (!item) return fail(res, 404, 'Item not found.');

    const deletedClaims = await Claim.deleteMany({ item: item._id });
    await item.deleteOne();

    res.json({
      message: 'Item and related claims deleted.',
      item,
      deletedClaims: deletedClaims.deletedCount
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/admin/claims?status=
router.get(
  '/claims',
  [query('status').optional().isIn(CLAIM_STATUSES).withMessage('status filter is not recognised.')],
  validate,
  async (req, res, next) => {
    try {
      const filter = {};
      if (req.query.status) filter.status = req.query.status;

      const claims = await Claim.find(filter)
        .populate('item', 'title category type status')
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

// GET /api/admin/users - select() explicitly lists safe fields; no password hash.
router.get('/users', async (req, res, next) => {
  try {
    const users = await User.find()
      .select('name email role createdAt')
      .sort({ createdAt: -1 })
      .lean();

    res.json(users);
  } catch (error) {
    next(error);
  }
});

// GET /api/admin/stats - live numbers for cards and charts.
router.get('/stats', async (req, res, next) => {
  try {
    const dates = lastFourteenDates();
    const since = new Date(`${dates[0]}T00:00:00.000Z`);

    // These aggregation calls are independent, so run them together.
    const [
      items,
      users,
      claims,
      pendingClaims,
      openItems,
      returnedItems,
      categoryRows,
      typeRows,
      claimStatusRows,
      dayRows
    ] = await Promise.all([
      countDocuments(Item),
      countDocuments(User),
      countDocuments(Claim),
      countDocuments(Claim, { status: 'pending' }),
      countDocuments(Item, { status: 'open' }),
      countDocuments(Item, { status: 'returned' }),
      groupByField(Item, 'category'),
      groupByField(Item, 'type'),
      groupByField(Claim, 'status'),
      Item.aggregate([
        { $match: { createdAt: { $gte: since } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'UTC' } },
            count: { $sum: 1 }
          }
        },
        { $project: { _id: 0, date: '$_id', count: 1 } },
        { $sort: { date: 1 } }
      ])
    ]);

    // MongoDB only returns days that have data, so fill the gaps with zeros.
    const countsByDate = new Map(dayRows.map((row) => [row.date, row.count]));
    const itemsPerDay = dates.map((date) => ({ date, count: countsByDate.get(date) || 0 }));

    res.json({
      totals: { items, users, claims, pendingClaims, openItems, returnedItems },
      itemsByCategory: categoryRows,
      itemsByType: fillFixedLabels(typeRows, 'type', ITEM_TYPES),
      claimsByStatus: fillFixedLabels(claimStatusRows, 'status', CLAIM_STATUSES),
      itemsPerDay
    });
  } catch (error) {
    next(error);
  }
});

export default router;
