import { Schema, ObjectId, model } from './_helpers.js';

// A double-progression suggestion the athlete accepted or rejected.
const RecommendationSchema = new Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true },
    exerciseId: { type: ObjectId, required: true },
    basedOnSessionId: { type: ObjectId, required: true },
    fromWeightKg: Number,
    toWeightKg: Number,
    status: { type: String, enum: ['accepted', 'rejected'], required: true },
    decidedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);
RecommendationSchema.index({ user: 1, exerciseId: 1, basedOnSessionId: 1 }, { unique: true });

export default model('Recommendation', RecommendationSchema);
