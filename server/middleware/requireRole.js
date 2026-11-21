// server/middleware/requireRole.js
// Allows only listed roles. Use after protect().

export function requireRole(...allowedRoles) {
  return async function (req, res, next) {
    try {
      // protect() should already have filled req.user; this is a safety check.
      if (!req.user) {
        return res.status(401).json({
          success: false,
          message: 'Please log in to access this route.',
          errors: []
        });
      }

      if (!allowedRoles.includes(req.user.role)) {
        return res.status(403).json({
          success: false,
          message: 'You do not have permission to perform this action.',
          errors: []
        });
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}
