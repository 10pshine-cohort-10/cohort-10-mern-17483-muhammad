import { Schema } from 'mongoose';

export const sessionSchema = new Schema({
  tokenHash: { type: String, required: true, select: false },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  csrfToken: { type: String, required: true, select: false },
  expiresAt: { type: Date, required: true },
  createdAt: { type: Date, default: Date.now, immutable: true },
});

sessionSchema.index({ tokenHash: 1 }, { unique: true });
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
sessionSchema.index({ userId: 1 });
