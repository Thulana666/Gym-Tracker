import { Schema, ObjectId, model } from './_helpers.js';

// How much one account used the coach on one server day: enforces the daily and per-minute limits.
const CoachUsageSchema = new Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true },
    day: { type: String, required: true },
    messages: { type: Number, default: 0 },
    recent: [Date],
    inputTokens: { type: Number, default: 0 },
    cachedTokens: { type: Number, default: 0 },
    outputTokens: { type: Number, default: 0 },
    createdAt: { type: Date, default: Date.now },
  }
);
CoachUsageSchema.index({ user: 1, day: 1 }, { unique: true });
// Old counters are not needed: MongoDB removes them after 60 days.
CoachUsageSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 86400 });

export default model('CoachUsage', CoachUsageSchema);
