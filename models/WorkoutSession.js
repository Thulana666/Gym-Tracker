import { Schema, ObjectId, model, addClientIdIndex } from './_helpers.js';

const StageSchema = new Schema(
  { weightKg: { type: Number, default: 0, min: 0, max: 1000 }, reps: { type: Number, default: 0, min: 0, max: 500 } },
  { _id: false }
);
const PartSchema = new Schema(
  {
    stages: [StageSchema],
    rir: { type: Number, min: 0, max: 10 },
    rpe: { type: Number, min: 1, max: 10 },
  },
  { _id: false }
);
const SetSchema = new Schema(
  {
    setNumber: Number,
    isWarmup: { type: Boolean, default: false },
    completed: { type: Boolean, default: false },
    completedAt: Date,
    notes: { type: String, default: '', maxlength: 300 },
    parts: [PartSchema],
  },
  { _id: false }
);
// Snapshot of the exercise at the time it was performed (never re-read from the library).
const ExerciseSnapSchema = new Schema(
  {
    exerciseId: { type: ObjectId, ref: 'Exercise' },
    name: String,
    primary: String,
    secondary: [String],
    equipment: String,
    loadType: String,
  },
  { _id: false }
);
const EntrySchema = new Schema(
  {
    blockId: String,
    section: String,
    kind: { type: String, enum: ['straight', 'superset'], default: 'straight' },
    order: Number,
    skipped: { type: Boolean, default: false },
    notes: { type: String, default: '', maxlength: 500 },
    targetSets: Number,
    repMin: Number,
    repMax: Number,
    restSec: Number,
    technique: String,
    exercises: [ExerciseSnapSchema],
    sets: [SetSchema],
  },
  { _id: false }
);

const WorkoutSessionSchema = new Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true },
    templateId: { type: ObjectId },
    templateName: { type: String, default: 'Workout', maxlength: 80 },
    scheduleMode: String,
    dateKey: { type: String, required: true },
    startedAt: { type: Date, required: true },
    endedAt: Date,
    durationSec: { type: Number, default: 0 },
    pausedSec: { type: Number, default: 0 },
    bodyweightKg: Number,
    notes: { type: String, default: '', maxlength: 1000 },
    status: { type: String, enum: ['completed', 'partial'], default: 'completed' },
    entries: [EntrySchema],
    cardio: {
      type: { type: String },
      minutes: Number,
      distanceKm: Number,
      speedKmh: Number,
      inclinePct: Number,
      avgHr: Number,
      calories: Number,
      intensity: String,
    },
    // Denormalised totals for fast lists (recomputed on every save)
    totals: {
      workingSets: Number,
      reps: Number,
      volumeKg: Number,
      exercises: Number,
    },
    prCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);
addClientIdIndex(WorkoutSessionSchema);
WorkoutSessionSchema.index({ user: 1, dateKey: -1 });
WorkoutSessionSchema.index({ user: 1, 'entries.exercises.exerciseId': 1, startedAt: 1 });

export default model('WorkoutSession', WorkoutSessionSchema);
