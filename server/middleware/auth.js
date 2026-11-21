// server/middleware/auth.js
// Checks the Bearer token and attaches the logged-in user to req.user.

import jwt from 'jsonwebtoken';
import User from '../models/User.js';

/** Create a signed JWT for a user after a successful register/login. */
export function signToken(user) {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is missing. Add it to your .env file.');
  }

  // We store only the id in the token. Role is read from the database on every request,
  // so changing a user's role in MongoDB takes effect without issuing a new token.
  return jwt.sign({ id: user._id.toString() }, secret, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d'
  });
}

function unauthorized(res, message) {
  return res.status(401).json({
    success: false,
    message,
    errors: []
  });
}

/**
 * Protect a route: no token -> 401, bad/expired token -> 401, valid token -> next().
 */
export async function protect(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';

    if (!token) {
      return unauthorized(res, 'Please log in to access this route.');
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select('-password');

    if (!user) {
      return unauthorized(res, 'The account for this token no longer exists.');
    }

    // Downstream routes use req.user.id and req.user.role.
    req.user = {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role
    };

    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return unauthorized(res, 'Invalid or expired token.');
    }
    next(error);
  }
}
