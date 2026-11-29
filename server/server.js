// server/server.js
// Entry point: builds the Express app, attaches middleware/routes, then starts the server.

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import mongoSanitize from 'express-mongo-sanitize';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

import { connectDB } from './config/db.js';
import itemsRouter from './routes/items.js';
import authRouter from './routes/auth.js';
import claimsRouter from './routes/claims.js';
import adminRouter from './routes/admin.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';

// Load variables from .env into process.env (PORT, MONGO_URI, NODE_ENV).
dotenv.config();

// ES modules do not have __dirname automatically, so rebuild it from import.meta.url.
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5000;

// --- Security middleware -----------------------------------------------------
// Helmet sets safer HTTP headers. The CSP below allows our own CSS/JS, the pinned
// Chart.js CDN script and https images, but blocks inline scripts to reduce XSS risk.
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        imgSrc: ["'self'", 'data:', 'https:'],
        styleSrc: ["'self'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        scriptSrc: ["'self'", 'https://cdn.jsdelivr.net'],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        upgradeInsecureRequests: []
      }
    }
  })
);

// Not strictly required because HTML and API share one origin, but useful for testing
// from another port/tool while developing.
app.use(cors());

// --- Parsing and logging middleware -----------------------------------------
app.use(express.json()); // Converts a JSON request body into req.body.

// Removes $-prefixed keys and dots from user input to prevent MongoDB operator injection.
app.use(mongoSanitize());

// Small custom request logger: method, URL, status code and duration.
app.use((req, res, next) => {
  const startedAt = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - startedAt;
    console.log(`${req.method} ${req.originalUrl} ${res.statusCode} ${duration}ms`);
  });
  next();
});

// --- Static files and API routes --------------------------------------------
// Express serves index.html automatically for GET / from the public folder.
app.use(express.static(path.join(__dirname, '..', 'public')));

app.use('/api/items', itemsRouter);
app.use('/api/auth', authRouter);

// Claims are mounted at /api because they use both /api/claims/... and /api/items/:id/claims.
app.use('/api', claimsRouter);

// Admin dashboard routes have their own protect + admin role checks inside the router.
app.use('/api/admin', adminRouter);

// --- Fallback and error middleware (must be last) ----------------------------
app.use(notFoundHandler);
app.use(errorHandler);

// --- Start only after the database connection succeeds ----------------------
try {
  await connectDB(process.env.MONGO_URI);

  app.listen(PORT, () => {
    console.log(`Campus Lost and Found running at http://localhost:${PORT}`);
  });
} catch (error) {
  console.error('Could not start the server:', error.message);
  process.exit(1);
}
