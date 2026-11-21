// server/models/Claim.js
// One claim = one user's request to be recognised as the owner of an item.

import mongoose from 'mongoose';

export const CLAIM_STATUSES = ['pending', 'approved', 'rejected'];

const claimSchema = new mongoose.Schema(
  {
    item: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Item',
      required: [true, 'item is required.'],
      index: true
    },

    claimant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'claimant is required.'],
      index: true
    },

    message: {
      type: String,
      required: [true, 'message is required.'],
      trim: true,
      minlength: [10, 'message must be at least 10 characters long.'],
      maxlength: [500, 'message cannot be longer than 500 characters.']
    },

    status: {
      type: String,
      enum: {
        values: CLAIM_STATUSES,
        message: 'status must be pending, approved or rejected.'
      },
      default: 'pending'
    },

    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },

    reviewedAt: {
      type: Date,
      default: null
    },

    createdAt: {
      type: Date,
      default: Date.now
    }
  },
  { versionKey: false }
);

// Faster lookups for "claims on this item" and "my claims".
claimSchema.index({ item: 1, status: 1 });
claimSchema.index({ claimant: 1, createdAt: -1 });

// Database-level backup for the rule checked in routes/claims.js:
// one user may have only ONE pending claim on the same item at a time.
claimSchema.index(
  { item: 1, claimant: 1 },
  {
    unique: true,
    partialFilterExpression: { status: 'pending' },
    name: 'one_pending_claim_per_item_per_user'
  }
);

export default mongoose.model('Claim', claimSchema);
