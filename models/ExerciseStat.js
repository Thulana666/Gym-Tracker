import { Schema, ObjectId, model } from './_helpers.js';

// Cached all-time bests per exercise, rebuilt whenever its history changes.
const ExerciseStatSchema = new Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true },
    exerciseId: { type: ObjectId, required: true },
    maxWeight: Number,
    maxWeightReps: Number,
    maxE1rm: Number,
    maxVolume: Number,
    maxSets: Number,
    sessions: Number,
    repBest: [{ _id: false, weightKg: Number, reps: Number }],
    lastDateKey: String,
    firstDateKey: String,
  },
  { timestamps: true }
);
ExerciseStatSchema.index({ user: 1, exerciseId: 1 }, { unique: true });

export default model('ExerciseStat', ExerciseStatSchema);
