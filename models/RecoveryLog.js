import { Schema, ObjectId, model } from './_helpers.js';

const scale = { type: Number, min: 1, max: 5 };
const RecoveryLogSchema = new Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true },
    dateKey: { type: String, required: true },
    sleepHours: { type: Number, min: 0, max: 16 },
    sleepQuality: scale,
    soreness: scale,
    fatigue: scale,
    energy: scale,
    stress: scale,
    sorenessAreas: [{ type: String }],
    restDay: { type: Boolean, default: false },
    notes: { type: String, default: '', maxlength: 500 },
    // 'device' until the athlete saves a check-in for the day: such a log holds only what the phone sent.
    source: { type: String, default: 'manual' },
    // Filled only by a wearable integration (see lib/integrations/wearables.js).
    device: {
      source: String,
      sleepHours: { type: Number, min: 0, max: 16 },
      hrAvg: { type: Number, min: 25, max: 250 },
      hrMin: { type: Number, min: 25, max: 250 },
      hrMax: { type: Number, min: 25, max: 250 },
      restingHr: { type: Number, min: 25, max: 150 },
      hrvMs: { type: Number, min: 1, max: 300 },
      steps: { type: Number, min: 0, max: 150000 },
      totalKcal: { type: Number, min: 0, max: 20000 },
      activeKcal: { type: Number, min: 0, max: 20000 },
      sleepFromDevice: Boolean,
    },
  },
  { timestamps: true }
);
RecoveryLogSchema.index({ user: 1, dateKey: 1 }, { unique: true });

export default model('RecoveryLog', RecoveryLogSchema);
