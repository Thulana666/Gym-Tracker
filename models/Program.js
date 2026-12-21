import { Schema, ObjectId, model } from './_helpers.js';

const SlotSchema = new Schema(
  {
    options: [{ type: ObjectId, ref: 'Exercise' }],
    selected: { type: Number, default: 0 },
  },
  { _id: false }
);

const BlockSchema = new Schema({
  section: { type: String, default: '', maxlength: 40 },
  kind: { type: String, enum: ['straight', 'superset'], default: 'straight' },
  slots: [SlotSchema],
  sets: { type: Number, default: 3, min: 1, max: 12 },
  repMin: { type: Number, default: 8, min: 1, max: 100 },
  repMax: { type: Number, default: 12, min: 1, max: 100 },
  restSec: { type: Number, default: 90, min: 0, max: 900 },
  technique: { type: String, default: 'none' },
  notes: { type: String, default: '', maxlength: 300 },
});

const TemplateSchema = new Schema({
  key: { type: String, maxlength: 60 },
  name: { type: String, required: true, maxlength: 80 },
  focus: [{ type: String }],
  cardio: {
    required: { type: Boolean, default: false },
    minMinutes: { type: Number, default: 10 },
    maxMinutes: { type: Number, default: 20 },
    defaultType: { type: String, default: 'incline_walk' },
  },
  notes: { type: String, default: '', maxlength: 500 },
  blocks: [BlockSchema],
});

const day = { type: ObjectId, default: null };
const WeekSchema = new Schema(
  { mon: day, tue: day, wed: day, thu: day, fri: day, sat: day, sun: day },
  { _id: false }
);

const ProgramSchema = new Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, default: '666 Fitness Hypertrophy Programme', maxlength: 80 },
    isActive: { type: Boolean, default: true },
    templates: [TemplateSchema],
    schedules: {
      university: { type: WeekSchema, default: () => ({}) },
      vacation: { type: WeekSchema, default: () => ({}) },
    },
  },
  { timestamps: true }
);

export default model('Program', ProgramSchema);
