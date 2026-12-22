import { Schema, ObjectId, model } from './_helpers.js';

const ProgressPhotoSchema = new Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true },
    dateKey: { type: String, required: true },
    category: { type: String, default: 'front_relaxed' },
    fileId: { type: ObjectId, required: true },
    width: Number,
    height: Number,
    note: { type: String, default: '', maxlength: 300 },
    weightKg: { type: Number, min: 25, max: 300 },
    milestone: { type: String, maxlength: 80 },
  },
  { timestamps: true }
);
ProgressPhotoSchema.index({ user: 1, dateKey: -1 });

export default model('ProgressPhoto', ProgressPhotoSchema);
