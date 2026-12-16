import { Schema } from 'mongoose';

export const noteSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  title: { type: String, required: true, trim: true, maxlength: 200 },
  contentJson: {
    type: Schema.Types.Mixed,
    required: true,
    validate: (value) => value != null && Object.getPrototypeOf(value) === Object.prototype,
  },
  contentText: { type: String, default: '' },
  status: { type: String, enum: ['active', 'archived'], default: 'active', required: true },
  version: { type: Number, min: 0, default: 0, required: true, validate: Number.isSafeInteger },
}, { timestamps: true, versionKey: false, minimize: false });

noteSchema.index({ userId: 1, updatedAt: -1, _id: -1 });
noteSchema.index({ userId: 1, status: 1, updatedAt: -1, _id: -1 });
