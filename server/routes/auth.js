// server/routes/auth.js
// Registration, login and "who am I" endpoints.

import express from 'express';
import { body } from 'express-validator';
import User from '../models/User.js';
import { protect, signToken } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { authRateLimiter } from '../middleware/rateLimiter.js';

const router = express.Router();

// LOGOUT NOTE:
// JWTs are stateless, so the server does not keep a session to destroy.
// Logout is implemented in public/js/auth.js by deleting the token from localStorage.

/** Return only safe fields; never send the password hash. */
function publicUser(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role
  };
}

const registerRules = [
  body('name').trim().isLength({ min: 2, max: 60 }).withMessage('name must be 2-60 characters.'),
  body('email').isEmail().withMessage('email must be a valid email address.').normalizeEmail(),
  body('password').isLength({ min: 8 }).withMessage('password must be at least 8 characters.')
];

const loginRules = [
  body('email').isEmail().withMessage('email must be a valid email address.').normalizeEmail(),
  body('password').notEmpty().withMessage('password is required.')
];

// POST /api/auth/register
router.post('/register', authRateLimiter, registerRules, validate, async (req, res, next) => {
  try {
    const { name, email, password } = req.body;

    // Friendly 409 before the database's unique index does the same job.
    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: 'An account with that email already exists.',
        errors: [{ field: 'email', message: 'Email is already registered.' }]
      });
    }

    const user = await User.create({ name, email, password });
    const token = signToken(user);

    res.status(201).json({ token, user: publicUser(user) });
  } catch (error) {
    next(error);
  }
});

// POST /api/auth/login
router.post('/login', authRateLimiter, loginRules, validate, async (req, res, next) => {
  try {
    const { email, password } = req.body;

    // select('+password') overrides the model's select:false for this one login check.
    const user = await User.findOne({ email }).select('+password');

    // Same message whether the email is wrong or the password is wrong.
    // This prevents account enumeration.
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
        errors: []
      });
    }

    const token = signToken(user);
    res.json({ token, user: publicUser(user) });
  } catch (error) {
    next(error);
  }
});

// GET /api/auth/me
router.get('/me', protect, async (req, res, next) => {
  try {
    res.json({ user: req.user });
  } catch (error) {
    next(error);
  }
});

export default router;
