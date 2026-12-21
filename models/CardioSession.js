import { Schema, ObjectId, model, addClientIdIndex } from './_helpers.js';

const CardioSessionSchema = new Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true },
    dateKey: { type: String, required: true },
    type: { type: String, default: 'treadmill' },
    minutes: { type: Number, required: true, min: 1, max: 600 },
    distanceKm: { type: Number, min: 0, max: 300 },
    speedKmh: { type: Number, min: 0, max: 60 },
    inclinePct: { type: Number, min: 0, max: 40 },
    avgHr: { type: Number, min: 30, max: 230 },
    maxHr: { type: Number, min: 30, max: 240 },
    calories: { type: Number, min: 0, max: 5000 },
    intensity: { type: String, enum: ['low', 'moderate', 'high'], default: 'moderate' },
    notes: { type: String, default: '', maxlength: 300 },
    sessionId: { type: ObjectId },
    source: { type: String, default: 'manual' },
  },
  { timestamps: true }
);
addClientIdIndex(CardioSessionSchema);
CardioSessionSchema.index({ user: 1, dateKey: -1 });

export default model('CardioSession', CardioSessionSchema);
