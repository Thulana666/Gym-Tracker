import { Schema, ObjectId, model } from './_helpers.js';

const range = (min, max) => ({ min: { type: Number, default: min }, max: { type: Number, default: max } });

const ProfileSchema = new Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true, unique: true },
    name: { type: String, default: 'Thulana De Silva', maxlength: 80, trim: true },
    brand: { type: String, default: '666 Fitness', maxlength: 40 },
    avatarFileId: { type: ObjectId },
    age: { type: Number, min: 10, max: 100 },
    sex: { type: String, enum: ['male', 'female', 'unspecified'], default: 'unspecified' },
    heightCm: { type: Number, default: 163, min: 100, max: 250 },
    startWeightKg: { type: Number, min: 25, max: 300 },
    targetWeightKg: { type: Number, min: 25, max: 300 },
    goal: { type: String, default: 'lean_bulk' },
    trainingStyle: { type: String, default: 'Bodybuilding / Hypertrophy', maxlength: 80 },
    experience: { type: String, default: 'intermediate' },
    trainingDays: { type: String, default: '5–6 days depending on university schedule', maxlength: 80 },
    units: { type: String, enum: ['kg', 'lb'], default: 'kg' },
    scheduleMode: { type: String, enum: ['university', 'vacation'], default: 'university' },
    scheduleModeHistory: [{ _id: false, mode: String, from: String }],
    repRanges: {
      compound: range(8, 12),
      isolation: range(10, 15),
      calves: range(15, 25),
    },
    restDefaults: {
      compound: { type: Number, default: 120 },
      isolation: { type: Number, default: 75 },
      superset: { type: Number, default: 90 },
    },
    intensity: {
      targetRir: { type: Number, default: 2, min: 0, max: 5 },
      trackRpe: { type: Boolean, default: false },
    },
    nutrition: {
      calories: { type: Number, default: 0 },
      proteinG: { type: Number, default: 0 },
      carbsG: { type: Number, default: 0 },
      fatG: { type: Number, default: 0 },
      fibreG: { type: Number, default: 30 },
      waterMl: { type: Number, default: 3000 },
      surplusKcal: { type: Number, default: 250 },
      activityFactor: { type: Number, default: 1.55 },
      preferences: { type: String, default: '', maxlength: 500 },
    },
    prefs: {
      theme: { type: String, enum: ['dark', 'light'], default: 'dark' },
      animations: { type: String, enum: ['full', 'reduced', 'off'], default: 'full' },
      sound: { type: Boolean, default: true },
      vibration: { type: Boolean, default: true },
      autoRestTimer: { type: Boolean, default: true },
      wakeLock: { type: Boolean, default: true },
      prAlerts: { type: Boolean, default: true },
      restNotify: { type: Boolean, default: false },
      lockScreen: { type: Boolean, default: true },
      progressionSessions: { type: Number, default: 1, min: 1, max: 3 },
      weekStartsOn: { type: String, enum: ['mon'], default: 'mon' },
    },
    onboarded: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export default model('Profile', ProfileSchema);
