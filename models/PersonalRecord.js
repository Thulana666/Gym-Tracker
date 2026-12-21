import { Schema, ObjectId, model } from './_helpers.js';

const PersonalRecordSchema = new Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true },
    exerciseId: { type: ObjectId, required: true },
    exerciseName: String,
    type: { type: String, enum: ['weight', 'reps', 'e1rm', 'volume'], required: true },
    value: Number,
    weightKg: Number,
    reps: Number,
    previousValue: Number,
    sessionId: { type: ObjectId, required: true },
    dateKey: String,
  },
  { timestamps: true }
);
PersonalRecordSchema.index({ user: 1, dateKey: -1 });
PersonalRecordSchema.index({ user: 1, exerciseId: 1 });

export default model('PersonalRecord', PersonalRecordSchema);
