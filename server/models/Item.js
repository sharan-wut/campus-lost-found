// server/models/Item.js
// A Mongoose model is the blueprint for one MongoDB document (one item report).

import mongoose from 'mongoose';

// These arrays are exported so the routes can validate filters with the exact same values.
export const ITEM_TYPES = ['lost', 'found'];
export const ITEM_CATEGORIES = [
  'Electronics',
  'Books',
  'ID Cards',
  'Clothing',
  'Keys',
  'Bags',
  'Other'
];
export const ITEM_STATUSES = ['open', 'claimed', 'returned'];

const itemSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      required: [true, 'type is required.'],
      enum: { values: ITEM_TYPES, message: 'type must be either "lost" or "found".' }
    },

    title: {
      type: String,
      required: [true, 'title is required.'],
      trim: true,
      minlength: [3, 'title must be at least 3 characters long.'],
      maxlength: [100, 'title cannot be longer than 100 characters.']
    },

    category: {
      type: String,
      required: [true, 'category is required.'],
      enum: {
        values: ITEM_CATEGORIES,
        message: 'category must be one of: ' + ITEM_CATEGORIES.join(', ') + '.'
      }
    },

    description: {
      type: String,
      required: [true, 'description is required.'],
      trim: true,
      minlength: [10, 'description must be at least 10 characters long.'],
      maxlength: [1000, 'description cannot be longer than 1000 characters.']
    },

    location: {
      type: String,
      required: [true, 'location is required.'],
      trim: true,
      maxlength: [120, 'location cannot be longer than 120 characters.']
    },

    date: {
      type: Date,
      required: [true, 'date is required.'],
      validate: {
        validator: function (value) {
          return value.getTime() <= Date.now();
        },
        message: 'date cannot be in the future.'
      }
    },

    imageUrl: {
      type: String,
      trim: true,
      default: '',
      maxlength: [500, 'imageUrl cannot be longer than 500 characters.'],
      validate: {
        validator: function (value) {
          if (!value) return true; // Empty is allowed because the image is optional.
          return /^https?:\/\//i.test(value) || value.startsWith('/uploads/');
        },
        message: 'imageUrl must be an http(s) URL or a /uploads/ path.'
      }
    },

    status: {
      type: String,
      enum: {
        values: ITEM_STATUSES,
        message: 'status must be open, claimed or returned.'
      },
      default: 'open'
    },

    // Set from req.user on POST /api/items. The client is never trusted for this field.
    reportedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'reportedBy is required.'],
      index: true
    },

    createdAt: {
      type: Date,
      default: Date.now
    }
  },
  {
    versionKey: false // Hides Mongoose's internal "__v" field from API responses.
  }
);

// Indexes make the common "recent items" and "filter by category/type" queries faster.
itemSchema.index({ createdAt: -1 });
itemSchema.index({ category: 1, type: 1 });

// mongoose.model() creates the collection "items" (plural/lowercase automatically).
export default mongoose.model('Item', itemSchema);
