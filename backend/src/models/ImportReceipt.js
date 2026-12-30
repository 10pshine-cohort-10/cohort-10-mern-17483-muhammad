import { Schema } from 'mongoose';

export const importReceiptSchema = new Schema({
  _id: { type: String, required: true },
  fingerprint: { type: String, required: true },
  count: { type: Number, required: true },
}, { versionKey: false });
