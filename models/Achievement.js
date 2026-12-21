import { Schema, ObjectId, model } from './_helpers.js';

const AchievementSchema = new Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true },
    key: { type: String, required: true },
    unlockedAt: { type: Date, default: Date.now },
    seen: { type: Boolean, default: false },
  },
  { timestamps: true }
);
AchievementSchema.index({ user: 1, key: 1 }, { unique: true });

export default model('Achievement', AchievementSchema);
