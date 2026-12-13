import { Schema } from 'mongoose';

export const userSchema = new Schema({
  email: { type: String, required: true, trim: true, lowercase: true },
  passwordHash: { type: String, required: true, select: false },
  displayName: { type: String, trim: true },
  createdAt: { type: Date, default: Date.now, immutable: true },
});

userSchema.index({ email: 1 }, { unique: true });
