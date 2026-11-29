// server/routes/items.js
// All /api/items endpoints live here. Keeping routes in their own file keeps server.js small.

import express from 'express';
import Item, { ITEM_TYPES, ITEM_CATEGORIES } from '../models/Item.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

/**
 * MongoDB ObjectIds are 24 hexadecimal characters.
 * Checking this first gives a friendly 400 instead of a confusing Mongoose CastError.
 */
function isValidObjectId(id) {
  return /^[0-9a-fA-F]{24}$/.test(id);
}

/** Only the reporter or an admin may edit/delete a report. */
function isOwnerOrAdmin(req, item) {
  return req.user.role === 'admin' || String(item.reportedBy) === String(req.user.id);
}

function forbidden(res) {
  return res.status(403).json({
    success: false,
    message: 'Only the item owner or an admin can modify this report.',
    errors: []
  });
}

/** Escape characters that have a special meaning inside a regular expression. */
function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Detect an empty/missing value without treating the number 0 as empty. */
function isBlank(value) {
  return value === undefined || value === null || (typeof value === 'string' && value.trim() === '');
}

/** Check the image URL rule from the model before we reach Mongoose. */
function isValidImageUrl(value) {
  return /^https?:\/\//i.test(value) || value.startsWith('/uploads/');
}

/**
 * Validate and clean data coming from req.body.
 * `partial: true` is used by PUT: missing fields simply mean "do not change this field".
 */
function validateItemInput(body, { partial = false } = {}) {
  const errors = [];
  const values = {};
  const data = body && typeof body === 'object' ? body : {};

  function wasSent(name) {
    return Object.prototype.hasOwnProperty.call(data, name);
  }

  function validateText(name, label, { min = 0, max = Infinity, required = !partial } = {}) {
    if (!wasSent(name)) {
      if (required) errors.push(`${label} is required.`);
      return;
    }
    if (isBlank(data[name])) {
      errors.push(`${label} is required.`);
      return;
    }
    if (typeof data[name] !== 'string') {
      errors.push(`${label} must be text.`);
      return;
    }

    const cleaned = data[name].trim();
    if (cleaned.length < min) errors.push(`${label} must be at least ${min} characters long.`);
    if (cleaned.length > max) errors.push(`${label} cannot be longer than ${max} characters.`);
    values[name] = cleaned;
  }

  function validateEnum(name, label, allowed, { required = !partial } = {}) {
    if (!wasSent(name)) {
      if (required) errors.push(`${label} is required.`);
      return;
    }
    if (isBlank(data[name])) {
      errors.push(`${label} is required.`);
      return;
    }

    const cleaned = typeof data[name] === 'string' ? data[name].trim() : data[name];
    if (!allowed.includes(cleaned)) {
      errors.push(`${label} must be one of: ${allowed.join(', ')}.`);
      return;
    }
    values[name] = cleaned;
  }

  function validateDate() {
    if (!wasSent('date') && partial) return;
    if (isBlank(data.date)) {
      errors.push('date is required.');
      return;
    }

    const parsed = new Date(data.date);
    if (Number.isNaN(parsed.getTime())) {
      errors.push('date must be a valid date.');
      return;
    }
    if (parsed.getTime() > Date.now()) {
      errors.push('date cannot be in the future.');
      return;
    }
    values.date = parsed;
  }

  function validateImageUrl() {
    if (!wasSent('imageUrl')) return; // Optional on both POST and PUT.
    if (isBlank(data.imageUrl)) {
      values.imageUrl = ''; // Clearing the image is allowed.
      return;
    }
    if (typeof data.imageUrl !== 'string') {
      errors.push('imageUrl must be text.');
      return;
    }

    const cleaned = data.imageUrl.trim();
    if (cleaned.length > 500) {
      errors.push('imageUrl cannot be longer than 500 characters.');
    } else if (!isValidImageUrl(cleaned)) {
      errors.push('imageUrl must be an http(s) URL or a /uploads/ path.');
    } else {
      values.imageUrl = cleaned;
    }
  }

  validateEnum('type', 'type', ITEM_TYPES);
  validateText('title', 'title', { min: 3, max: 100 });
  validateEnum('category', 'category', ITEM_CATEGORIES);
  validateText('description', 'description', { min: 10, max: 1000 });
  validateText('location', 'location', { min: 2, max: 120 });
  validateDate();
  validateImageUrl();
  // status is intentionally NOT read from the body. Only claim approval or
  // the admin "mark returned" route may change it.

  return { errors, values };
}

/** Translate Mongoose's own validation errors into the same JSON shape as our checks. */
function handleMongooseError(error, res, next) {
  if (error.name === 'ValidationError') {
    const messages = Object.values(error.errors).map((detail) => detail.message);
    return res.status(400).json({ success: false, message: 'Validation failed.', errors: messages });
  }
  if (error.name === 'CastError') {
    return res.status(400).json({ success: false, message: 'Invalid value supplied.', errors: [] });
  }
  return next(error);
}

// GET /api/items?q=...&category=...&location=...&type=...&sort=newest|oldest
router.get('/', async (req, res, next) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const location = typeof req.query.location === 'string' ? req.query.location.trim() : '';
    const type = typeof req.query.type === 'string' ? req.query.type.trim() : '';
    const sort = typeof req.query.sort === 'string' ? req.query.sort.trim() : 'newest';

    const queryErrors = [];
    if (category && !ITEM_CATEGORIES.includes(category)) queryErrors.push('category filter is not recognised.');
    if (type && !ITEM_TYPES.includes(type)) queryErrors.push('type filter must be lost or found.');
    if (!['newest', 'oldest'].includes(sort)) queryErrors.push('sort must be newest or oldest.');
    if (location.length > 120) queryErrors.push('location filter cannot be longer than 120 characters.');

    if (queryErrors.length) {
      return res.status(400).json({ success: false, message: 'Invalid query parameters.', errors: queryErrors });
    }

    // Start with an empty filter and add only the options the client actually sent.
    const filter = {};

    if (q) {
      const safeQ = escapeRegExp(q);
      filter.$or = [
        { title: { $regex: safeQ, $options: 'i' } },
        { description: { $regex: safeQ, $options: 'i' } },
        { location: { $regex: safeQ, $options: 'i' } }
      ];
    }
    if (category) filter.category = category;
    if (type) filter.type = type;
    if (location) filter.location = { $regex: escapeRegExp(location), $options: 'i' };

    // -1 = descending (newest first), 1 = ascending (oldest first).
    const sortDirection = sort === 'oldest' ? 1 : -1;

    // .lean() returns plain JavaScript objects instead of heavy Mongoose documents.
    const items = await Item.find(filter).sort({ createdAt: sortDirection }).lean();

    res.json(items);
  } catch (error) {
    next(error);
  }
});

// GET /api/items/mine - the logged-in user's own reports, newest first.
// This must appear before /:id, otherwise Express would treat "mine" as an id.
router.get('/mine', protect, async (req, res, next) => {
  try {
    const items = await Item.find({ reportedBy: req.user.id }).sort({ createdAt: -1 }).lean();
    res.json(items);
  } catch (error) {
    next(error);
  }
});

// GET /api/items/:id
router.get('/:id', async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid item id.', errors: [] });
    }

    const item = await Item.findById(req.params.id).populate('reportedBy', 'name').lean();
    if (!item) {
      return res.status(404).json({ success: false, message: 'Item not found.', errors: [] });
    }

    // Keep reportedBy as a plain id for existing ownership checks; expose the name separately.
    const reporter = item.reportedBy && typeof item.reportedBy === 'object' ? item.reportedBy : null;
    res.json({
      ...item,
      reportedBy: reporter ? reporter._id : item.reportedBy,
      reporterName: reporter?.name || ''
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/items  (protected)
router.post('/', protect, async (req, res, next) => {
  try {
    const { errors, values } = validateItemInput(req.body);
    if (errors.length) {
      return res.status(400).json({ success: false, message: 'Validation failed.', errors });
    }

    // Trust the token, not the request body, for ownership.
    values.reportedBy = req.user.id;

    const item = await Item.create(values);
    res.status(201).json(item);
  } catch (error) {
    return handleMongooseError(error, res, next);
  }
});

// PUT /api/items/:id  (owner or admin only)
router.put('/:id', protect, async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid item id.', errors: [] });
    }
    if (!req.body || Object.keys(req.body).length === 0) {
      return res.status(400).json({ success: false, message: 'No update fields provided.', errors: [] });
    }

    const { errors, values } = validateItemInput(req.body, { partial: true });
    if (errors.length) {
      return res.status(400).json({ success: false, message: 'Validation failed.', errors });
    }
    if (Object.keys(values).length === 0) {
      return res.status(400).json({ success: false, message: 'No valid update fields provided.', errors: [] });
    }

    // Load first so we can check ownership before changing anything.
    const item = await Item.findById(req.params.id);
    if (!item) {
      return res.status(404).json({ success: false, message: 'Item not found.', errors: [] });
    }
    if (!isOwnerOrAdmin(req, item)) {
      return forbidden(res);
    }

    // .set() + save() repeats schema validation on update.
    item.set(values);
    await item.save();

    res.json(item);
  } catch (error) {
    return handleMongooseError(error, res, next);
  }
});

// DELETE /api/items/:id  (owner or admin only)
router.delete('/:id', protect, async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid item id.', errors: [] });
    }

    const item = await Item.findById(req.params.id);
    if (!item) {
      return res.status(404).json({ success: false, message: 'Item not found.', errors: [] });
    }
    if (!isOwnerOrAdmin(req, item)) {
      return forbidden(res);
    }

    await item.deleteOne();
    res.json({ message: 'Item deleted successfully.', item });
  } catch (error) {
    next(error);
  }
});

export default router;
