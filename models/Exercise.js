import { Schema, ObjectId, model } from './_helpers.js';
import { MUSCLE_KEYS, CATEGORIES, DIFFICULTIES, LOAD_TYPES } from '../lib/constants.js';

const ExerciseSchema = new Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true, index: true },
    key: { type: String, required: true, maxlength: 80 },
    name: { type: String, required: true, maxlength: 100, trim: true },
    primary: { type: String, enum: MUSCLE_KEYS, required: true },
    secondary: [{ type: String, enum: MUSCLE_KEYS }],
    // The athlete's own share of a set per helping muscle. Muscles not listed use the half-set default.
    involvement: { type: [{ _id: false, muscle: { type: String, enum: MUSCLE_KEYS, required: true }, factor: { type: Number, min: 0, max: 1, required: true } }], default: undefined },
    equipment: { type: String, default: 'none' },
    category: { type: String, enum: CATEGORIES, default: 'isolation' },
    difficulty: { type: String, enum: DIFFICULTIES, default: 'intermediate' },
    loadType: { type: String, enum: LOAD_TYPES, default: 'weighted' },
    repMin: { type: Number, default: 10 },
    repMax: { type: Number, default: 15 },
    increment: { type: Number },
    instructions: [{ type: String, maxlength: 400 }],
    tips: [{ type: String, maxlength: 300 }],
    mistakes: [{ type: String, maxlength: 300 }],
    variations: [{ type: String, maxlength: 100 }],
    alternatives: [{ type: String, maxlength: 80 }],
    notes: { type: String, default: '', maxlength: 2000 },
    favorite: { type: Boolean, default: false },
    imageFileId: { type: ObjectId },
    isCustom: { type: Boolean, default: false },
    parentKey: { type: String },
    // Your own exercise can borrow the moving figure of the built-in one it is closest to.
    demo: { type: String, maxlength: 80 },
    archived: { type: Boolean, default: false },
  },
  { timestamps: true }
);
ExerciseSchema.index({ user: 1, key: 1 }, { unique: true });

export default model('Exercise', ExerciseSchema);
