import { Schema, ObjectId, model, addClientIdIndex } from './_helpers.js';

const cm = { type: Number, min: 5, max: 300 };
const BodyMeasurementSchema = new Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true },
    dateKey: { type: String, required: true },
    weightKg: { type: Number, min: 25, max: 300 },
    heightCm: { type: Number, min: 100, max: 250 },
    chest: cm,
    shoulders: cm,
    waist: cm,
    hips: cm,
    neck: cm,
    bicepL: cm,
    bicepR: cm,
    forearmL: cm,
    forearmR: cm,
    thighL: cm,
    thighR: cm,
    calfL: cm,
    calfR: cm,
    bodyFatPct: { type: Number, min: 2, max: 70 },
    skeletalMuscleKg: { type: Number, min: 5, max: 150 },
    fatMassKg: { type: Number, min: 1, max: 200 },
    leanMassKg: { type: Number, min: 10, max: 200 },
    notes: { type: String, default: '', maxlength: 500 },
  },
  { timestamps: true }
);
addClientIdIndex(BodyMeasurementSchema);
BodyMeasurementSchema.index({ user: 1, dateKey: 1 });

export default model('BodyMeasurement', BodyMeasurementSchema);
