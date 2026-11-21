// server/config/db.js
// This file has one job: connect our Express app to MongoDB using Mongoose.

import mongoose from 'mongoose';

/**
 * Connect to MongoDB.
 * The connection string comes from process.env.MONGO_URI (loaded from .env in server.js),
 * so no username/password is ever written inside the source code.
 */
export async function connectDB(uri) {
  if (!uri) {
    throw new Error('MONGO_URI is missing. Copy .env.example to .env and fill it in.');
  }

  // strictQuery removes unknown query keys instead of silently accepting them.
  // It avoids surprising behaviour if a typo appears in a filter later.
  mongoose.set('strictQuery', true);

  await mongoose.connect(uri);
  console.log('MongoDB connected successfully.');
}

/**
 * Close the connection. Used by the seed script when it finishes.
 */
export async function disconnectDB() {
  await mongoose.disconnect();
  console.log('MongoDB connection closed.');
}
