// server/middleware/errorHandler.js
// Centralised error handling keeps error responses consistent across every route.

/**
 * Runs when no route matched the request URL.
 * This is normal middleware (3 parameters). The error handler below is
 * special because Express recognises it by its 4 parameters.
 */
export function notFoundHandler(req, res, next) {
  res.status(404).json({
    success: false,
    message: `Route ${req.method} ${req.originalUrl} was not found on this server.`,
    errors: []
  });
}

/**
 * Express calls this with 4 parameters when any route calls next(error)
 * or throws an error inside an async try/catch.
 * Every response uses: { success: false, message, errors }.
 */
export function errorHandler(err, req, res, next) {
  console.error('Error:', err.message);

  let status = err.status || err.statusCode || 500;
  let message = err.message;
  let errors = Array.isArray(err.errors) ? err.errors : [];

  // JWT verification failures are authentication errors, not server errors.
  if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    status = 401;
    message = 'Invalid or expired token.';
  }

  // A bad id reaches here as a Mongoose CastError if a route forgot to pre-check it.
  if (err.name === 'CastError') {
    status = 400;
    message = 'Invalid id or value supplied.';
  }

  // Schema validation errors (minlength, enum, required, etc.).
  if (err.name === 'ValidationError') {
    status = 400;
    message = 'Validation failed.';
    errors = Object.values(err.errors).map((detail) => ({
      field: detail.path,
      message: detail.message
    }));
  }

  // Duplicate unique index: User.email or the one-pending-claim index.
  if (err.code === 11000) {
    status = 409;
    if (err.keyPattern && err.keyPattern.email) {
      message = 'An account with that email already exists.';
      errors = [{ field: 'email', message: 'Email is already registered.' }];
    } else {
      message = 'A pending claim for this item already exists.';
      errors = [{ field: 'item', message: 'Only one pending claim per item is allowed.' }];
    }
  }

  // Never leak internal details for unexpected failures.
  if (status >= 500) {
    message = 'Internal server error.';
    errors = [];
  }

  const response = { success: false, message, errors };

  // Stack traces are development-only; production never receives them.
  if (process.env.NODE_ENV === 'development' && err.stack) {
    response.stack = err.stack;
  }

  res.status(status).json(response);
}
