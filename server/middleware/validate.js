// server/middleware/validate.js
// Turns express-validator results into our common JSON error shape.

import { validationResult } from 'express-validator';

export function validate(req, res, next) {
  try {
    const result = validationResult(req);

    if (result.isEmpty()) {
      next();
      return;
    }

    const errors = result.array().map((error) => ({
      field: error.path,
      message: error.msg
    }));

    res.status(400).json({
      success: false,
      message: 'Validation failed.',
      errors
    });
  } catch (error) {
    next(error);
  }
}
