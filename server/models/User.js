// server/models/User.js
// Stores people who can log in. Passwords are hashed before saving.

import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

export const USER_ROLES = ['user', 'admin'];

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'name is required.'],
      trim: true,
      minlength: [2, 'name must be at least 2 characters long.'],
      maxlength: [60, 'name cannot be longer than 60 characters.']
    },

    email: {
      type: String,
      required: [true, 'email is required.'],
      unique: true, // MongoDB creates a unique index for this field.
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'email must be a valid email address.']
    },

    password: {
      type: String,
      required: [true, 'password is required.'],
      minlength: [8, 'password must be at least 8 characters long.'],
      select: false // Never include the hash unless a route explicitly asks for it.
    },

    role: {
      type: String,
      enum: { values: USER_ROLES, message: 'role must be user or admin.' },
      default: 'user'
    },

    createdAt: {
      type: Date,
      default: Date.now
    }
  },
  { versionKey: false }
);

// Runs before .save() and .create(). Hash only when the password is new/changed.
userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, 12);
});

/** Compare a typed password with the stored hash during login. */
userSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

/** Extra safety: remove the password if a User document is ever sent with res.json(). */
userSchema.methods.toJSON = function () {
  const userObject = this.toObject();
  delete userObject.password;
  return userObject;
};

export default mongoose.model('User', userSchema);
